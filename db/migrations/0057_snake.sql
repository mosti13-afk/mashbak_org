-- Snake on the old phone with a scoreboard (conference campaign, Mustafa 21 Dec 2026). The game opens for members
-- registered for an event that has it ("if you register to the event, you can play it from there"); the top score wins
-- a prize at the event.
--
-- Cheating (Mustafa: "make it in a way that you cannot cheat by using AI"): the server keeps each run's seed secret and
-- hands out where the next people appear a few at a time, after it has replayed the run up to each one collected
-- (server/actions/snake.ts, lib/snake.ts). Each such bite commits the turns so far: the run cannot be rewritten later,
-- and it cannot be played faster than the game's speed. The turns and the bite times are kept, so an admin can replay
-- the top runs before the winner is named.
-- The table has no policies: the app reads and writes it only through the functions below. Idempotent.

-- An event can carry the game: members registered for it may play.
alter table public.events add column if not exists snake_game boolean not null default false;

create table if not exists public.snake_runs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  seed bigint not null, -- secret: never sent to the browser
  started_at timestamptz not null default now(),
  revealed int not null default 0, -- spawn cells handed out so far
  turns jsonb not null default '[]'::jsonb, -- turns committed so far (at each bite, then at the end)
  bites jsonb not null default '[]'::jsonb, -- [tick, milliseconds since the start] for each person collected
  finished_at timestamptz,
  score int,
  ticks int
);
create index if not exists snake_runs_member on public.snake_runs (member_id, started_at desc);
create index if not exists snake_runs_score on public.snake_runs (score desc, finished_at) where finished_at is not null;
alter table public.snake_runs enable row level security;

-- The event whose game the caller may play: a published event with the game, not over for more than a day, where the
-- caller (an active member) holds a registration (registered or attended; a waitlist place does not open it).
create or replace function public.snake_my_event() returns uuid
language sql stable security definer set search_path = public as $$
  select e.id from events e join registrations r on r.event_id = e.id and r.member_id = auth.uid()
   where e.snake_game and e.status = 'published' and e.ends_at > now() - interval '1 day'
     and r.status in ('registered', 'attended')
     and exists (select 1 from profiles p where p.id = auth.uid() and p.status = 'active')
   order by e.starts_at limit 1;
$$;

-- The event that has the game, for the page's way in: the next published one.
create or replace function public.snake_event() returns uuid
language sql stable security definer set search_path = public as $$
  select id from events where snake_game and status = 'published' and ends_at > now() - interval '1 day'
   order by starts_at limit 1;
$$;

-- Starts a ranked run for the caller: 'ok' with its id, or why not ('not_registered', 'limit' after `cap` ranked
-- runs on this Jerusalem day). Runs left unfinished for a day are cleared on the way.
create or replace function public.snake_start(s bigint, cap int) returns table (id uuid, reason text)
language plpgsql security definer set search_path = public as $$
declare ev uuid; n int; r uuid;
begin
  ev := public.snake_my_event();
  if ev is null then return query select null::uuid, 'not_registered'::text; return; end if;
  select count(*) into n from snake_runs
   where member_id = auth.uid() and (started_at at time zone 'Asia/Jerusalem')::date = (now() at time zone 'Asia/Jerusalem')::date;
  if n >= cap then return query select null::uuid, 'limit'::text; return; end if;
  delete from snake_runs where member_id = auth.uid() and finished_at is null and started_at < now() - interval '1 day';
  insert into snake_runs (member_id, event_id, seed) values (auth.uid(), ev, s) returning snake_runs.id into r;
  return query select r, 'ok'::text;
end $$;

-- Ranked runs the caller has left today.
create or replace function public.snake_left_today(cap int) returns int
language sql stable security definer set search_path = public as $$
  select greatest(0, cap - count(*)::int) from snake_runs
   where member_id = auth.uid() and (started_at at time zone 'Asia/Jerusalem')::date = (now() at time zone 'Asia/Jerusalem')::date;
$$;

-- The caller's own open run, for the server to check a bite or the end.
create or replace function public.snake_open_run(r uuid) returns table (seed bigint, started_at timestamptz, revealed int, turns jsonb, bites jsonb)
language sql stable security definer set search_path = public as $$
  select seed, started_at, revealed, turns, bites from snake_runs where id = r and member_id = auth.uid() and finished_at is null;
$$;

-- A checked bite: the turns so far, the spawn cells handed out and the bite's time. Only while the run is open.
create or replace function public.snake_bite(r uuid, tr jsonb, rev int, bite jsonb) returns boolean
language sql security definer set search_path = public as $$
  with u as (
    update snake_runs set turns = tr, revealed = greatest(revealed, rev), bites = bites || jsonb_build_array(bite)
     where id = r and member_id = auth.uid() and finished_at is null returning 1
  ) select exists (select 1 from u);
$$;

-- The end of a run, with the score the server found by replaying it.
create or replace function public.snake_finish(r uuid, sc int, t int, tr jsonb) returns boolean
language sql security definer set search_path = public as $$
  with u as (
    update snake_runs set finished_at = now(), score = sc, ticks = t, turns = tr
     where id = r and member_id = auth.uid() and finished_at is null returning 1
  ) select exists (select 1 from u);
$$;

-- "مصطفى بكري" becomes "مصطفى ب.": the first word and the first letter of the last one.
create or replace function public.snake_short_name(full_name text) returns text
language sql immutable set search_path = public as $$
  select case
    when w is null or array_length(w, 1) is null then ''
    when array_length(w, 1) = 1 then w[1]
    else w[1] || ' ' || left(w[array_length(w, 1)], 1) || '.'
  end
  from (select regexp_split_to_array(btrim(coalesce(full_name, '')), '\s+') as w) x;
$$;

-- The best run of each active member, highest first; a tie goes to whoever reached it first. Anyone can read it: the
-- public page shows the first name and the first letter of the last name, and admins also get the full names and the
-- run's id, to reach the winner and replay the run. is_me marks the caller's own line.
create or replace function public.snake_board(n int) returns table (
  place bigint, score int, reached_at timestamptz, short_ar text, short_en text, full_ar text, full_en text, is_me boolean, run_id uuid
)
language sql stable security definer set search_path = public as $$
  with best as (
    select distinct on (r.member_id) r.member_id, r.score, r.finished_at, r.id
      from snake_runs r join profiles p on p.id = r.member_id and p.status = 'active'
     where r.finished_at is not null and r.score > 0
       -- only while the member still holds a place at the run's event: a cancelled registration leaves the board
       and exists (select 1 from registrations g where g.event_id = r.event_id and g.member_id = r.member_id
                    and g.status in ('registered', 'attended'))
     order by r.member_id, r.score desc, r.finished_at
  ), ranked as (
    select b.*, row_number() over (order by b.score desc, b.finished_at, b.member_id) as place from best b
  )
  select k.place, k.score, k.finished_at,
         public.snake_short_name(p.full_name_ar), public.snake_short_name(p.full_name_en),
         case when public.is_admin() then p.full_name_ar end, case when public.is_admin() then p.full_name_en end,
         coalesce(k.member_id = auth.uid(), false),
         case when public.is_admin() then k.id end
    from ranked k join profiles p on p.id = k.member_id
   where k.place <= least(greatest(n, 1), 100) or k.member_id = auth.uid()
   order by k.place;
$$;

-- Admins only: everything needed to replay a run (its seed included) and see its pace.
create or replace function public.snake_run_for_review(r uuid) returns table (
  seed bigint, turns jsonb, bites jsonb, ticks int, score int, started_at timestamptz, finished_at timestamptz, runs_total int
)
language sql stable security definer set search_path = public as $$
  select x.seed, x.turns, x.bites, x.ticks, x.score, x.started_at, x.finished_at,
         (select count(*)::int from snake_runs y where y.member_id = x.member_id)
    from snake_runs x where x.id = r and public.is_admin();
$$;

revoke all on function public.snake_my_event() from public;
revoke all on function public.snake_event() from public;
revoke all on function public.snake_start(bigint, int) from public;
revoke all on function public.snake_left_today(int) from public;
revoke all on function public.snake_open_run(uuid) from public;
revoke all on function public.snake_bite(uuid, jsonb, int, jsonb) from public;
revoke all on function public.snake_finish(uuid, int, int, jsonb) from public;
revoke all on function public.snake_board(int) from public;
revoke all on function public.snake_run_for_review(uuid) from public;
grant execute on function public.snake_my_event() to mashbak_app;
grant execute on function public.snake_event() to mashbak_app;
grant execute on function public.snake_start(bigint, int) to mashbak_app;
grant execute on function public.snake_left_today(int) to mashbak_app;
grant execute on function public.snake_open_run(uuid) to mashbak_app;
grant execute on function public.snake_bite(uuid, jsonb, int, jsonb) to mashbak_app;
grant execute on function public.snake_finish(uuid, int, int, jsonb) to mashbak_app;
grant execute on function public.snake_board(int) to mashbak_app;
grant execute on function public.snake_run_for_review(uuid) to mashbak_app;
grant execute on function public.snake_short_name(text) to mashbak_app;
