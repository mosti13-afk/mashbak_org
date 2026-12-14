-- Auto-accept list (PLAN D123, Mostafa 14 Dec 2026, "List in Admin"): the people Mostafa invites personally (for the
-- annual conference) still fill in the normal application, so they give consent and their details, but an application
-- whose email or phone is on the list admins keep here is accepted at once and gets the usual welcome. The list is for
-- admins only (read, add, renew, remove); visitors and members cannot read or write it. Entries are kept 30 days: the match
-- ignores expired ones and the daily cleanup (notify/bulk.ts cleanupM5) deletes them. Idempotent.
create table if not exists public.preapproved_contacts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('email', 'phone')),
  value text not null check (length(value) between 3 and 120),
  note text check (note is null or length(note) <= 200),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  expires_at timestamptz not null default now() + interval '30 days',
  unique (kind, value)
);

alter table public.preapproved_contacts enable row level security;
revoke truncate on public.preapproved_contacts from mashbak_app;
drop policy if exists "preapproved admin read" on public.preapproved_contacts;
create policy "preapproved admin read" on public.preapproved_contacts for select using (public.is_admin());
drop policy if exists "preapproved admin insert" on public.preapproved_contacts;
create policy "preapproved admin insert" on public.preapproved_contacts for insert with check (public.is_admin());
drop policy if exists "preapproved admin update" on public.preapproved_contacts;
create policy "preapproved admin update" on public.preapproved_contacts for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "preapproved admin delete" on public.preapproved_contacts;
create policy "preapproved admin delete" on public.preapproved_contacts for delete using (public.is_admin());

-- A phone as the list keeps it (E.164, as lib/phone.ts toE164 makes it) from what the application stored (lib/schemas
-- application.ts normalizePhone): 00 to +, a local 0 to +972, a trunk 0 after +972 dropped.
create or replace function public.preapproved_phone(p text) returns text
language sql immutable set search_path = public as $$
  select case when d = '' then null else '+' || d end from (
    select case when x like '9720%' then '972' || substr(x, 5) else x end as d from (
      select case when y like '00%' then substr(y, 3) when y like '0%' then '972' || substr(y, 2) else y end as x from (
        select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as y) a) b) c
$$;

-- Accepts one pending application through the list (the core of the two functions below; no grant of its own). Each
-- entry is single-use and claimed race-safe (for update skip locked: two applications cannot use one entry). A phone
-- entry counts only while no other person carries that phone: no application with another email and no profile with
-- another email (the join form does not verify phones, so a listed phone must not open the door to someone else). When
-- both an email and a phone entry match, both are used. Then the same columns an admin's acceptance sets (status,
-- reviewed_at, review note; the admin as reviewer when an admin's paste triggered it), the same profile update (a profile
-- opened before acceptance becomes active, with the application's news choice) and an audit row.
-- Returns {app, by_email} or null.
create or replace function public.preapproved_accept(p_app uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.applications; ph text; phone_ok boolean; kinds text[];
begin
  select * into a from applications where id = p_app and status = 'pending' for update;
  if a.id is null then return null; end if;
  ph := preapproved_phone(a.phone);
  phone_ok := ph is not null
    and not exists (select 1 from applications b where lower(b.email) <> lower(a.email) and preapproved_phone(b.phone) = ph)
    and not exists (select 1 from profiles p where lower(p.email) <> lower(a.email) and preapproved_phone(p.phone) = ph);
  with claimed as (
    update preapproved_contacts set used_at = now()
     where id in (select id from preapproved_contacts
                   where used_at is null and expires_at > now()
                     and ((kind = 'email' and value = lower(a.email)) or (phone_ok and kind = 'phone' and value = ph))
                   for update skip locked)
    returning kind)
  select array_agg(kind) into kinds from claimed;
  if kinds is null then return null; end if;
  update applications set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid(),
         review_note = coalesce(nullif(review_note, ''), 'auto: preapproved list'), reject_reason = null, reject_notify_at = null
   where id = a.id returning * into a;
  update profiles set status = 'active',
         notify_prefs = case when a.news_consent is false
           then notify_prefs || '{"digest":{"email":false,"whatsapp":false,"sms":false},"news":{"email":false,"whatsapp":false,"sms":false}}'::jsonb
           else notify_prefs end,
         news_consent_at = case when a.news_consent is not false then coalesce(news_consent_at, a.created_at) else news_consent_at end
   where lower(email) = lower(a.email) and status = 'pending';
  insert into audit_log (actor, action, detail)
  values (auth.uid(), 'application.auto_approve', jsonb_build_object('id', a.id, 'email', a.email, 'by', kinds));
  return jsonb_build_object('app', to_jsonb(a), 'by_email', 'email' = any(kinds));
end $$;
revoke execute on function public.preapproved_accept(uuid) from public;

-- (A first draft of 0054 returned setof applications; the return type changed.)
drop function if exists public.auto_approve_listed(text);

-- Called by the join form right after it stored an application (server/actions/apply.ts): the newest pending
-- application of this email, through the list. It reads the phone from the stored application, never from the caller.
create or replace function public.auto_approve_listed(p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare app uuid;
begin
  select id into app from applications where lower(email) = lower(p_email) and status = 'pending' order by created_at desc limit 1;
  if app is null then return null; end if;
  return preapproved_accept(app);
end $$;

-- Called after an admin added entries: pending applications that already match are accepted now. Admins only.
create or replace function public.approve_listed_pending() returns setof jsonb
language plpgsql security definer set search_path = public as $$
declare app uuid; r jsonb;
begin
  if not is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  for app in
    select a.id from applications a
     where a.status = 'pending'
       and exists (select 1 from preapproved_contacts c where c.used_at is null and c.expires_at > now()
                     and ((c.kind = 'email' and c.value = lower(a.email)) or (c.kind = 'phone' and c.value = preapproved_phone(a.phone))))
     order by a.created_at
  loop
    r := preapproved_accept(app);
    if r is not null then return next r; end if;
  end loop;
end $$;

revoke execute on function public.auto_approve_listed(text) from public;
grant execute on function public.auto_approve_listed(text) to mashbak_app;
revoke execute on function public.approve_listed_pending() from public;
grant execute on function public.approve_listed_pending() to mashbak_app;
