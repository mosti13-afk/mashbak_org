-- Email opens and clicks (Mostafa, 14 Nov 2026, PLAN D59). An email to a member (never a sign-in code or another
-- account message) carries a random track id: a 1 px image at /api/e/o/<track> records the first open, and the button
-- goes through /api/e/c/<track>, which records the first click and redirects to the page. Only the two timestamps are
-- stored, on the message_log row that already exists; no IP address, no user agent. The Admin overview shows totals.
alter table public.message_log
  add column track uuid,
  add column opened_at timestamptz,
  add column clicked_at timestamptz;
create unique index message_log_track_idx on public.message_log (track) where track is not null;
create index message_log_tracked_sent_idx on public.message_log (sent_at) where track is not null and status = 'sent';
