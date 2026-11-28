-- Registering again after a cancellation starts the registration fresh (review 16 Nov 2026, BUG-02). A member who
-- declined by the WhatsApp button (status cancelled, rsvp declined) and then registered again kept rsvp 'declined':
-- the confirmation request and the day-before message left them out, and the Attendance tab counted them as registered
-- and declined. A reused cancelled row now clears the answer, the feedback, the reason for missing and the check-in,
-- and forgets which event WhatsApp steps were sent for it, so the new seat gets them again.
-- Same body as 0003_m3_fixes.sql otherwise (R3, R6): the waitlist is promoted first, and the result says whether this
-- call took a seat or a waitlist place.
create or replace function public.register_for_event(p_event uuid) returns jsonb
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
  -- A cancelled row is reused with a fresh created_at (back of the waitlist) and a clean answer. clock_timestamp(), not
  -- now(): the waitlist order is the order in which registrations got the event lock, not when their transactions began.
  insert into registrations (event_id, member_id, status, created_at) values (p_event, me, st, clock_timestamp())
  on conflict (event_id, member_id) do update set status = excluded.status, created_at = excluded.created_at, checked_in_at = null,
    rsvp = null, rsvp_at = null, rsvp_via = null, feedback = null, absence_reason = null
    where registrations.status = 'cancelled';
  get diagnostics n = row_count;
  if n > 0 and mine.id is not null then
    delete from notify_once where key in ('ev:confirm:' || mine.id, 'ev:tomorrow:' || mine.id, 'ev:seat_offer:' || mine.id);
  end if;
  return jsonb_build_object('result', st::text, 'created', n > 0, 'promoted', to_jsonb(promoted));
end $$;
