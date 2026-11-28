-- 0003 M3: member core (docs/plans/M3.md section 1)
--
-- 1. Profile privacy (decision 1): profiles rows are readable only by their owner and admins. Other members are read
--    through the view member_profiles (owner-owned, security_barrier), which exposes only the columns one member may
--    see of another and only while the viewer is an active member. The view is read-only for mashbak_app (a simple
--    view is auto-updatable as its owner, which would bypass every profile policy). protect_profile_columns() keeps
--    email, admin_notes, avatar_url, cv_file, deletion_requested_at, onboarded_at and created_at out of reach of
--    direct DML by the runtime login (admins excepted); security definer functions and the service pool pass.
--    set_deletion_request() is the member's only way to set or clear deletion_requested_at (decision 12).
-- 2. Function-only writes (decision 2): connections and referral requests are written only through security definer
--    functions that return result codes for expected refusals; mashbak_app loses insert and update on connections
--    and insert on referral_requests. Execute on every new function goes to mashbak_app only.
-- 3. Chat requests (decision 3): request_connection() (invalid, closed, exists, cooldown, rate, ok) with thresholds
--    from site_settings and a per-requester advisory lock; respond_connection() for the recipient. The pair is unique
--    only while pending or accepted, so a member may ask again after the cooldown.
-- 4. Referrals (decision 4): request_referral() (closed, invalid, duplicate, ok); one open (pending or accepted)
--    request per member per job; respond_referral(), withdraw_referral() and referral_outcome() raise 42501 when
--    nothing matched.
-- 5. Events (decision 5): register_for_event() returns text (not_found, closed, registered, waitlist, full) and locks
--    the event row; cancel_registration() returns jsonb with the cancellation deadline and the promoted members;
--    promote_waitlist_internal() (owner only) and promote_waitlist() (admins). checkin() matches codes ignoring case.
-- 8. One notification path (decision 8): the SQL notification triggers are dropped (the app's notify() writes the
--    in-app rows); cancel_registration() no longer notifies; members may update only read_at on notifications.
-- 12. Account deletion (decision 12): jobs, asks and replies stay without a name when a member is deleted.
-- 13. Jobs (decision 13): members insert (and update to) only member or link jobs without an external id.

-- 1. Profile privacy --------------------------------------------------------------------------------------------------
drop policy "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (id = auth.uid() or public.is_admin());

create view public.member_profiles with (security_barrier = true) as
  select id, full_name_ar, full_name_en, avatar_url, headline, company, company_id, sector, city, years_experience,
         linkedin_url, bio, career_goals, interests, help_offers, open_to_mentoring, open_to_referrals, open_to_chats, created_at
    from public.profiles
   where status = 'active' and public.is_active_member();
grant select on public.member_profiles to mashbak_app;
revoke insert, update, delete, truncate on public.member_profiles from mashbak_app;

create or replace function public.protect_profile_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Plain function: current_user is the runtime login on direct DML, the owner inside security definer functions.
  if pg_has_role(current_user, 'mashbak_app', 'member') and not public.is_admin() and (
       new.email is distinct from old.email or new.admin_notes is distinct from old.admin_notes
    or new.avatar_url is distinct from old.avatar_url or new.cv_file is distinct from old.cv_file
    or new.deletion_requested_at is distinct from old.deletion_requested_at
    or new.onboarded_at is distinct from old.onboarded_at or new.created_at is distinct from old.created_at) then
    raise exception 'protected profile column' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_protect_columns before update on public.profiles
  for each row execute function public.protect_profile_columns();

create or replace function public.set_deletion_request(p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid() and status = 'active') then
    raise exception 'not a member' using errcode = '42501';
  end if;
  update profiles set deletion_requested_at = case when p_on then coalesce(deletion_requested_at, now()) else null end
   where id = auth.uid();
end $$;

-- Integer setting with a default (admin-editable thresholds, M2).
create or replace function public.setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select case when (value #>> '{}') ~ '^\d+(\.\d+)?$' then round((value #>> '{}')::numeric)::int end
                     from site_settings where key = p_key), p_default);
$$;

-- 3. Chat requests ----------------------------------------------------------------------------------------------------
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.connections'::regclass and contype = 'u' loop
    execute format('alter table public.connections drop constraint %I', c);
  end loop;
end $$;
create unique index connections_open_pair on public.connections
  (least(requester_id, recipient_id), greatest(requester_id, recipient_id)) where status in ('pending', 'accepted');
create index connections_requester_created_idx on public.connections (requester_id, created_at desc);
create index connections_recipient_idx on public.connections (recipient_id, status);

create or replace function public.request_connection(p_to uuid, p_message text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); msg text := btrim(coalesce(p_message, '')); t profiles;
begin
  if me is null or not exists (select 1 from profiles where id = me and status = 'active') then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if p_to is null or p_to = me or char_length(msg) < 5 or char_length(msg) > 600 then return 'invalid'; end if;
  select * into t from profiles where id = p_to;
  if not found or t.status <> 'active' then return 'invalid'; end if;
  if not t.open_to_chats then return 'closed'; end if;
  -- One requester at a time: the rate count and the insert are race-safe.
  perform pg_advisory_xact_lock(hashtext('conn:' || me::text));
  if exists (select 1 from connections c where c.status in ('pending', 'accepted') and
             ((c.requester_id = me and c.recipient_id = p_to) or (c.requester_id = p_to and c.recipient_id = me))) then
    return 'exists';
  end if;
  if exists (select 1 from connections c where c.requester_id = me and c.recipient_id = p_to and c.status = 'declined'
              and c.responded_at > now() - make_interval(days => public.setting_int('CONTACT_REQUEST_COOLDOWN_DAYS', 7))) then
    return 'cooldown';
  end if;
  if (select count(*) from connections c where c.requester_id = me
        and c.created_at > now() - make_interval(hours => public.setting_int('SPAM_TIME_WINDOW_HOURS', 24)))
     >= public.setting_int('SPAM_CONNECTION_THRESHOLD', 20) then
    return 'rate';
  end if;
  begin
    insert into connections (requester_id, recipient_id, message) values (me, p_to, msg);
  exception when unique_violation then
    return 'exists';
  end;
  return 'ok';
end $$;

create or replace function public.respond_connection(p_id uuid, p_accept boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update connections set status = case when p_accept then 'accepted'::connection_status else 'declined'::connection_status end,
         responded_at = now()
   where id = p_id and recipient_id = auth.uid() and status = 'pending';
  return found;
end $$;

drop policy "connections insert" on public.connections;
drop policy "connections respond" on public.connections;
revoke insert, update on public.connections from mashbak_app;

-- 4. Referrals --------------------------------------------------------------------------------------------------------
drop index public.referrals_one_pending;
create unique index referrals_one_open on public.referral_requests (job_id, requester_id) where status in ('pending', 'accepted');
create index referrals_requester_idx on public.referral_requests (requester_id, created_at desc);

create or replace function public.request_referral(p_job uuid, p_insider uuid, p_message text, p_cv text, p_cv_url text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); msg text := btrim(coalesce(p_message, '')); j jobs; f text; u text;
begin
  if me is null or not exists (select 1 from profiles where id = me and status = 'active') then
    raise exception 'not a member' using errcode = '42501';
  end if;
  select * into j from jobs where id = p_job;
  if not found or not j.is_open or j.archived or j.expires_at <= now() then return 'closed'; end if;
  if char_length(msg) < 5 or char_length(msg) > 1500 then return 'invalid'; end if;
  if p_insider is not null then
    if p_insider = me then return 'invalid'; end if;
    if not exists (select 1 from profiles p where p.id = p_insider and p.status = 'active' and (
         p.id = j.posted_by or (j.company_id is not null and p.company_id = j.company_id and p.open_to_referrals))) then
      return 'invalid';
    end if;
  elsif j.posted_by is null or j.posted_by = me
        or not exists (select 1 from profiles p where p.id = j.posted_by and p.status = 'active') then
    return 'invalid';
  end if;
  if p_cv = 'file' then
    select cv_file into f from profiles where id = me;
    if f is null then return 'invalid'; end if;
  elsif p_cv = 'link' then
    u := btrim(coalesce(p_cv_url, ''));
    if u !~* '^https://' or char_length(u) > 600 then return 'invalid'; end if;
  elsif p_cv is distinct from 'none' then
    return 'invalid';
  end if;
  if exists (select 1 from referral_requests where job_id = p_job and requester_id = me and status in ('pending', 'accepted')) then
    return 'duplicate';
  end if;
  begin
    insert into referral_requests (job_id, requester_id, insider_id, message, cv_file, cv_url)
    values (p_job, me, p_insider, msg, f, u);
  exception when unique_violation then
    return 'duplicate';
  end;
  return 'ok';
end $$;

create or replace function public.respond_referral(p_id uuid, p_accept boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update referral_requests r set status = case when p_accept then 'accepted'::referral_status else 'declined'::referral_status end,
         insider_note = nullif(btrim(coalesce(p_note, '')), ''), responded_at = now()
   where r.id = p_id and r.status = 'pending' and (
     r.insider_id = auth.uid() or (r.insider_id is null and exists (select 1 from jobs j where j.id = r.job_id and j.posted_by = auth.uid())));
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;

create or replace function public.withdraw_referral(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update referral_requests set status = 'withdrawn', responded_at = now() where id = p_id and requester_id = auth.uid() and status = 'pending';
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;

create or replace function public.referral_outcome(p_id uuid, p_outcome text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update referral_requests set outcome = p_outcome, outcome_at = now() where id = p_id and requester_id = auth.uid() and status = 'accepted';
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;

drop policy "referrals insert" on public.referral_requests;
revoke insert on public.referral_requests from mashbak_app;

-- 5. Events -----------------------------------------------------------------------------------------------------------
create index registrations_event_status_idx on public.registrations (event_id, status, created_at);

-- Promotes the earliest waitlisted members while seats are free and the event has not started. Owner only.
create or replace function public.promote_waitlist_internal(p_event uuid) returns uuid[]
language plpgsql security definer set search_path = public as $$
declare e events; taken int; nxt registrations; out uuid[] := '{}';
begin
  select * into e from events where id = p_event for update;
  if not found or e.status <> 'published' or e.starts_at <= now() then return out; end if;
  select count(*) into taken from registrations where event_id = p_event and status in ('registered', 'attended');
  loop
    exit when e.capacity is not null and taken >= e.capacity;
    select * into nxt from registrations where event_id = p_event and status = 'waitlist' order by created_at, id limit 1 for update;
    exit when not found;
    update registrations set status = 'registered' where id = nxt.id;
    out := out || nxt.member_id;
    taken := taken + 1;
  end loop;
  return out;
end $$;

create or replace function public.promote_waitlist(p_event uuid) returns uuid[]
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  return public.promote_waitlist_internal(p_event);
end $$;

drop function public.register_for_event(uuid);
create function public.register_for_event(p_event uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); e events; mine registrations; taken int; st registration_status;
begin
  if me is null or not exists (select 1 from profiles where id = me and status = 'active') then
    raise exception 'not a member' using errcode = '42501';
  end if;
  -- The event row lock serialises registrations, so the capacity is never exceeded.
  select * into e from events where id = p_event and status = 'published' for update;
  if not found then return 'not_found'; end if;
  if e.starts_at <= now() or (e.registration_ends_at is not null and e.registration_ends_at <= now()) then return 'closed'; end if;
  select * into mine from registrations where event_id = p_event and member_id = me;
  if found and mine.status in ('registered', 'attended') then return 'registered'; end if;
  if found and mine.status = 'waitlist' then return 'waitlist'; end if;
  select count(*) into taken from registrations where event_id = p_event and status in ('registered', 'attended');
  if e.capacity is not null and taken >= e.capacity then
    if not e.waitlist_enabled then return 'full'; end if;
    st := 'waitlist';
  else
    st := 'registered';
  end if;
  -- A cancelled row is reused with a fresh created_at (back of the waitlist). clock_timestamp(), not now(): the
  -- waitlist order is the order in which registrations got the event lock, not when their transactions began.
  insert into registrations (event_id, member_id, status, created_at) values (p_event, me, st, clock_timestamp())
  on conflict (event_id, member_id) do update set status = excluded.status, created_at = excluded.created_at, checked_in_at = null
    where registrations.status = 'cancelled';
  return st::text;
end $$;

drop function public.cancel_registration(uuid);
create function public.cancel_registration(p_event uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); e events; mine registrations; promoted uuid[] := '{}';
begin
  if me is null then raise exception 'not a member' using errcode = '42501'; end if;
  select * into e from events where id = p_event for update;
  select * into mine from registrations where event_id = p_event and member_id = me for update;
  if e.id is null or mine.id is null or mine.status not in ('registered', 'waitlist') then
    return jsonb_build_object('result', 'not_registered', 'promoted', '[]'::jsonb);
  end if;
  if mine.status = 'registered' and now() > e.starts_at - make_interval(hours => e.cancellation_deadline_hours) then
    return jsonb_build_object('result', 'deadline', 'promoted', '[]'::jsonb);
  end if;
  update registrations set status = 'cancelled' where id = mine.id;
  if mine.status = 'registered' then promoted := public.promote_waitlist_internal(p_event); end if;
  return jsonb_build_object('result', 'cancelled', 'promoted', to_jsonb(promoted));
end $$;

-- Admin check-in by ticket code (codes are lower-case hex; scanning or typing may change the case).
create or replace function public.checkin(p_event uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r registrations; n text;
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  select * into r from registrations where event_id = p_event and checkin_code = lower(btrim(coalesce(p_code, ''))) and status <> 'cancelled';
  if not found then return jsonb_build_object('ok', false); end if;
  select coalesce(nullif(full_name_ar, ''), nullif(full_name_en, ''), split_part(email, '@', 1)) into n from profiles where id = r.member_id;
  if r.checked_in_at is not null then return jsonb_build_object('ok', true, 'already', true, 'name', n); end if;
  update registrations set checked_in_at = now(), status = 'attended' where id = r.id;
  return jsonb_build_object('ok', true, 'already', false, 'name', n);
end $$;

-- 8. One notification path --------------------------------------------------------------------------------------------
drop trigger connections_notify on public.connections;
drop trigger referrals_notify on public.referral_requests;
drop trigger ask_reply_notify on public.ask_replies;
drop function public.on_connection_change();
drop function public.on_referral_change();
drop function public.on_ask_reply();
revoke update on public.notifications from mashbak_app;
grant update (read_at) on public.notifications to mashbak_app;

-- 12. Account deletion keeps jobs, asks and replies without a name ----------------------------------------------------
alter table public.jobs drop constraint jobs_posted_by_fkey;
alter table public.jobs add constraint jobs_posted_by_fkey foreign key (posted_by) references public.profiles (id) on delete set null;
alter table public.asks alter column member_id drop not null;
alter table public.asks drop constraint asks_member_id_fkey;
alter table public.asks add constraint asks_member_id_fkey foreign key (member_id) references public.profiles (id) on delete set null;
alter table public.ask_replies alter column member_id drop not null;
alter table public.ask_replies drop constraint ask_replies_member_id_fkey;
alter table public.ask_replies add constraint ask_replies_member_id_fkey foreign key (member_id) references public.profiles (id) on delete set null;

-- 13. Jobs ------------------------------------------------------------------------------------------------------------
drop policy "jobs insert" on public.jobs;
create policy "jobs insert" on public.jobs for insert with check (
  posted_by = auth.uid() and public.is_active_member() and source in ('member', 'link') and external_id is null);
-- The poster may edit their job but not turn it into a careers import either (admins use "jobs admin").
drop policy "jobs update" on public.jobs;
create policy "jobs update" on public.jobs for update using (posted_by = auth.uid() or public.is_admin())
  with check (public.is_admin() or (posted_by = auth.uid() and source in ('member', 'link') and external_id is null));

-- Grants for the new and replaced functions (decision 2) -------------------------------------------------------------
revoke execute on function
  public.set_deletion_request(boolean), public.setting_int(text, int), public.request_connection(uuid, text),
  public.respond_connection(uuid, boolean), public.request_referral(uuid, uuid, text, text, text),
  public.respond_referral(uuid, boolean, text), public.withdraw_referral(uuid), public.referral_outcome(uuid, text),
  public.register_for_event(uuid), public.cancel_registration(uuid), public.promote_waitlist(uuid),
  public.promote_waitlist_internal(uuid), public.checkin(uuid, text)
  from public;
grant execute on function
  public.set_deletion_request(boolean), public.request_connection(uuid, text), public.respond_connection(uuid, boolean),
  public.request_referral(uuid, uuid, text, text, text), public.respond_referral(uuid, boolean, text),
  public.withdraw_referral(uuid), public.referral_outcome(uuid, text), public.register_for_event(uuid),
  public.cancel_registration(uuid), public.promote_waitlist(uuid), public.checkin(uuid, text)
  to mashbak_app;
