-- 0003 M3 fixes: findings of the M2 and M3 pre-merge review (0003_m3.sql is applied on staging and stays as it is).
--
-- R1  referral_requests.to_poster: set on insert (no insider chosen); replaces "insider_id is null" as "addressed to
--     the poster" in the read policy and respond_referral, so a deleted insider (insider_id set null) never hands
--     the request and its CV to the poster.
-- R2  jobs.closed_by_admin: a job an admin closed cannot be reopened (or edited) by its poster.
-- R3  register_for_event promotes the waitlist first when seats are free, so nobody jumps a waiting queue; it returns
--     the promoted member ids for event_promoted.
-- R5  request_referral reads the requester's cv_file under a row lock (FOR SHARE), so a concurrent CV replacement
--     (FOR UPDATE in the upload route) cannot delete the object between the read and the insert.
-- R6  register_for_event returns jsonb {result, created, promoted}: created is true only when this call inserted the
--     row or reused a cancelled one (the confirmation goes out once).
-- R8  checkin admits only registered (and already attended) tickets; a waitlisted ticket comes back as
--     {ok: false, reason: 'waitlist', name}.
-- R24 my_cancelled_event(): a member who holds a registration still sees a cancelled event (read-only).
-- R25 event_waitlist_counts(): waitlist sizes for the admin event list (admins only).

-- R1 ------------------------------------------------------------------------------------------------------------------
alter table public.referral_requests add column to_poster boolean not null default false;
update public.referral_requests set to_poster = (insider_id is null);

-- The flag is decided once, at insert, from the chosen insider (also for seeds and imports that insert directly).
create or replace function public.referral_set_to_poster() returns trigger
language plpgsql set search_path = public as $$
begin
  new.to_poster := new.insider_id is null;
  return new;
end $$;
create trigger referral_requests_to_poster before insert on public.referral_requests
  for each row execute function public.referral_set_to_poster();

drop policy "referrals read" on public.referral_requests;
create policy "referrals read" on public.referral_requests for select using (
  requester_id = auth.uid() or insider_id = auth.uid() or public.is_admin() or
  (to_poster and exists (select 1 from public.jobs j where j.id = job_id and j.posted_by = auth.uid())));

create or replace function public.respond_referral(p_id uuid, p_accept boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update referral_requests r set status = case when p_accept then 'accepted'::referral_status else 'declined'::referral_status end,
         insider_note = nullif(btrim(coalesce(p_note, '')), ''), responded_at = now()
   where r.id = p_id and r.status = 'pending' and (
     r.insider_id = auth.uid() or (r.to_poster and exists (select 1 from jobs j where j.id = r.job_id and j.posted_by = auth.uid())));
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;

-- R1 + R5: same checks as 0003; the CV column is read under FOR SHARE.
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
    -- Held until commit: the CV replace path (FOR UPDATE) waits, then sees this request referencing the object.
    select cv_file into f from profiles where id = me for share;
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

-- R2 ------------------------------------------------------------------------------------------------------------------
alter table public.jobs add column closed_by_admin boolean not null default false;

drop policy "jobs insert" on public.jobs;
create policy "jobs insert" on public.jobs for insert with check (
  posted_by = auth.uid() and public.is_active_member() and source in ('member', 'link') and external_id is null and not closed_by_admin);
drop policy "jobs update" on public.jobs;
create policy "jobs update" on public.jobs for update using (public.is_admin() or (posted_by = auth.uid() and not closed_by_admin))
  with check (public.is_admin() or (posted_by = auth.uid() and source in ('member', 'link') and external_id is null and not closed_by_admin));

-- R3 + R6 -------------------------------------------------------------------------------------------------------------
drop function public.register_for_event(uuid);
create function public.register_for_event(p_event uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); e events; mine registrations; taken int; st registration_status; promoted uuid[] := '{}'; n int;
begin
  if me is null or not exists (select 1 from profiles where id = me and status = 'active') then
    raise exception 'not a member' using errcode = '42501';
  end if;
  -- The event row lock serialises registrations, so the capacity is never exceeded.
  select * into e from events where id = p_event and status = 'published' for update;
  if not found then return jsonb_build_object('result', 'not_found', 'created', false, 'promoted', '[]'::jsonb); end if;
  if e.starts_at <= now() or (e.registration_ends_at is not null and e.registration_ends_at <= now()) then
    return jsonb_build_object('result', 'closed', 'created', false, 'promoted', '[]'::jsonb);
  end if;
  -- Seats freed outside cancel_registration (account deletion, admin edits) go to the waiting queue first.
  if exists (select 1 from registrations where event_id = p_event and status = 'waitlist') then
    promoted := public.promote_waitlist_internal(p_event);
  end if;
  select * into mine from registrations where event_id = p_event and member_id = me;
  if found and mine.status in ('registered', 'attended') then
    return jsonb_build_object('result', 'registered', 'created', false, 'promoted', to_jsonb(promoted));
  end if;
  if found and mine.status = 'waitlist' then
    return jsonb_build_object('result', 'waitlist', 'created', false, 'promoted', to_jsonb(promoted));
  end if;
  select count(*) into taken from registrations where event_id = p_event and status in ('registered', 'attended');
  if e.capacity is not null and taken >= e.capacity then
    if not e.waitlist_enabled then return jsonb_build_object('result', 'full', 'created', false, 'promoted', to_jsonb(promoted)); end if;
    st := 'waitlist';
  else
    st := 'registered';
  end if;
  -- A cancelled row is reused with a fresh created_at (back of the waitlist). clock_timestamp(), not now(): the
  -- waitlist order is the order in which registrations got the event lock, not when their transactions began.
  insert into registrations (event_id, member_id, status, created_at) values (p_event, me, st, clock_timestamp())
  on conflict (event_id, member_id) do update set status = excluded.status, created_at = excluded.created_at, checked_in_at = null
    where registrations.status = 'cancelled';
  get diagnostics n = row_count;
  return jsonb_build_object('result', st::text, 'created', n > 0, 'promoted', to_jsonb(promoted));
end $$;

-- R8 ------------------------------------------------------------------------------------------------------------------
create or replace function public.checkin(p_event uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r registrations; n text;
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  select * into r from registrations where event_id = p_event and checkin_code = lower(btrim(coalesce(p_code, '')))
     and status in ('registered', 'attended', 'waitlist');
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select coalesce(nullif(full_name_ar, ''), nullif(full_name_en, ''), split_part(email, '@', 1)) into n from profiles where id = r.member_id;
  if r.status = 'waitlist' then return jsonb_build_object('ok', false, 'reason', 'waitlist', 'name', n); end if;
  if r.checked_in_at is not null or r.status = 'attended' then return jsonb_build_object('ok', true, 'already', true, 'name', n); end if;
  update registrations set checked_in_at = now(), status = 'attended' where id = r.id;
  return jsonb_build_object('ok', true, 'already', false, 'name', n);
end $$;

-- R24 -----------------------------------------------------------------------------------------------------------------
-- A cancelled event, only for a member who still holds a (not cancelled) registration for it. Read-only.
create or replace function public.my_cancelled_event(p_event uuid) returns setof public.events
language sql stable security definer set search_path = public as $$
  select e.* from events e
   where e.id = p_event and e.status = 'cancelled' and auth.uid() is not null
     and exists (select 1 from registrations r where r.event_id = e.id and r.member_id = auth.uid() and r.status <> 'cancelled');
$$;

-- R25 -----------------------------------------------------------------------------------------------------------------
create or replace function public.event_waitlist_counts(ids uuid[]) returns table (event_id uuid, n int)
language sql stable security definer set search_path = public as $$
  select r.event_id, count(*)::int from registrations r
   where public.is_admin() and r.event_id = any(ids) and r.status = 'waitlist' group by r.event_id;
$$;

-- Grants --------------------------------------------------------------------------------------------------------------
revoke execute on function
  public.referral_set_to_poster(), public.register_for_event(uuid), public.my_cancelled_event(uuid), public.event_waitlist_counts(uuid[])
  from public;
grant execute on function public.register_for_event(uuid), public.my_cancelled_event(uuid), public.event_waitlist_counts(uuid[]) to mashbak_app;
