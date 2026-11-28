-- «تعرّفت عليهم؟»: after check-in, a member sees the other members who checked in to the same event.
-- Privacy (decided by the owner):
--   * a member appears only if they checked in to that event AND opted in (show_at_events, off by default);
--   * the viewer must have checked in to that event and opted in too, otherwise nothing is returned;
--   * only public fields (id, names, avatar, headline, company), never phone, email or registration rows;
--   * the list closes 14 days after the event ends.
-- registrations RLS stays own-rows-only; this function is the only path to other members' check-ins.

alter table public.profiles add column if not exists show_at_events boolean not null default false;

create or replace function public.event_checked_in_peers(p_event uuid) returns table (
  id uuid, full_name_ar text, full_name_en text, avatar_url text, headline text, company text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name_ar, p.full_name_en, p.avatar_url, p.headline, p.company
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
          and mp.show_at_events
          and now() <= coalesce(e.ends_at, e.starts_at) + interval '14 days')
   order by p.full_name_ar, p.full_name_en;
$$;

revoke all on function public.event_checked_in_peers(uuid) from public;
revoke all on function public.event_checked_in_peers(uuid) from anon;
grant execute on function public.event_checked_in_peers(uuid) to authenticated;
