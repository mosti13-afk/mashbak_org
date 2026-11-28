-- 0012: closed groups, and who attended an event (Mostafa, 13 Nov 2026).

-- 1. Groups are closed by default: "some groups are only for specific people, you cannot just add people who are
--    not in it". A closed group has no join button; an admin adds and removes its members, and members who are not in
--    it do not see the group at all. An open group works as before (one tap to join or leave). The accountants' forum,
--    the high-tech club and قهوة مشبك are closed; قهوة مشبك becomes a group.
alter table public.programs add column if not exists group_closed boolean not null default true;
update public.programs set is_group = true where slug = 'qahwa-mashbak';

-- Membership test for policies: a policy on group_members cannot read group_members itself (infinite recursion).
create or replace function public.in_group(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where program_id = g and member_id = auth.uid());
$$;
revoke all on function public.in_group(uuid) from public;
grant execute on function public.in_group(uuid) to mashbak_app;

-- Who is in a group: admins, the group's own members, and for an open group every active member.
drop policy if exists "group members read" on public.group_members;
create policy "group members read" on public.group_members for select using (
  public.is_admin()
  or (public.is_active_member() and (public.in_group(program_id)
      or exists (select 1 from public.programs g where g.id = program_id and not g.group_closed))));

-- Joining: a member joins an open group; an admin adds anyone to any group.
drop policy if exists "group members join" on public.group_members;
create policy "group members join" on public.group_members for insert with check (
  public.is_admin()
  or (member_id = auth.uid() and public.is_active_member()
      and exists (select 1 from public.programs g where g.id = program_id and g.is_group and g.is_active and not g.group_closed)));

-- Leaving: a member leaves an open group; an admin removes anyone.
drop policy if exists "group members leave" on public.group_members;
create policy "group members leave" on public.group_members for delete using (
  public.is_admin()
  or (member_id = auth.uid() and exists (select 1 from public.programs g where g.id = program_id and not g.group_closed)));

-- 2. Who came to an event, for the members who came (Mostafa: "everyone who attended is listed by default"), from the
--    end of the event for 14 days. "Came" is checked in (attended) when the event used check-in, otherwise registered.
--    Registrations stay private (decision 5): this function returns member ids only, and only to a member who came.
create or replace function public.event_attendees(e uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with ev as (select id from events where id = e and status = 'published' and ends_at <= now() and ends_at > now() - interval '14 days'),
       came as (
         select r.member_id from registrations r join ev on ev.id = r.event_id
          where r.status = case when exists (select 1 from registrations x where x.event_id = e and x.status = 'attended')
                                then 'attended'::registration_status else 'registered'::registration_status end)
  select member_id from came where exists (select 1 from came me where me.member_id = auth.uid()) and member_id <> auth.uid();
$$;
revoke all on function public.event_attendees(uuid) from public;
grant execute on function public.event_attendees(uuid) to mashbak_app;

-- 3. Door helpers (Mostafa, 13 Nov 2026: "add door helper role"). An admin names members as door helpers for ONE
--    event. A helper checks tickets in for that event only (scan, code, or by name), sees names only (no email, no
--    phone, nothing of Admin), and the access ends one day after the event ends.
create table if not exists public.event_helpers (
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, member_id)
);
alter table public.event_helpers enable row level security;
drop policy if exists "event helpers read" on public.event_helpers;
create policy "event helpers read" on public.event_helpers for select using (public.is_admin() or member_id = auth.uid());
drop policy if exists "event helpers add" on public.event_helpers;
create policy "event helpers add" on public.event_helpers for insert with check (public.is_admin());
drop policy if exists "event helpers remove" on public.event_helpers;
create policy "event helpers remove" on public.event_helpers for delete using (public.is_admin());

-- May the caller check tickets in for this event: an admin, or one of its helpers until a day after it ends.
create or replace function public.at_door(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_active_member() and exists (
    select 1 from event_helpers h join events e on e.id = h.event_id
     where h.event_id = p_event and h.member_id = auth.uid() and e.status = 'published' and e.ends_at > now() - interval '1 day'));
$$;
revoke all on function public.at_door(uuid) from public;
grant execute on function public.at_door(uuid) to mashbak_app;

-- checkin (0003_m3_fixes R8) now admits door helpers; a helper's check-in is written to the audit log here, because
-- audit_log accepts inserts from admins only (an admin's check-in is audited by the app as before).
create or replace function public.checkin(p_event uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r registrations; n text;
begin
  if not public.at_door(p_event) then raise exception 'door only' using errcode = '42501'; end if;
  select * into r from registrations where event_id = p_event and checkin_code = lower(btrim(coalesce(p_code, '')))
     and status in ('registered', 'attended', 'waitlist');
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select coalesce(nullif(full_name_ar, ''), nullif(full_name_en, ''), split_part(email, '@', 1)) into n from profiles where id = r.member_id;
  if r.status = 'waitlist' then return jsonb_build_object('ok', false, 'reason', 'waitlist', 'name', n); end if;
  if r.checked_in_at is not null or r.status = 'attended' then return jsonb_build_object('ok', true, 'already', true, 'name', n); end if;
  update registrations set checked_in_at = now(), status = 'attended' where id = r.id;
  if not public.is_admin() then
    insert into audit_log (actor, action, detail) values (auth.uid(), 'event.checkin', jsonb_build_object('event', p_event, 'registration', r.id, 'door', true));
  end if;
  return jsonb_build_object('ok', true, 'already', false, 'name', n);
end $$;

-- The ticket behind a code, for the confirmation card at the door: name and state only.
create or replace function public.door_preview(p_event uuid, p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', coalesce(nullif(p.full_name_ar, ''), nullif(p.full_name_en, ''), split_part(p.email, '@', 1)),
                            'status', r.status, 'checked_in_at', r.checked_in_at)
    from registrations r join profiles p on p.id = r.member_id
   where public.at_door(p_event) and r.event_id = p_event and r.checkin_code = lower(btrim(coalesce(p_code, '')))
     and r.status in ('registered', 'attended', 'waitlist');
$$;
revoke all on function public.door_preview(uuid, text) from public;
grant execute on function public.door_preview(uuid, text) to mashbak_app;

-- The door list: who holds a seat, by name, with the check-in time. No email, no phone, no ticket code.
create or replace function public.door_list(p_event uuid)
returns table (id uuid, name_ar text, name_en text, checked_in_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, p.full_name_ar, p.full_name_en, r.checked_in_at
    from registrations r join profiles p on p.id = r.member_id
   where public.at_door(p_event) and r.event_id = p_event and r.status in ('registered', 'attended')
   order by coalesce(nullif(p.full_name_ar, ''), p.full_name_en), r.id;
$$;
revoke all on function public.door_list(uuid) from public;
grant execute on function public.door_list(uuid) to mashbak_app;

-- Check-in by name: the row of the door list, never the ticket code.
create or replace function public.checkin_reg(p_event uuid, p_reg uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.at_door(p_event) then raise exception 'door only' using errcode = '42501'; end if;
  select checkin_code into c from registrations where id = p_reg and event_id = p_event;
  if c is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  return public.checkin(p_event, c);
end $$;
revoke all on function public.checkin_reg(uuid, uuid) from public;
grant execute on function public.checkin_reg(uuid, uuid) to mashbak_app;

-- 4. The weekly cap on optional messages counts a member's recent rows.
create index if not exists message_log_member_idx on public.message_log (member_id, created_at desc) where member_id is not null;
