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

-- Called by the join form right after it stored an application (server/actions/apply.ts). Accepts the newest pending
-- application of this email when the email, or the phone that application carries, is on the list and not expired:
-- the same columns an admin's acceptance sets (status, reviewed_at, review note; no reviewer), the same profile update
-- (a profile opened before acceptance becomes active, with the application's news choice), and an audit row. Returns
-- the accepted application, or nothing. It reads the phone from the stored application, never from the caller.
create or replace function public.auto_approve_listed(p_email text) returns setof public.applications
language plpgsql security definer set search_path = public as $$
declare a public.applications; hit uuid;
begin
  select * into a from applications where lower(email) = lower(p_email) and status = 'pending'
   order by created_at desc limit 1 for update;
  if a.id is null then return; end if;
  select id into hit from preapproved_contacts
   where expires_at > now()
     and ((kind = 'email' and value = lower(a.email)) or (kind = 'phone' and value = preapproved_phone(a.phone)))
   order by kind limit 1;
  if hit is null then return; end if;
  update applications set status = 'approved', reviewed_at = now(), reviewed_by = null,
         review_note = coalesce(nullif(review_note, ''), 'auto: preapproved list'), reject_reason = null, reject_notify_at = null
   where id = a.id returning * into a;
  update preapproved_contacts set used_at = now() where id = hit;
  update profiles set status = 'active',
         notify_prefs = case when a.news_consent is false
           then notify_prefs || '{"digest":{"email":false,"whatsapp":false,"sms":false},"news":{"email":false,"whatsapp":false,"sms":false}}'::jsonb
           else notify_prefs end,
         news_consent_at = case when a.news_consent is not false then coalesce(news_consent_at, a.created_at) else news_consent_at end
   where lower(email) = lower(a.email) and status = 'pending';
  insert into audit_log (actor, action, detail)
  values (null, 'application.auto_approve', jsonb_build_object('id', a.id, 'email', a.email, 'entry', hit));
  return next a;
end $$;

revoke execute on function public.auto_approve_listed(text) from public;
grant execute on function public.auto_approve_listed(text) to mashbak_app;
