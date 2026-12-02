-- PLAN D108 (2 Dec 2026, Mostafa: "users can have in their own profile option to request mentorship, to be a mentee ...
-- so we can know who's looking for it"). When the member switched on "I'm looking for a mentor". Private like the goals:
-- not in member_profiles or assistant_members, read by the member and by admins only. Idempotent.
alter table public.profiles add column if not exists mentee_requested_at timestamptz;
