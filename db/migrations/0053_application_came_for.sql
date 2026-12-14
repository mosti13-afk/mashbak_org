-- «قدّم طلبًا وسجّل للمؤتمر» (the Studio's idea, Mostafa's yes 13 Dec 2026, PLAN D122). Registration for the annual
-- conference is for members only, so a professional who comes from the conference card applies first. The application
-- remembers that it came from the card (came_for = 'conference'), and once it is approved Home shows the member one
-- card that leads to the events page («احجز مقعدك»). Nothing is sent and nothing is booked automatically.
-- The member reads only their own flag, through my_came_for(): applications have no member read policy. Idempotent.
alter table public.applications add column if not exists came_for text;
alter table public.applications drop constraint if exists applications_came_for_check;
alter table public.applications add constraint applications_came_for_check check (came_for is null or came_for in ('conference'));

-- The viewer's latest approved application, matched by the email of their profile (as at first sign-in)
create or replace function public.my_came_for() returns table (came_for text, approved_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.came_for, a.reviewed_at
    from applications a join profiles p on lower(p.email) = lower(a.email)
   where p.id = auth.uid() and a.status = 'approved'
   order by a.reviewed_at desc nulls last, a.created_at desc
   limit 1
$$;

revoke execute on function public.my_came_for() from public;
grant execute on function public.my_came_for() to mashbak_app;
