-- «تعرّفت عليهم؟»: after check-in, a member sees the other members who checked in to the same event.
-- Privacy (decided by the owner):
--   * a member appears only if they checked in to that event AND opted in (show_at_events, off by default);
--   * the viewer must have checked in to that event and opted in too, otherwise nothing is returned;
--   * only public fields (id, names, avatar, headline, company), never phone, email or registration rows;
--   * the list closes 14 days after the event ends.
-- registrations RLS stays own-rows-only; this function is the only path to other members' check-ins.

alter table public.profiles add column if not exists show_at_events boolean not null default false;

-- Check-ins are set only by admins (public.checkin). The 0001 policies let a member insert and update their own
-- registration rows, so without this a member could forge checked_in_at / status = 'attended' (or move a checked-in
-- row to another event) and read that event's list. Members keep register, cancel and waitlist (via the RPCs);
-- the server with the service role (no auth.uid()) is not affected.
create or replace function public.protect_checkin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.checked_in_at is not null or new.status = 'attended' then
      raise exception 'check-in is set by admins only' using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.checked_in_at is distinct from old.checked_in_at
       or (new.status = 'attended' and old.status is distinct from 'attended')
       or new.event_id is distinct from old.event_id
       or new.member_id is distinct from old.member_id then
      raise exception 'check-in is set by admins only' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists registrations_protect_checkin on public.registrations;
create trigger registrations_protect_checkin before insert or update on public.registrations
  for each row execute function public.protect_checkin();

create or replace function public.event_checked_in_peers(p_event uuid) returns table (
  id uuid, full_name_ar text, full_name_en text, avatar_url text, headline text, company text, open_to_chats boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name_ar, p.full_name_en, p.avatar_url, p.headline, p.company, coalesce(p.open_to_chats, true)
    from public.registrations r
    join public.profiles p on p.id = r.member_id
   where r.event_id = p_event
     and r.member_id <> auth.uid()
     and r.checked_in_at is not null
     and r.status <> 'cancelled'
     and p.status = 'active'
     and p.show_at_events
     -- the caller: an active member who checked in to this event and opted in
     and auth.uid() is not null
     and public.is_active_member()
     and exists (
       select 1
         from public.registrations me
         join public.profiles mp on mp.id = me.member_id
         join public.events e on e.id = me.event_id
        where me.event_id = p_event
          and me.member_id = auth.uid()
          and me.checked_in_at is not null
          and me.checked_in_at <= now()
          and me.status <> 'cancelled'
          and e.status = 'published'
          and mp.show_at_events
          and now() <= coalesce(e.ends_at, e.starts_at) + interval '14 days')
   order by p.full_name_ar, p.full_name_en;
$$;

revoke all on function public.event_checked_in_peers(uuid) from public;
revoke all on function public.event_checked_in_peers(uuid) from anon;
grant execute on function public.event_checked_in_peers(uuid) to authenticated;
