-- «تحدّثتما؟» (the Studio's idea, Mostafa's yes 7 Dec 2026, PLAN D121). Seven days after a تشبيك request was accepted,
-- Home asks the member who sent it, once, whether the two have talked: «نعم» or «ليس بعد». «ليس بعد» shows the
-- WhatsApp button again for a week. The answer is the asker's own: nothing is sent and the other member never sees it,
-- so it lives in its own table that only the asker (and admins, for the weekly count) can read, not on connections,
-- which both members read. Written only through answer_talked(). Idempotent.
create table if not exists public.connection_talked (
  connection_id uuid primary key references public.connections (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  answer text not null check (answer in ('yes', 'not_yet')),
  answered_at timestamptz not null default now()
);
create index if not exists connection_talked_member_idx on public.connection_talked (member_id);

alter table public.connection_talked enable row level security;
revoke insert, update, delete, truncate on public.connection_talked from mashbak_app;
drop policy if exists "connection talked read" on public.connection_talked;
create policy "connection talked read" on public.connection_talked for select
  using (member_id = auth.uid() or public.is_admin());

-- The asker of an accepted request answers; «نعم» is final, «ليس بعد» may become «نعم» later (and is not reset by a
-- second «ليس بعد», so the week of the WhatsApp reminder does not start again).
create or replace function public.answer_talked(p_id uuid, p_yes boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or p_yes is null then return false; end if;
  if not exists (select 1 from connections where id = p_id and requester_id = me and status = 'accepted'
                   -- not before Home asks: the same Jerusalem calendar day 7 as pickTalked (talked.ts), so a tap on
                   -- the card is never refused around midnight or a clock change
                   and (now() at time zone 'Asia/Jerusalem')::date
                       - (responded_at at time zone 'Asia/Jerusalem')::date >= 7) then
    return false;
  end if;
  insert into connection_talked (connection_id, member_id, answer)
  values (p_id, me, case when p_yes then 'yes' else 'not_yet' end)
  on conflict (connection_id) do update set answer = 'yes', answered_at = now()
   where p_yes and connection_talked.answer = 'not_yet';
  return true;
end $$;

revoke execute on function public.answer_talked(uuid, boolean) from public;
grant execute on function public.answer_talked(uuid, boolean) to mashbak_app;
