-- Table numbers at an event (PLAN D127, Mostafa 23 Dec 2026: "I want people on the day of the event to have a table
-- number... I can choose how many on each table"). An admin lays out the tables, spreads the registered members over
-- them (src/lib/tables.ts) and decides when members see their number. Nothing is seated by itself on registration.
-- Seats are admins' data: a member learns their own number only (my_event_table), a door helper the numbers of this
-- event's tickets, both only once the admin shows them. Idempotent.

alter table public.events add column if not exists tables_shown_at timestamptz;

create table if not exists public.event_tables (
  event_id uuid not null references public.events (id) on delete cascade,
  no int not null check (no between 1 and 200),
  seats int not null check (seats between 1 and 100),
  primary key (event_id, no)
);
-- One seat per registration. locked: the admin placed this person, and a new spread leaves them there.
create table if not exists public.event_seats (
  registration_id uuid primary key references public.registrations (id) on delete cascade,
  event_id uuid not null,
  table_no int not null,
  locked boolean not null default false,
  foreign key (event_id, table_no) references public.event_tables (event_id, no) on delete cascade
);
create index if not exists event_seats_table_idx on public.event_seats (event_id, table_no);

alter table public.event_tables enable row level security;
alter table public.event_seats enable row level security;
drop policy if exists "event tables admin" on public.event_tables;
create policy "event tables admin" on public.event_tables for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "event seats admin" on public.event_seats;
create policy "event seats admin" on public.event_seats for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.event_tables, public.event_seats to mashbak_app;

-- A registration that no longer holds a place frees its seat, whichever path cancelled it; nobody else moves.
create or replace function public.free_event_seat() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from event_seats where registration_id = new.id;
  return null;
end $$;
revoke execute on function public.free_event_seat() from public;
drop trigger if exists registrations_free_seat on public.registrations;
create trigger registrations_free_seat after update of status on public.registrations
  for each row when (new.status in ('cancelled', 'waitlist')) execute function public.free_event_seat();

-- The viewer's own table number, once shown.
create or replace function public.my_event_table(p_event uuid) returns int
language sql stable security definer set search_path = public as $$
  select s.table_no from event_seats s join registrations r on r.id = s.registration_id join events e on e.id = r.event_id
   where r.event_id = p_event and r.member_id = auth.uid() and r.status in ('registered', 'attended') and e.tables_shown_at is not null;
$$;
revoke all on function public.my_event_table(uuid) from public;
grant execute on function public.my_event_table(uuid) to mashbak_app;

-- At the door: whether this event's tables are in use, for the caller (an admin before they are shown too).
create or replace function public.door_tables_on(p_event uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.at_door(p_event) and exists (select 1 from event_tables where event_id = p_event)
     and (public.is_admin() or exists (select 1 from events where id = p_event and tables_shown_at is not null));
$$;
revoke all on function public.door_tables_on(uuid) from public;
grant execute on function public.door_tables_on(uuid) to mashbak_app;

-- The table numbers behind the door list and the door preview: registration ids and numbers, nothing else.
create or replace function public.door_tables(p_event uuid) returns table (registration_id uuid, table_no int)
language sql stable security definer set search_path = public as $$
  select s.registration_id, s.table_no from event_seats s where s.event_id = p_event and public.door_tables_on(p_event);
$$;
revoke all on function public.door_tables(uuid) from public;
grant execute on function public.door_tables(uuid) to mashbak_app;

-- One ticket's number at the door. "on" is false while this event has no tables the caller may see.
create or replace function public.door_table(p_event uuid, p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('on', public.door_tables_on(p_event), 'no', (
    select t.table_no from registrations r join door_tables(p_event) t on t.registration_id = r.id
     where r.event_id = p_event and r.checkin_code = lower(btrim(coalesce(p_code, '')))));
$$;
revoke all on function public.door_table(uuid, text) from public;
grant execute on function public.door_table(uuid, text) to mashbak_app;

-- Someone at the door without a table takes a free place: by ticket code or by the row of the door list. The table with
-- the most free places first; among equals, the one with fewest people of the same gender, company and field. Returns
-- the number (their own when they already have one), 0 when no place is free, null when there is nothing to seat.
create or replace function public.seat_at_door(p_event uuid, p_reg uuid, p_code text) returns int
language plpgsql security definer set search_path = public as $$
declare r registrations; me profiles; t int;
begin
  if not public.door_tables_on(p_event) then raise exception 'door only' using errcode = '42501'; end if;
  perform 1 from events where id = p_event for update; -- one seat at a time, so no table goes over its places
  select * into r from registrations where event_id = p_event and status in ('registered', 'attended')
     and (id = p_reg or (p_reg is null and checkin_code = lower(btrim(coalesce(p_code, '')))));
  if not found then return null; end if;
  select table_no into t from event_seats where registration_id = r.id;
  if found then return t; end if;
  select * into me from profiles where id = r.member_id;
  select x.no into t from event_tables x
    left join event_seats s on s.event_id = x.event_id and s.table_no = x.no
    left join registrations sr on sr.id = s.registration_id
    left join profiles p on p.id = sr.member_id
   where x.event_id = p_event
   group by x.no, x.seats
  having count(s.registration_id) < x.seats
   order by x.seats - count(s.registration_id) desc,
            count(*) filter (where p.gender = me.gender) * 2
              + count(*) filter (where lower(btrim(p.company)) = lower(btrim(me.company)) and btrim(me.company) <> '') * 4
              + count(*) filter (where array[p.sector, p.sector_2, p.sector_3]
                                    && array[nullif(me.sector, ''), nullif(me.sector_2, ''), nullif(me.sector_3, '')]), x.no
   limit 1;
  if t is null then return 0; end if;
  insert into event_seats (registration_id, event_id, table_no) values (r.id, p_event, t);
  insert into audit_log (actor, action, detail) values (auth.uid(), 'event.tables', jsonb_build_object('event', p_event, 'registration', r.id, 'table', t, 'door', true));
  return t;
end $$;
revoke all on function public.seat_at_door(uuid, uuid, text) from public;
grant execute on function public.seat_at_door(uuid, uuid, text) to mashbak_app;

-- checkin (0012) takes the event row first, as every spread does: whoever is checked in while an admin assigns tables
-- again is either seen as checked in, and stays, or waits and is checked in at their new table. Same body otherwise.
create or replace function public.checkin(p_event uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r registrations; n text;
begin
  if not public.at_door(p_event) then raise exception 'door only' using errcode = '42501'; end if;
  perform 1 from events where id = p_event for update;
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
