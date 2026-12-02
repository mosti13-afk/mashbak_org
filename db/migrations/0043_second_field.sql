-- PLAN D107 (2 Dec 2026, Mostafa: "add the option to have up to 2 options of a field"). A member may name a second field
-- of work next to the first. It is optional, holds a value from the same WORK_SECTOR list, and never repeats the first.
-- The member then appears in both fields: the Members filter, the search box, Mashbakni and the suggestions read it.
alter table public.profiles add column if not exists sector_2 text;
update public.profiles set sector_2 = null where sector_2 is not null and (btrim(sector_2) = '' or sector_2 = sector);
alter table public.profiles drop constraint if exists profiles_sector_2_check;
alter table public.profiles add constraint profiles_sector_2_check
  check (sector_2 is null or (char_length(sector_2) <= 80 and sector_2 is distinct from sector));

-- The two views other members and Mashbakni read gain the column at the end (create or replace may only append).
create or replace view public.member_profiles with (security_barrier = true) as
  select id, full_name_ar, full_name_en,
         coalesce(avatar_url, case gender when 'female' then '/avatars/female.svg' when 'male' then '/avatars/male.svg' end) as avatar_url,
         headline, company, company_id, sector, city, years_experience,
         linkedin_url, bio, career_goals, interests, help_offers, open_to_mentoring, open_to_referrals, open_to_chats, created_at,
         open_to, role_insight, expertise, sector_2
    from public.profiles
   where status = 'active' and public.is_active_member();

create or replace view public.assistant_members with (security_barrier = true) as
  select id, full_name_ar, full_name_en, headline, company, company_id, sector, city, years_experience,
         open_to_mentoring, open_to_referrals, open_to_chats, last_seen_at, role_insight, expertise, sector_2
    from public.profiles
   where status = 'active' and not ai_opt_out and public.is_active_member();

-- The full-text index carries both fields.
drop index if exists public.profiles_search_idx;
create index profiles_search_idx on public.profiles using gin (
  to_tsvector('simple', coalesce(full_name_ar,'') || ' ' || coalesce(full_name_en,'') || ' ' ||
    coalesce(headline,'') || ' ' || coalesce(company,'') || ' ' || coalesce(sector,'') || ' ' || coalesce(sector_2,''))
);
