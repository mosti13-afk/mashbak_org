-- Mashbak V2 schema, consolidated from the handoff migrations 05-database/0001_init.sql to 0005_channels.sql
-- (same files as 06-source-code/supabase/migrations) and made Supabase-free. Port rules: docs/specs/02-data-model.md.
-- Applied by `scripts/db.ts migrate` as the owner login, one transaction per file. Later changes go in new files.
--
-- Supabase constructs replaced:
--  1. auth.uid(): a shim in schema auth that reads the transaction setting app.user_id, set by withViewer
--     (src/server/db/index.ts) with set_config(..., true). Empty or unset means an anonymous visitor (null).
--  2. auth.users: replaced by public.users (plus user_identities and login_codes for our own sign-in).
--     profiles.id references users(id). The on_auth_user_created trigger (handle_new_user, 0005 version) is now
--     on_user_created, after insert on public.users. new.raw_user_meta_data (Supabase sign-up metadata) no longer
--     exists: names come from the approved application only.
--  3. Roles anon, authenticated and service_role: replaced by the NOLOGIN group role mashbak_app (every runtime
--     grant, RLS applies) and the owner login (owns every object, bypasses RLS: migrations, seeds, cron, auth
--     internals). The source grants to anon/authenticated (table DML, sequences, function execute) are the
--     mashbak_app grants at the end of this file. Policies keep no TO clause, so they apply to mashbak_app as written.
--  4. storage.buckets and storage.objects policies (public-media, avatars, cvs, "poster reads applicant cv"):
--     dropped. Files live in Cloud Storage; access is decided in app code, then a V4 signed URL is issued.
--  5. supabaseAdmin() code paths (notifications, delivery log, reminders, phone verification, careers sync):
--     the service pool (owner) in src/server/db/index.ts.
--  6. Incremental source steps (add column if not exists, alter type add value 'withdrawn', drop policy or trigger
--     if exists, the three handle_new_user and two platform_stats versions) are folded into final definitions.
--  7. Security definer functions keep `set search_path = public`; they are owned by the owner login.
--
-- Changes against the source, each one deliberate:
--  - New tables: users, user_identities, login_codes, rate_limits, analytics_daily (D13), ai_usage (D12).
--  - New columns from Mostafa's answers: profiles.cv_file, profiles.ai_opt_out, profiles.deletion_requested_at,
--    referral_requests.cv_file; message_log outbox (status pending, attempts, next_attempt_at).
--  - events.cancellation_deadline_hours defaults to 12 (spec 7.8 and setting CANCELLATION_DEADLINE_HOURS; source 24).
--  - can_sign_in: a suspended profile is refused even when an approved application exists for the same email.
--  - applications insert policy: only new, unreviewed applications (the source let anyone insert status approved,
--    which can_sign_in and handle_new_user would then honour).
--  - connections: inserts must be pending; mashbak_app may update only status and responded_at (the source let a
--    requester insert an accepted row, or a recipient rewrite requester_id, and so read a phone via connection_phone).
--  - registrations: no direct member insert or update; register_for_event, cancel_registration and checkin are
--    the write paths (the source let a member insert past capacity or move themselves off the waitlist).
--  - notify(): not executable by mashbak_app (only the security definer triggers and functions call it).
--  - Audit references (applications.reviewed_by, events.created_by, site_settings.updated_by, broadcasts.created_by)
--    are on delete set null, so an account deletion (Q31) is not blocked.

create extension if not exists citext;
create schema if not exists auth;

-- ---------------------------------------------------------------------------
-- auth.uid() shim (port rule 1)
-- ---------------------------------------------------------------------------
create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('member', 'admin');
create type public.member_status as enum ('pending', 'active', 'suspended');
create type public.application_status as enum ('pending', 'approved', 'rejected');
create type public.connection_status as enum ('pending', 'accepted', 'declined');
create type public.referral_status as enum ('pending', 'accepted', 'declined', 'withdrawn');
create type public.registration_status as enum ('registered', 'waitlist', 'cancelled', 'attended');
create type public.job_type as enum ('full_time', 'part_time', 'contract', 'freelance');
create type public.work_mode as enum ('onsite', 'hybrid', 'remote');
create type public.event_status as enum ('draft', 'published', 'cancelled');

-- Localized text is stored as jsonb: {"ar": "...", "en": "...", "he": "..."}

-- ---------------------------------------------------------------------------
-- Accounts and sign-in (new; service-only, see grants at the end)
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  email_verified_at timestamptz,
  session_version int not null default 1,     -- bumped by "sign out everywhere" and suspension
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz
);

create table public.user_identities (
  user_id uuid not null references public.users (id) on delete cascade,
  provider text not null check (provider in ('email', 'google', 'linkedin', 'phone')),
  subject text not null,                      -- email address, Google or LinkedIn sub, E.164 phone
  created_at timestamptz not null default now(),
  primary key (provider, subject)
);
create index user_identities_user_idx on public.user_identities (user_id);

create table public.login_codes (
  id uuid primary key default gen_random_uuid(),
  email citext not null,
  code_hash text not null,                    -- HMAC-SHA256, never the digits
  expires_at timestamptz not null,
  attempts int not null default 0,
  consumed_at timestamptz,
  ip text,
  created_at timestamptz not null default now()
);
create index login_codes_email_idx on public.login_codes (email, created_at desc);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);

-- ---------------------------------------------------------------------------
-- Profiles (one per user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references public.users (id) on delete cascade,
  role public.user_role not null default 'member',
  status public.member_status not null default 'pending',
  full_name_ar text not null default '',
  full_name_en text not null default '',
  email text not null,
  phone text,                       -- E.164, used for the WhatsApp hand-off
  avatar_url text,
  headline text,                    -- current job title
  company text,
  company_id uuid,                  -- references companies, added below
  sector text,
  city text,
  years_experience int,
  linkedin_url text,
  bio text,
  career_goals text[] not null default '{}',
  interests text[] not null default '{}',
  help_offers text[] not null default '{}',
  open_to_mentoring boolean not null default false,
  open_to_referrals boolean not null default true,
  open_to_chats boolean not null default true,
  show_phone_to_connections boolean not null default true,   -- Q26: on by default, imported members too
  ai_opt_out boolean not null default false,                 -- Q22 B: "Don't suggest me in Mashbakni"
  locale text not null default 'ar' check (locale in ('ar', 'en', 'he')),
  gender text,
  date_of_birth date,
  academic_title text,
  is_manager boolean,
  mentoring_participated boolean,
  current_interests text[] not null default '{}',
  top_career_challenges text[] not null default '{}',
  interested_opportunities text[] not null default '{}',
  interested_in_mentoring text[] not null default '{}',
  cv_url text,
  cv_file text,                     -- Q25 B: uploaded PDF (Cloud Storage object name)
  onboarded_at timestamptz,
  notify_email boolean not null default true,
  notify_whatsapp boolean not null default true,
  notify_sms boolean not null default false,
  notify_prefs jsonb not null default '{}'::jsonb,
  phone_verified_at timestamptz,
  admin_notes text,
  last_seen_at timestamptz,
  deletion_requested_at timestamptz, -- Q31: done within 30 days
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_status_idx on public.profiles (status);
create index profiles_email_idx on public.profiles (lower(email));
create index profiles_company_idx on public.profiles (company_id);
create index profiles_search_idx on public.profiles using gin (
  to_tsvector('simple', coalesce(full_name_ar,'') || ' ' || coalesce(full_name_en,'') || ' ' ||
    coalesce(headline,'') || ' ' || coalesce(company,'') || ' ' || coalesce(sector,''))
);

-- Helper: is the current user an admin?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Helper: is the current user an active member (or admin)?
create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and (status = 'active' or role = 'admin'));
$$;

-- ---------------------------------------------------------------------------
-- Companies and follows
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  name_ar text,
  name_he text,
  aliases text[] not null default '{}',        -- lower-case spellings used to match members' "company" text
  logo_url text,
  website text,
  sector text,
  careers_url text,                             -- Workday, Greenhouse, Lever, SmartRecruiters, Ashby, Comeet or a page with JobPosting data
  location_filter text not null default 'israel' check (location_filter in ('israel', 'all')),
  sync_enabled boolean not null default true,
  last_synced_at timestamptz,
  last_sync_status text,
  last_sync_count int,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index companies_aliases_idx on public.companies using gin (aliases);

alter table public.profiles add constraint profiles_company_id_fkey
  foreign key (company_id) references public.companies (id) on delete set null;

create table public.company_follows (
  member_id uuid not null references public.profiles (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (member_id, company_id)
);

-- ---------------------------------------------------------------------------
-- Membership applications (public form, reviewed by admins)
-- ---------------------------------------------------------------------------
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null,
  city text,
  headline text not null,
  company text,
  sector text,
  years_experience int not null check (years_experience >= 0),
  linkedin_url text,
  motivation text not null,
  referral_source text,                           -- Q29 b: asked in step 3, keys from dropdown list REFERRAL_SOURCE
  age_confirmed boolean not null default false,   -- 18+ rule
  date_of_birth date,
  gender text check (gender in ('male', 'female')),
  academic_title text,
  is_manager boolean,
  mentoring_participated boolean,
  whatsapp_opt_in boolean not null default true,
  sms_opt_in boolean not null default false,
  locale text not null default 'ar',
  status public.application_status not null default 'pending',
  flagged boolean not null default false,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  reject_reason text,
  created_at timestamptz not null default now()
);
create index applications_email_idx on public.applications (lower(email));

-- ---------------------------------------------------------------------------
-- Events, registrations (RSVP, waitlist, QR check-in) and reviews
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title jsonb not null,
  description jsonb not null default '{}'::jsonb,
  cover_url text,
  location jsonb not null default '{}'::jsonb,
  is_online boolean not null default false,
  online_url text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity int,
  program_id uuid,
  status public.event_status not null default 'published',
  members_only boolean not null default true,
  cancellation_deadline_hours int not null default 12,
  registration_ends_at timestamptz,
  waitlist_enabled boolean not null default true,
  send_24h_reminder boolean not null default true,
  send_2h_reminder boolean not null default false,
  reminded_24h_at timestamptz,
  reminded_2h_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index events_starts_idx on public.events (starts_at);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  status public.registration_status not null default 'registered',
  checkin_code text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  checked_in_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, member_id)
);

create table public.event_reviews (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (event_id, member_id)
);

-- ---------------------------------------------------------------------------
-- Jobs (member posts, careers-site imports, shared links) and referral requests
-- ---------------------------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company text not null,
  company_id uuid references public.companies (id) on delete cascade,
  city text,
  location text,
  job_type public.job_type not null default 'full_time',
  work_mode public.work_mode not null default 'hybrid',
  is_managerial boolean not null default false,
  description text not null default '',
  requirements text,
  apply_url text,
  industry text,
  seniority text,
  notes_for_members text,
  source text not null default 'member' check (source in ('member', 'careers', 'link')),
  external_id text,
  external_url text,
  posted_by uuid references public.profiles (id) on delete cascade,
  is_open boolean not null default true,
  archived boolean not null default false,
  expires_at timestamptz not null default now() + interval '45 days',
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  constraint jobs_external_key unique (company_id, external_id)
);
create index jobs_open_idx on public.jobs (is_open, created_at desc);
create index jobs_company_idx on public.jobs (company_id, is_open);

create table public.referral_requests (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  insider_id uuid references public.profiles (id) on delete set null,
  message text not null,
  cv_url text,
  cv_file text,                     -- Q25 B: uploaded PDF, the requester picks it or a link
  status public.referral_status not null default 'pending',
  insider_note text,
  outcome text check (outcome in ('interview', 'offer', 'hired', 'no_news', 'rejected')),
  outcome_at timestamptz,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);
-- one open request per job per member; after a decline you can ask someone else
create unique index referrals_one_pending on public.referral_requests (job_id, requester_id) where status = 'pending';
create index referrals_insider_idx on public.referral_requests (insider_id, status);

-- ---------------------------------------------------------------------------
-- Connections (chat request, accepted, then WhatsApp)
-- ---------------------------------------------------------------------------
create table public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  message text not null,
  status public.connection_status not null default 'pending',
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  check (requester_id <> recipient_id),
  unique (requester_id, recipient_id)
);

-- ---------------------------------------------------------------------------
-- Asks and offers
-- ---------------------------------------------------------------------------
create table public.asks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('ask', 'offer')),
  title text not null,
  body text not null default '',
  tags text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index asks_open_idx on public.asks (status, created_at desc);

create table public.ask_replies (
  id uuid primary key default gen_random_uuid(),
  ask_id uuid not null references public.asks (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  unique (ask_id, member_id)
);

-- ---------------------------------------------------------------------------
-- Notifications: in-app items, admin template overrides, delivery log and outbox, broadcasts
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,               -- connection_request, connection_accepted, referral_request, referral_accepted, event_reminder, application_approved, system
  title jsonb not null,
  body jsonb not null default '{}'::jsonb,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_member_idx on public.notifications (member_id, created_at desc);

create table public.notification_templates (
  key text primary key,
  subject jsonb not null default '{}'::jsonb,
  body jsonb not null default '{}'::jsonb,
  whatsapp_template jsonb not null default '{}'::jsonb,
  email_enabled boolean not null default true,
  whatsapp_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.message_log (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('email', 'whatsapp', 'sms')),
  provider text,
  template text,
  recipient text not null,
  member_id uuid references public.profiles (id) on delete set null,
  status text not null check (status in ('pending', 'sent', 'failed', 'skipped', 'simulated')),
  attempts int not null default 0,
  next_attempt_at timestamptz,
  error text,
  body text,
  created_at timestamptz not null default now()
);
create index message_log_outbox_idx on public.message_log (next_attempt_at) where status = 'pending';

create table public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  title jsonb not null,
  body jsonb not null,
  channels text[] not null default '{inapp}',
  audience text not null default 'all',
  recipients int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- CMS content: programs, FAQs, member reviews (testimonials), partners, settings, dropdown lists, contact form
-- ---------------------------------------------------------------------------
create table public.programs (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title jsonb not null,
  summary jsonb not null default '{}'::jsonb,
  body jsonb not null default '{}'::jsonb,
  for_who jsonb not null default '{}'::jsonb,
  duration jsonb not null default '{}'::jsonb,
  sessions jsonb not null default '{}'::jsonb,
  benefits jsonb not null default '[]'::jsonb,         -- array of {"ar","en","he"}
  target_audience jsonb not null default '[]'::jsonb,  -- array of {"ar","en","he"}
  icon_url text,
  image_url text,
  sessions_count int,
  duration_months int,
  color text not null default '#117286',
  icon text not null default 'network',
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  question jsonb not null,
  answer jsonb not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table public.member_reviews (
  id uuid primary key default gen_random_uuid(),
  name jsonb not null,
  role_title jsonb not null default '{}'::jsonb,
  organization text,
  photo_url text,
  quote jsonb not null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_url text,
  website text,
  sort_order int not null default 0,
  is_active boolean not null default true
);

-- Key/value settings edited from the admin (hero, stats, floating avatars, limits ...)
create table public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

create table public.dropdown_options (
  id bigint generated always as identity primary key,
  type text not null,
  key text not null,
  label jsonb not null default '{}'::jsonb,
  sort_order int not null default 0,
  is_active boolean not null default true,
  status text not null default 'approved' check (status in ('approved', 'pending')),
  suggested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (type, key)
);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  subject text,
  message text not null,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);

-- Admin activity log
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles (id) on delete set null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Analytics (D13, cookieless: no IPs, no cookies, no user ids) and AI usage (D12)
-- ---------------------------------------------------------------------------
create table public.analytics_daily (
  day date not null,
  event text not null default 'page_view' check (event in ('page_view', 'application_started', 'application_submitted')),
  path text not null default '',
  locale text not null default '',
  referrer_host text not null default '',
  device text not null default 'desktop' check (device in ('mobile', 'desktop')),
  views int not null default 0,
  primary key (day, event, path, locale, referrer_host, device)
);

create table public.ai_usage (
  month date not null,              -- first day of the month
  member_id uuid not null references public.profiles (id) on delete cascade,
  messages int not null default 0,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_read_tokens int not null default 0,
  estimated_cost numeric(12, 4) not null default 0,
  primary key (month, member_id)
);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;            -- service-only: no policies, no grants
alter table public.user_identities enable row level security;  -- service-only
alter table public.login_codes enable row level security;      -- service-only
alter table public.rate_limits enable row level security;      -- service-only
alter table public.ai_usage enable row level security;         -- service-only
alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.company_follows enable row level security;
alter table public.applications enable row level security;
alter table public.events enable row level security;
alter table public.registrations enable row level security;
alter table public.event_reviews enable row level security;
alter table public.jobs enable row level security;
alter table public.referral_requests enable row level security;
alter table public.connections enable row level security;
alter table public.asks enable row level security;
alter table public.ask_replies enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_templates enable row level security;
alter table public.message_log enable row level security;
alter table public.broadcasts enable row level security;
alter table public.programs enable row level security;
alter table public.faqs enable row level security;
alter table public.member_reviews enable row level security;
alter table public.partners enable row level security;
alter table public.site_settings enable row level security;
alter table public.dropdown_options enable row level security;
alter table public.contact_messages enable row level security;
alter table public.audit_log enable row level security;
alter table public.analytics_daily enable row level security;

-- profiles: active members see active members; everyone sees self; admins see all
create policy "profiles read" on public.profiles for select
  using (id = auth.uid() or public.is_admin() or (public.is_active_member() and status = 'active'));
create policy "profiles update self" on public.profiles for update
  using (id = auth.uid()) with check (
    id = auth.uid()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and status = (select p.status from public.profiles p where p.id = auth.uid()));
create policy "profiles admin all" on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- companies: members read and add; admins manage. follows: own rows
create policy "companies read" on public.companies for select using (public.is_active_member() or public.is_admin());
create policy "companies add" on public.companies for insert with check (public.is_active_member() and created_by = auth.uid());
create policy "companies admin" on public.companies for all using (public.is_admin()) with check (public.is_admin());
create policy "follows own" on public.company_follows for all using (member_id = auth.uid()) with check (member_id = auth.uid());

-- applications: anyone can apply (new and unreviewed only); only admins read and update
create policy "applications insert" on public.applications for insert with check (
  age_confirmed and status = 'pending' and not flagged
  and reviewed_by is null and reviewed_at is null and review_note is null and reject_reason is null);
create policy "applications admin" on public.applications for all using (public.is_admin()) with check (public.is_admin());

-- events: published public events readable by all; members-only by members; admins all
create policy "events read" on public.events for select
  using (status = 'published' and (not members_only or public.is_active_member()) or public.is_admin());
create policy "events admin" on public.events for all using (public.is_admin()) with check (public.is_admin());

-- registrations: own rows readable; writes go through register_for_event, cancel_registration and checkin
create policy "registrations own read" on public.registrations for select using (member_id = auth.uid() or public.is_admin());
create policy "registrations admin update" on public.registrations for update using (public.is_admin()) with check (public.is_admin());
create policy "event reviews own" on public.event_reviews for all using (member_id = auth.uid() or public.is_admin()) with check (member_id = auth.uid());

-- jobs: members read; members post; poster or admin edits; admins run careers syncs
create policy "jobs read" on public.jobs for select using (public.is_active_member());
create policy "jobs insert" on public.jobs for insert with check (posted_by = auth.uid() and public.is_active_member());
create policy "jobs update" on public.jobs for update using (posted_by = auth.uid() or public.is_admin());
create policy "jobs delete" on public.jobs for delete using (posted_by = auth.uid() or public.is_admin());
create policy "jobs admin" on public.jobs for all using (public.is_admin()) with check (public.is_admin());

-- referral requests: requester, chosen insider (or the poster when no insider) and admins see them;
-- responses go through respond_referral, withdraw_referral and referral_outcome
create policy "referrals read" on public.referral_requests for select using (
  requester_id = auth.uid() or insider_id = auth.uid() or public.is_admin() or
  (insider_id is null and exists (select 1 from public.jobs j where j.id = job_id and j.posted_by = auth.uid())));
create policy "referrals insert" on public.referral_requests for insert with check (
  requester_id = auth.uid() and public.is_active_member() and status = 'pending' and (insider_id is null or insider_id <> auth.uid()));
create policy "referrals admin" on public.referral_requests for update using (public.is_admin());

-- connections: both parties see; requester creates a pending request; recipient responds (status only, see grants)
create policy "connections read" on public.connections for select using (requester_id = auth.uid() or recipient_id = auth.uid() or public.is_admin());
create policy "connections insert" on public.connections for insert with check (
  requester_id = auth.uid() and public.is_active_member() and status = 'pending');
create policy "connections respond" on public.connections for update using (recipient_id = auth.uid() or public.is_admin());

-- asks and offers: members read; authors write; replies seen by the replier and the ask's author
create policy "asks read" on public.asks for select using (public.is_active_member() or public.is_admin());
create policy "asks insert" on public.asks for insert with check (member_id = auth.uid() and public.is_active_member());
create policy "asks update" on public.asks for update using (member_id = auth.uid() or public.is_admin());
create policy "asks delete" on public.asks for delete using (member_id = auth.uid() or public.is_admin());
create policy "replies read" on public.ask_replies for select using (
  member_id = auth.uid() or public.is_admin() or exists (select 1 from public.asks a where a.id = ask_id and a.member_id = auth.uid()));
create policy "replies insert" on public.ask_replies for insert with check (
  member_id = auth.uid() and public.is_active_member() and not exists (select 1 from public.asks a where a.id = ask_id and a.member_id = auth.uid()));
create policy "replies delete" on public.ask_replies for delete using (member_id = auth.uid() or public.is_admin());

-- notifications: own only; admins all
create policy "notifications own" on public.notifications for select using (member_id = auth.uid());
create policy "notifications mark read" on public.notifications for update using (member_id = auth.uid());
create policy "notifications admin" on public.notifications for all using (public.is_admin()) with check (public.is_admin());
create policy "templates admin" on public.notification_templates for all using (public.is_admin()) with check (public.is_admin());
create policy "message log admin" on public.message_log for select using (public.is_admin());
create policy "broadcasts admin" on public.broadcasts for all using (public.is_admin()) with check (public.is_admin());

-- public CMS content
create policy "programs read" on public.programs for select using (is_active or public.is_admin());
create policy "programs admin" on public.programs for all using (public.is_admin()) with check (public.is_admin());
create policy "faqs read" on public.faqs for select using (is_active or public.is_admin());
create policy "faqs admin" on public.faqs for all using (public.is_admin()) with check (public.is_admin());
create policy "reviews read" on public.member_reviews for select using (is_active or public.is_admin());
create policy "reviews admin" on public.member_reviews for all using (public.is_admin()) with check (public.is_admin());
create policy "partners read" on public.partners for select using (is_active or public.is_admin());
create policy "partners admin" on public.partners for all using (public.is_admin()) with check (public.is_admin());
create policy "settings read" on public.site_settings for select using (true);
create policy "settings admin" on public.site_settings for all using (public.is_admin()) with check (public.is_admin());
create policy "dropdowns read" on public.dropdown_options for select using ((is_active and status = 'approved') or public.is_admin());
create policy "dropdowns suggest" on public.dropdown_options for insert with check (status = 'pending' and not is_active);
create policy "dropdowns admin" on public.dropdown_options for all using (public.is_admin()) with check (public.is_admin());
create policy "contact insert" on public.contact_messages for insert with check (true);
create policy "contact admin" on public.contact_messages for all using (public.is_admin()) with check (public.is_admin());
create policy "audit admin" on public.audit_log for all using (public.is_admin()) with check (public.is_admin());
-- analytics rows are written through the service pool; admins read them
create policy "analytics admin read" on public.analytics_daily for select using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Sign-in gate and first sign-in
-- ---------------------------------------------------------------------------
-- Email codes go only to members or approved applicants, so strangers cannot create accounts by typing any email.
-- A profile decides when one exists (suspended means no); otherwise an approved application lets the person in.
create or replace function public.can_sign_in(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from profiles where lower(email) = lower(p_email))
      then exists (select 1 from profiles where lower(email) = lower(p_email) and status <> 'suspended')
    else exists (select 1 from applications where lower(email) = lower(p_email) and status = 'approved')
  end;
$$;

-- Activate approved applicants on first sign-in, copying the application and channel choices (0005 version)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.applications;
begin
  select * into a from public.applications
   where lower(email) = lower(new.email) and status = 'approved'
   order by reviewed_at desc nulls last limit 1;
  insert into public.profiles (id, email, full_name_ar, full_name_en, phone, headline, company, sector, city,
                               years_experience, linkedin_url, gender, date_of_birth, academic_title, is_manager,
                               mentoring_participated, locale, notify_whatsapp, notify_sms, status)
  values (new.id, new.email,
          coalesce(a.full_name, ''),
          coalesce(a.full_name, ''),
          a.phone, a.headline, a.company, a.sector, a.city, a.years_experience, a.linkedin_url, a.gender, a.date_of_birth,
          a.academic_title, a.is_manager, a.mentoring_participated, coalesce(a.locale, 'ar'),
          coalesce(a.whatsapp_opt_in, true), coalesce(a.sms_opt_in, false),
          case when a.id is not null then 'active'::public.member_status else 'pending'::public.member_status end);
  return new;
end $$;
create trigger on_user_created after insert on public.users
  for each row execute function public.handle_new_user();

-- Duplicate-application check usable by anonymous visitors without exposing applications
create or replace function public.application_pending(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications where lower(email) = lower(p_email) and status = 'pending');
$$;

-- Members may not mark their own phone as verified: only the server (service pool) sets it.
create or replace function public.protect_phone_verified() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.phone_verified_at is distinct from old.phone_verified_at and auth.uid() is not null and not public.is_admin() then
    new.phone_verified_at := old.phone_verified_at;
  end if;
  -- changing the phone number clears its verification
  if new.phone is distinct from old.phone and new.phone_verified_at is not distinct from old.phone_verified_at then
    new.phone_verified_at := null;
  end if;
  return new;
end $$;
create trigger profiles_protect_phone_verified before update on public.profiles
  for each row execute function public.protect_phone_verified();

-- ---------------------------------------------------------------------------
-- Companies: match members' and jobs' company text
-- ---------------------------------------------------------------------------
create or replace function public.match_company(p_text text) returns uuid
language sql stable security definer set search_path = public as $$
  select c.id from companies c
  where p_text is not null and btrim(p_text) <> '' and (
    lower(c.name) = lower(btrim(p_text)) or lower(btrim(p_text)) = any (c.aliases)
    or lower(coalesce(c.name_ar, '')) = lower(btrim(p_text)) or lower(coalesce(c.name_he, '')) = lower(btrim(p_text)))
  order by c.created_at limit 1;
$$;

create or replace function public.profiles_link_company() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.company is distinct from old.company and new.company_id is not distinct from old.company_id then
    new.company_id := public.match_company(new.company);
  elsif new.company_id is null and new.company is not null then
    new.company_id := public.match_company(new.company);
  end if;
  return new;
end $$;
create trigger profiles_link_company before insert or update of company, company_id on public.profiles
  for each row execute function public.profiles_link_company();

create or replace function public.companies_backfill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles p set company_id = new.id
   where p.company_id is null and p.company is not null and (
     lower(btrim(p.company)) = lower(new.name) or lower(btrim(p.company)) = any (new.aliases)
     or lower(btrim(p.company)) = lower(coalesce(new.name_ar, '')) or lower(btrim(p.company)) = lower(coalesce(new.name_he, '')));
  update jobs j set company_id = new.id
   where j.company_id is null and (lower(btrim(j.company)) = lower(new.name) or lower(btrim(j.company)) = any (new.aliases));
  return new;
end $$;
create trigger companies_backfill after insert or update of name, aliases, name_ar, name_he on public.companies
  for each row execute function public.companies_backfill();

create or replace function public.jobs_link_company() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.company_id is null then new.company_id := public.match_company(new.company); end if;
  return new;
end $$;
create trigger jobs_link_company before insert on public.jobs for each row execute function public.jobs_link_company();

-- ---------------------------------------------------------------------------
-- In-app notifications
-- ---------------------------------------------------------------------------
create or replace function public.notify(p_member uuid, p_kind text, p_title jsonb, p_body jsonb, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (member_id, kind, title, body, link) values (p_member, p_kind, p_title, p_body, p_link);
$$;

-- Connection (coffee chat) notifications point to the Requests inbox (0004 version)
create or replace function public.on_connection_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if tg_op = 'INSERT' then
    select coalesce(nullif(full_name_ar,''), nullif(full_name_en,''), split_part(email,'@',1)) into n from profiles where id = new.requester_id;
    perform notify(new.recipient_id, 'connection_request',
      jsonb_build_object('ar', n || ' يطلب دردشة قصيرة معك', 'en', n || ' would like a short chat with you', 'he', n || ' מבקש/ת שיחה קצרה איתך'),
      jsonb_build_object('ar', new.message, 'en', new.message, 'he', new.message), '/app/requests');
  elsif new.status = 'accepted' and old.status <> 'accepted' then
    select coalesce(nullif(full_name_ar,''), nullif(full_name_en,''), split_part(email,'@',1)) into n from profiles where id = new.recipient_id;
    perform notify(new.requester_id, 'connection_accepted',
      jsonb_build_object('ar', n || ' وافق/ت على الدردشة. تواصلوا عبر واتساب', 'en', n || ' accepted your chat request. Continue on WhatsApp', 'he', n || ' אישר/ה את בקשת השיחה. המשיכו בוואטסאפ'),
      '{}'::jsonb, '/app/requests?tab=sent');
  end if;
  return new;
end $$;
create trigger connections_notify after insert or update on public.connections
  for each row execute function public.on_connection_change();

-- Referral notifications go to the chosen insider (or the poster) and back to the requester (0004 version)
create or replace function public.on_referral_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text; target uuid; jt text;
begin
  select coalesce(new.insider_id, posted_by), title into target, jt from jobs where id = new.job_id;
  if tg_op = 'INSERT' then
    select coalesce(nullif(full_name_ar,''), nullif(full_name_en,''), split_part(email,'@',1)) into n from profiles where id = new.requester_id;
    if target is not null then
      perform notify(target, 'referral_request',
        jsonb_build_object('ar', n || ' يطلب/تطلب توصية: ' || jt, 'en', n || ' asked you for a referral: ' || jt, 'he', n || ' ביקש/ה ממך המלצה: ' || jt),
        jsonb_build_object('ar', new.message, 'en', new.message, 'he', new.message), '/app/requests');
    end if;
  elsif new.status is distinct from old.status and new.status in ('accepted', 'declined') then
    perform notify(new.requester_id, case when new.status = 'accepted' then 'referral_accepted' else 'referral_declined' end,
      case when new.status = 'accepted'
        then jsonb_build_object('ar', 'تمت الموافقة على طلب التوصية: ' || jt, 'en', 'Your referral request was accepted: ' || jt, 'he', 'בקשת ההמלצה אושרה: ' || jt)
        else jsonb_build_object('ar', 'تحديث على طلب التوصية: ' || jt, 'en', 'Update on your referral request: ' || jt, 'he', 'עדכון לגבי בקשת ההמלצה: ' || jt) end,
      jsonb_build_object('ar', coalesce(new.insider_note, ''), 'en', coalesce(new.insider_note, ''), 'he', coalesce(new.insider_note, '')), '/app/requests');
  end if;
  return new;
end $$;
create trigger referrals_notify after insert or update on public.referral_requests
  for each row execute function public.on_referral_change();

create or replace function public.on_ask_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text; owner uuid; t text; k text;
begin
  select member_id, title, kind into owner, t, k from asks where id = new.ask_id;
  select coalesce(nullif(full_name_ar,''), nullif(full_name_en,''), split_part(email,'@',1)) into n from profiles where id = new.member_id;
  perform notify(owner, 'ask_reply',
    case when k = 'ask'
      then jsonb_build_object('ar', n || ' يعرض المساعدة: ' || t, 'en', n || ' offered to help: ' || t, 'he', n || ' מציע/ה לעזור: ' || t)
      else jsonb_build_object('ar', n || ' مهتم/ة بعرضك: ' || t, 'en', n || ' is interested in your offer: ' || t, 'he', n || ' מתעניין/ת בהצעה שלך: ' || t) end,
    jsonb_build_object('ar', new.message, 'en', new.message, 'he', new.message), '/app/asks/' || new.ask_id);
  return new;
end $$;
create trigger ask_reply_notify after insert on public.ask_replies for each row execute function public.on_ask_reply();

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
-- Seat counts are visible to everyone (registrations themselves are private)
create or replace function public.event_counts(ids uuid[]) returns table (event_id uuid, n int)
language sql stable security definer set search_path = public as $$
  select r.event_id, count(*)::int from registrations r
  where r.event_id = any(ids) and r.status in ('registered', 'attended') group by r.event_id;
$$;

-- RSVP with automatic waitlist
create or replace function public.register_for_event(p_event uuid) returns public.registration_status
language plpgsql security definer set search_path = public as $$
declare cap int; taken int; st public.registration_status;
begin
  if not public.is_active_member() then raise exception 'not a member'; end if;
  select capacity into cap from events where id = p_event and status = 'published' for update;
  if not found then raise exception 'event not found'; end if;
  select count(*) into taken from registrations where event_id = p_event and status in ('registered', 'attended') and member_id <> auth.uid();
  st := case when cap is not null and taken >= cap then 'waitlist' else 'registered' end;
  insert into registrations (event_id, member_id, status) values (p_event, auth.uid(), st)
  on conflict (event_id, member_id) do update set status = excluded.status, created_at = now()
    where registrations.status = 'cancelled';
  return st;
end $$;

-- Cancel and promote the first person on the waitlist
create or replace function public.cancel_registration(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare nxt uuid; t jsonb;
begin
  update registrations set status = 'cancelled' where event_id = p_event and member_id = auth.uid() and status in ('registered', 'waitlist');
  select id into nxt from registrations where event_id = p_event and status = 'waitlist' order by created_at limit 1;
  if nxt is not null and (select count(*) from registrations where event_id = p_event and status in ('registered','attended'))
       < coalesce((select capacity from events where id = p_event), 2147483647) then
    update registrations set status = 'registered' where id = nxt;
    select title into t from events where id = p_event;
    perform notify((select member_id from registrations where id = nxt), 'event_reminder',
      jsonb_build_object('ar', 'حصلت على مقعد: ' || (t->>'ar'), 'en', 'You got a seat: ' || (t->>'en'), 'he', 'קיבלת מקום: ' || (t->>'he')),
      '{}'::jsonb, '/app/events/' || p_event);
  end if;
end $$;

-- Admin check-in by ticket code
create or replace function public.checkin(p_event uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r registrations; n text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into r from registrations where event_id = p_event and checkin_code = trim(p_code) and status <> 'cancelled';
  if not found then return jsonb_build_object('ok', false); end if;
  select coalesce(nullif(full_name_ar, ''), nullif(full_name_en, ''), split_part(email, '@', 1)) into n from profiles where id = r.member_id;
  if r.checked_in_at is not null then return jsonb_build_object('ok', true, 'already', true, 'name', n); end if;
  update registrations set checked_in_at = now(), status = 'attended' where id = r.id;
  return jsonb_build_object('ok', true, 'already', false, 'name', n);
end $$;

-- ---------------------------------------------------------------------------
-- Connections, referrals, insiders, asks: functions that keep state changes and aggregates safe
-- ---------------------------------------------------------------------------
-- Contact details are only revealed after a connection is accepted
create or replace function public.connection_phone(p_other uuid) returns text
language sql stable security definer set search_path = public as $$
  select p.phone from profiles p
  where p.id = p_other and p.show_phone_to_connections and exists (
    select 1 from connections c where c.status = 'accepted' and
      ((c.requester_id = auth.uid() and c.recipient_id = p_other) or (c.recipient_id = auth.uid() and c.requester_id = p_other)));
$$;

-- Actions go through functions so nobody can mark their own request as accepted
create or replace function public.respond_referral(p_id uuid, p_accept boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update referral_requests r set status = case when p_accept then 'accepted'::referral_status else 'declined'::referral_status end,
         insider_note = nullif(btrim(coalesce(p_note, '')), ''), responded_at = now()
   where r.id = p_id and r.status = 'pending' and (
     r.insider_id = auth.uid() or (r.insider_id is null and exists (select 1 from jobs j where j.id = r.job_id and j.posted_by = auth.uid())));
  if not found then raise exception 'not allowed'; end if;
end $$;

create or replace function public.withdraw_referral(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update referral_requests set status = 'withdrawn', responded_at = now() where id = p_id and requester_id = auth.uid() and status = 'pending';
end $$;

create or replace function public.referral_outcome(p_id uuid, p_outcome text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update referral_requests set outcome = p_outcome, outcome_at = now() where id = p_id and requester_id = auth.uid() and status = 'accepted';
end $$;

-- Insiders at a company with their current load, for fair rotation (aggregates only)
create or replace function public.company_insiders(p_company uuid) returns table (
  member_id uuid, pending int, accepted int, answered int, total int, last_asked timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id,
         count(*) filter (where r.status = 'pending')::int,
         count(*) filter (where r.status = 'accepted')::int,
         count(*) filter (where r.status in ('accepted', 'declined'))::int,
         count(r.id)::int,
         max(r.created_at)
    from profiles p
    left join referral_requests r on r.insider_id = p.id
   where public.is_active_member() and p.company_id = p_company and p.status = 'active' and p.open_to_referrals
   group by p.id;
$$;

create or replace function public.ask_reply_counts(ids uuid[]) returns table (ask_id uuid, n int)
language sql stable security definer set search_path = public as $$
  select r.ask_id, count(*)::int from ask_replies r where r.ask_id = any(ids) and public.is_active_member() group by r.ask_id;
$$;

-- "Helped N members": accepted referrals given + accepted chats + answers to asks (aggregates only)
create or replace function public.member_stats(ids uuid[]) returns table (member_id uuid, referrals int, chats int, answers int, hires int)
language sql stable security definer set search_path = public as $$
  select m.id,
    (select count(*) from referral_requests r where r.insider_id = m.id and r.status = 'accepted')::int,
    (select count(*) from connections c where c.recipient_id = m.id and c.status = 'accepted')::int,
    (select count(*) from ask_replies a where a.member_id = m.id)::int,
    (select count(*) from referral_requests r where r.insider_id = m.id and r.outcome = 'hired')::int
  from unnest(ids) as m(id)
  where public.is_active_member();
$$;

-- Public stats for "Mashbak Pulse" and the homepage counter (0004 version)
create or replace function public.platform_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'members', (select count(*) from profiles where status = 'active'),
    'companies', (select count(distinct company_id) from profiles where status = 'active' and company_id is not null),
    'events_upcoming', (select count(*) from events where status = 'published' and starts_at > now()),
    'jobs_open', (select count(*) from jobs where is_open and not archived and expires_at > now()),
    'connections', (select count(*) from connections where status = 'accepted'),
    'referrals', (select count(*) from referral_requests where status = 'accepted'),
    'hires', (select count(*) from referral_requests where outcome = 'hired'),
    'programs', (select count(*) from programs where is_active)
  );
$$;

-- ---------------------------------------------------------------------------
-- Grants (docs/plans/M1.md decision 3): only the group role mashbak_app, never a login role
-- ---------------------------------------------------------------------------
grant usage on schema auth, public to mashbak_app;
grant execute on function auth.uid() to mashbak_app;

grant select, insert, update, delete on all tables in schema public to mashbak_app;
grant usage, select on all sequences in schema public to mashbak_app;
alter default privileges in schema public grant select, insert, update, delete on tables to mashbak_app;
alter default privileges in schema public grant usage, select on sequences to mashbak_app;

-- Auth tables, AI usage and the migration ledger are service-only (owner).
revoke all on public.users, public.user_identities, public.login_codes, public.rate_limits, public.ai_usage from mashbak_app;
do $$
begin
  if to_regclass('public.schema_migrations') is not null then
    revoke all on public.schema_migrations from mashbak_app;
  end if;
end $$;

-- A recipient (or admin) answers a chat request: status and responded_at only.
revoke update on public.connections from mashbak_app;
grant update (status, responded_at) on public.connections to mashbak_app;

-- Functions keep Postgres's default EXECUTE for PUBLIC (only this environment's two logins can connect);
-- notify() writes notifications for anyone, so only the owner (inside the triggers and functions above) runs it.
revoke execute on function public.notify(uuid, text, jsonb, jsonb, text) from public;
