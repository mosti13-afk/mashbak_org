-- PLAN D90 (17 Nov 2026, Mostafa: "ask once in the app"): community news goes by email, and on WhatsApp only when the
-- member chooses it (D87 default). Home asks each member once; this records when they answered, yes or no, so the
-- question never comes back. Written by the server only (withService), read with the member's own profile.
alter table public.profiles add column if not exists news_wa_asked_at timestamptz;
