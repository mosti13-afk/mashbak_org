-- 0002 M2: public site, joining, admin core (docs/plans/M2.md section 1)
--
-- 1. Events (decision 14): published events, members-only included, are readable by everyone; registration stays
--    members-only. The repo blanks online_url unless the viewer is registered or an admin.
-- 2. Audit log (decision 10): append-only. Admins read every row and insert rows with actor = themselves; update and
--    delete are revoked from the app role. Indexes for the newest-first list and the action filter.
-- 3. Duplicate applications (decision 9): application_duplicate(email) for anonymous visitors (a pending application
--    or an existing profile) plus a partial unique index, so two concurrent submissions cannot both be pending.
-- 4. Contact messages remember the visitor's locale (the reply goes out in it).
-- 5. Email outbox (decision 11): message_log keeps the rendered subject, HTML and locale of each pending email, the
--    reply-to address for retries, and when it was sent. Index for the newest-first delivery log.
-- 6. Analytics funnel (decision 5): application_step2 and application_step3 join the allowed events.
-- 7. Suspension (decision 16): suspending a profile bumps users.session_version, which revokes its sessions.
-- 8. Own role (decision 16): admins cannot change their own role or status through the app role (members are already
--    held by the "profiles update self" policy); service writes (no auth.uid()) are not affected.

-- 1. Events ---------------------------------------------------------------------------------------------------------
drop policy "events read" on public.events;
create policy "events read" on public.events for select using (status = 'published' or public.is_admin());

-- 2. Audit log ------------------------------------------------------------------------------------------------------
drop policy "audit admin" on public.audit_log;
create policy "audit read" on public.audit_log for select using (public.is_admin());
create policy "audit insert" on public.audit_log for insert with check (public.is_admin() and actor = auth.uid());
revoke update, delete, truncate on public.audit_log from mashbak_app;
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_action_idx on public.audit_log (action, created_at desc);

-- 3. Duplicate applications -----------------------------------------------------------------------------------------
create unique index applications_one_pending_idx on public.applications (lower(email)) where status = 'pending';

create or replace function public.application_duplicate(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications where lower(email) = lower(p_email) and status = 'pending')
      or exists (select 1 from profiles where lower(email) = lower(p_email));
$$;
grant execute on function public.application_duplicate(text) to mashbak_app;

-- 4. Contact messages -----------------------------------------------------------------------------------------------
alter table public.contact_messages add column locale text not null default 'ar' check (locale in ('ar', 'en', 'he'));

-- 5. Email outbox ---------------------------------------------------------------------------------------------------
alter table public.message_log
  add column subject text,
  add column html text,
  add column locale text,
  add column reply_to text,
  add column sent_at timestamptz;
create index message_log_created_idx on public.message_log (created_at desc);

-- 6. Analytics funnel -----------------------------------------------------------------------------------------------
alter table public.analytics_daily drop constraint analytics_daily_event_check;
alter table public.analytics_daily add constraint analytics_daily_event_check
  check (event in ('page_view', 'application_started', 'application_step2', 'application_step3', 'application_submitted'));

-- 7. Suspension revokes sessions ------------------------------------------------------------------------------------
create or replace function public.revoke_on_suspend() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'suspended' and old.status is distinct from 'suspended' then
    update users set session_version = session_version + 1 where id = new.id;
  end if;
  return new;
end $$;
create trigger profiles_revoke_on_suspend after update of status on public.profiles
  for each row execute function public.revoke_on_suspend();

-- 8. Nobody changes their own role or status ------------------------------------------------------------------------
create or replace function public.protect_own_role() returns trigger
language plpgsql as $$
begin
  -- Members are already held by the "profiles update self" policy; this guards admins ("profiles admin all").
  if auth.uid() is not null and new.id = auth.uid() and public.is_admin()
     and (new.role is distinct from old.role or new.status is distinct from old.status) then
    raise exception 'cannot change own role or status' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_protect_own_role before update of role, status on public.profiles
  for each row execute function public.protect_own_role();
