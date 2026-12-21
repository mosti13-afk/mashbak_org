-- Snake on the old phone with a members' scoreboard (conference campaign, Mustafa 21 Dec 2026: "in order to play it
-- and your name should be in the scoreboard, you have to be a Mashbak member, and the winner gets something in the
-- event"). Anyone can play on the public page; only an active member's run is recorded. The server starts a run with a
-- seed, then replays the turns the browser sends and stores the score it finds itself (lib/snake.ts).
-- The table has no policies: the app reads and writes it only through the functions below. Idempotent.

create table if not exists public.snake_runs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles (id) on delete cascade,
  seed bigint not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score int,
  ticks int,
  turns jsonb -- the recorded turns, so an admin can replay a top run before the winner is named
);
create index if not exists snake_runs_member on public.snake_runs (member_id, started_at desc);
create index if not exists snake_runs_score on public.snake_runs (score desc, finished_at) where finished_at is not null;
alter table public.snake_runs enable row level security;

-- An active member starts a run. Runs left unfinished for a day are cleared on the way.
create or replace function public.snake_start(s bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid() and status = 'active') then
    return null;
  end if;
  delete from snake_runs where member_id = auth.uid() and finished_at is null and started_at < now() - interval '1 day';
  insert into snake_runs (member_id, seed) values (auth.uid(), s) returning id into r;
  return r;
end $$;

-- The caller's own unfinished run.
create or replace function public.snake_open_run(r uuid) returns table (seed bigint, started_at timestamptz)
language sql stable security definer set search_path = public as $$
  select seed, started_at from snake_runs where id = r and member_id = auth.uid() and finished_at is null;
$$;

-- Records the score the server found by replaying the run, with its turns. True when the run was still open.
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
-- public page shows the first name and the first letter of the last name, and admins also get the full names, to
-- reach the winner. is_me marks the caller's own line.
create or replace function public.snake_board(n int) returns table (
  place bigint, score int, reached_at timestamptz, short_ar text, short_en text, full_ar text, full_en text, is_me boolean
)
language sql stable security definer set search_path = public as $$
  with best as (
    select distinct on (r.member_id) r.member_id, r.score, r.finished_at
      from snake_runs r join profiles p on p.id = r.member_id and p.status = 'active'
     where r.finished_at is not null and r.score > 0
     order by r.member_id, r.score desc, r.finished_at
  ), ranked as (
    select b.*, row_number() over (order by b.score desc, b.finished_at, b.member_id) as place from best b
  )
  select k.place, k.score, k.finished_at,
         public.snake_short_name(p.full_name_ar), public.snake_short_name(p.full_name_en),
         case when public.is_admin() then p.full_name_ar end, case when public.is_admin() then p.full_name_en end,
         coalesce(k.member_id = auth.uid(), false)
    from ranked k join profiles p on p.id = k.member_id
   where k.place <= least(greatest(n, 1), 100) or k.member_id = auth.uid()
   order by k.place;
$$;

revoke all on function public.snake_start(bigint) from public;
revoke all on function public.snake_open_run(uuid) from public;
revoke all on function public.snake_finish(uuid, int, int, jsonb) from public;
revoke all on function public.snake_board(int) from public;
grant execute on function public.snake_start(bigint) to mashbak_app;
grant execute on function public.snake_open_run(uuid) to mashbak_app;
grant execute on function public.snake_finish(uuid, int, int, jsonb) to mashbak_app;
grant execute on function public.snake_board(int) to mashbak_app;
grant execute on function public.snake_short_name(text) to mashbak_app;
