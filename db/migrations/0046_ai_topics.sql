-- PLAN D113 (Mostafa, 2 Dec 2026: "D4, do it"): what members ask Mashbakni about, as a count per day and topic. Only
-- the topic (one of nine words, chosen by rules in lib/ai-topic.ts) is counted: no question text, and no member on the
-- row, so the count cannot be traced to a person. Conversations are still not stored (Q22 B).
create table if not exists public.ai_topics_daily (
  day date not null,                              -- Asia/Jerusalem
  topic text not null check (topic in ('jobs', 'cv', 'interview', 'salary', 'career', 'people', 'events', 'platform', 'other')),
  n int not null default 0 check (n >= 0),
  primary key (day, topic)
);
-- Written by the service role only; admins read it for the overview
alter table public.ai_topics_daily enable row level security;
revoke insert, update, delete, truncate on public.ai_topics_daily from mashbak_app;
create policy "ai topics admin read" on public.ai_topics_daily for select using (public.is_admin());
