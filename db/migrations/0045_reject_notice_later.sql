-- PLAN D110 (Mostafa, 2 Dec 2026: "Rejection sent a day after"): the rejection notice no longer goes out the moment an
-- admin rejects an application. The decision sets the time the notice is due (one day later; null with "don't notify"),
-- and the reminders job sends it then. Moving the application back to pending or approving it before that clears the
-- time, so the notice is cancelled.
alter table applications add column if not exists reject_notify_at timestamptz;
create index if not exists applications_reject_due_idx on applications (reject_notify_at) where reject_notify_at is not null;
