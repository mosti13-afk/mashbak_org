-- PLAN D91 (17 Nov 2026, Mostafa: "I go to a job and I don't see any information about it except the role name,
-- company, and the link"): many careers sites list jobs without their text (Workday, Comeet). The job page reads the
-- job's own page once and keeps the text; this records when that was tried, so a page without text is not read again
-- on every visit (again after 7 days). Written by the server only.
alter table public.jobs add column if not exists description_checked_at timestamptz;
