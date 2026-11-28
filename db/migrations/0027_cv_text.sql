-- The text of a member's CV (Mostafa, 15 Nov 2026, PLAN D81: "if someone has a CV, take information from there to
-- help find positions for him"). Read once from the uploaded PDF, kept apart from profiles so that no member view,
-- export or listing can carry it: only the member (and admins) may read the row, and only the server writes it.
-- Job recommendations and Mashbakni read it for the member themselves. An empty body means "read, no text found",
-- so a scanned CV is not read again on every visit. Deleted with the profile.
create table if not exists public.profile_cv_text (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 20000),
  cv_file text,
  extracted_at timestamptz not null default now()
);
alter table public.profile_cv_text enable row level security;
drop policy if exists "cv text read self" on public.profile_cv_text;
create policy "cv text read self" on public.profile_cv_text for select using (member_id = auth.uid() or public.is_admin());
revoke insert, update, delete, truncate on public.profile_cv_text from mashbak_app;
