-- PLAN D113 (Mostafa, 2 Dec 2026: "D4, do it"): what members ask Mashbakni about, as a count per week and topic. Only
-- the topic (one of nine words, chosen by rules in lib/ai-topic.ts) is counted: no question text and no member on the
-- row. Per week, not per day, so a count does not line up with the one member who used Mashbakni on a quiet day
-- (ai_calls keeps who called on which day, for the limits). Conversations are still not stored (Q22 B).
create table if not exists public.ai_topics_weekly (
  week date not null,                             -- the Monday of the Asia/Jerusalem week
  topic text not null check (topic in ('jobs', 'cv', 'interview', 'salary', 'career', 'people', 'events', 'platform', 'other')),
  n int not null default 0 check (n >= 0),
  primary key (week, topic)
);
-- Written by the service role only; admins read it for the overview
alter table public.ai_topics_weekly enable row level security;
revoke insert, update, delete, truncate on public.ai_topics_weekly from mashbak_app;
create policy "ai topics admin read" on public.ai_topics_weekly for select using (public.is_admin());
