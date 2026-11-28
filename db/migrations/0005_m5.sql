-- 0005 M5: channels, phone verification, webhook, AI (docs/plans/M5.md section 2). Each block names its decision.
--
-- 2, 8. message_log carries every channel: WhatsApp payload, provider message id, delivery status from Meta's webhook;
--       the bulk claim index now covers every channel; per-minute count of real Meta sends; due-row index per channel.
-- 9.    Phone verification rows (server side, attempts cap, simulated code only for simulated rows) and
--       profiles.phone_verified_via ('twilio' or 'simulated'); members never set it.
-- 8.    webhook_events: idempotency keys for Meta statuses and inbound messages.
-- 11.   ai_calls (reserve then settle; no conversation content, Q22 B) replaces the unused ai_usage from 0001.
-- 12.   assistant_members: member_profiles minus ai_opt_out, with last_seen_at for ranking.

-- 2, 8. Multi-channel outbox and delivery status ----------------------------------------------------------------------
alter table public.message_log
  add column payload jsonb,                       -- WhatsApp {name, lang, params}; never secrets
  add column provider_message_id text,            -- Meta wamid, Twilio SID
  add column delivery_status text check (delivery_status in ('sent', 'delivered', 'read', 'failed')),
  add column delivery_at timestamptz,
  add column delivery_error text;
create unique index message_log_provider_msg_idx on public.message_log (provider, provider_message_id)
  where provider_message_id is not null;
drop index if exists public.message_log_bulk_idx;
create index message_log_bulk_idx on public.message_log (channel, created_at)
  where status = 'pending' and batch is not null;
create index message_log_meta_sent_idx on public.message_log (sent_at) where provider = 'meta';
create index message_log_due_idx on public.message_log (channel, next_attempt_at) where status = 'pending';

-- 9. Phone verification -----------------------------------------------------------------------------------------------
alter table public.profiles add column phone_verified_via text check (phone_verified_via in ('twilio', 'simulated'));
create table public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles (id) on delete cascade,
  phone text not null,                            -- E.164
  channel text not null check (channel in ('sms', 'whatsapp')),
  provider text not null check (provider in ('twilio', 'simulated')),
  code_hash text,                                 -- simulated only
  sim_code text,                                  -- simulated only, shown on screen (spec)
  attempts int not null default 0,
  nonce uuid not null unique,                     -- lesson a
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at timestamptz,                          -- consumed, cancelled or replaced
  check ((provider = 'simulated') = (code_hash is not null))
);
create unique index phone_verifications_open_idx on public.phone_verifications (member_id) where closed_at is null;
create index phone_verifications_expiry_idx on public.phone_verifications (expires_at);

-- 8. Webhook idempotency ----------------------------------------------------------------------------------------------
create table public.webhook_events (
  id text primary key,                            -- "<wamid>:<status>" or the inbound message id
  received_at timestamptz not null default now()
);
create index webhook_events_received_idx on public.webhook_events (received_at);

-- 11. AI calls (replaces the unused ai_usage table from 0001; no conversation content, Q22 B) -------------------------
drop table if exists public.ai_usage;
create table public.ai_calls (
  id uuid primary key,                            -- client requestId (lesson a)
  member_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('chat', 'pitch', 'profile')),
  day date not null,                              -- Asia/Jerusalem
  month date not null,                            -- first day of the Asia/Jerusalem month
  status text not null default 'reserved' check (status in ('reserved', 'done', 'refused', 'failed')),
  reserved_usd numeric(10, 4) not null,
  cost_usd numeric(10, 4),
  input_tokens int, output_tokens int, cache_read_tokens int, cache_write_tokens int,
  latency_ms int,
  error text,                                     -- code only
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index ai_calls_member_day_idx on public.ai_calls (member_id, day, kind);
create index ai_calls_month_idx on public.ai_calls (month, status);

-- 12. Members Mashbakni may suggest (Q22 B): member_profiles minus ai_opt_out -----------------------------------------
create view public.assistant_members with (security_barrier = true) as
  select id, full_name_ar, full_name_en, headline, company, company_id, sector, city, years_experience,
         open_to_mentoring, open_to_referrals, open_to_chats, last_seen_at
    from public.profiles
   where status = 'active' and not ai_opt_out and public.is_active_member();
grant select on public.assistant_members to mashbak_app;
revoke insert, update, delete, truncate on public.assistant_members from mashbak_app;

-- RLS and grants: service-only tables; admins read ai_calls ----------------------------------------------------------
-- The 0001 default privileges grant DML on new tables to mashbak_app; take it back.
alter table public.phone_verifications enable row level security;
alter table public.webhook_events enable row level security;
alter table public.ai_calls enable row level security;
revoke all on public.phone_verifications, public.webhook_events from mashbak_app;
revoke insert, update, delete, truncate on public.ai_calls from mashbak_app;
create policy "ai calls admin read" on public.ai_calls for select using (public.is_admin());

-- 9. profiles.phone_verified_via: members never set it. The 0001 trigger body plus two rules: a member's change to
--    phone_verified_via is reverted, and a phone change clears it together with phone_verified_at.
create or replace function public.protect_phone_verified() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.phone_verified_at is distinct from old.phone_verified_at and auth.uid() is not null and not public.is_admin() then
    new.phone_verified_at := old.phone_verified_at;
  end if;
  if new.phone_verified_via is distinct from old.phone_verified_via and auth.uid() is not null and not public.is_admin() then
    new.phone_verified_via := old.phone_verified_via;
  end if;
  -- changing the phone number clears its verification
  if new.phone is distinct from old.phone and new.phone_verified_at is not distinct from old.phone_verified_at then
    new.phone_verified_at := null;
    new.phone_verified_via := null;
  end if;
  return new;
end $$;
