-- Who is coming to an event (PLAN D124, Mostafa 14 Dec 2026, after the mock-up: "good go"). Before an event, members
-- see how many registered, a few faces and the full list of those who registered and show their name. A registration
-- made from now on shows the member's name (the booking button says so); a registration made before this change stays
-- hidden until its member chooses to show it. Each member can hide or show their own name at any time.
-- Registrations stay private otherwise: members still never read registrations directly. Idempotent.

-- Existing rows get false (hidden), rows inserted from now on get true.
alter table public.registrations add column if not exists show_going boolean not null default false;
alter table public.registrations alter column show_going set default true;

-- The members registered for an upcoming published event who show their name, newest first. Active members only, and
-- only for an event the caller may read (the "events read" policy, migration 0014: a closed group's event is for its
-- members, admins, members holding a registration and its door helpers).
create or replace function public.event_going(e uuid) returns table (member_id uuid, registered_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.member_id, r.created_at
    from registrations r join events ev on ev.id = r.event_id
   where r.event_id = e and r.status in ('registered', 'attended') and r.show_going
     and ev.status = 'published' and ev.ends_at > now()
     and public.is_active_member()
     and (public.is_admin() or ev.program_id is null or not public.closed_to_me(ev.program_id)
          or exists (select 1 from registrations x where x.event_id = e and x.member_id = auth.uid() and x.status <> 'cancelled')
          or public.at_door(e))
   order by r.created_at desc
   limit 500;
$$;
revoke all on function public.event_going(uuid) from public;
grant execute on function public.event_going(uuid) to mashbak_app;

-- The caller shows or hides their own name on one event's list.
create or replace function public.set_my_going(e uuid, show boolean) returns void
language sql security definer set search_path = public as $$
  update registrations set show_going = coalesce(show, false) where event_id = e and member_id = auth.uid();
$$;
revoke all on function public.set_my_going(uuid, boolean) from public;
grant execute on function public.set_my_going(uuid, boolean) to mashbak_app;
