-- PLAN D91 (17 Nov 2026, Mostafa: "a tour of the application ... what does this button do"): after the onboarding
-- questions a short tour points at the main places of the member app. This records when the member finished or skipped
-- it, so it opens by itself only once (it can be replayed from the account page). Written by the server only
-- (withService after the session check), read with the member's own profile.
alter table public.profiles add column if not exists tour_done_at timestamptz;
