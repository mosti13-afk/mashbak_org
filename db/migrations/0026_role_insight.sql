-- "From my experience" (Mostafa, 15 Nov 2026: members' own knowledge as one of five ideas for Mashbakni; PLAN D77):
-- one short answer a member may write about their role, "what I wish I had known". It is part of the profile other
-- members read, and Mashbakni may quote it with the member's name when someone asks about that role.
alter table public.profiles add column if not exists role_insight text check (role_insight is null or char_length(role_insight) <= 300);

-- The two views other members and Mashbakni read gain the column at the end (create or replace may only append).
create or replace view public.member_profiles with (security_barrier = true) as
  select id, full_name_ar, full_name_en,
         coalesce(avatar_url, case gender when 'female' then '/avatars/female.svg' when 'male' then '/avatars/male.svg' end) as avatar_url,
         headline, company, company_id, sector, city, years_experience,
         linkedin_url, bio, career_goals, interests, help_offers, open_to_mentoring, open_to_referrals, open_to_chats, created_at,
         open_to, role_insight
    from public.profiles
   where status = 'active' and public.is_active_member();

create or replace view public.assistant_members with (security_barrier = true) as
  select id, full_name_ar, full_name_en, headline, company, company_id, sector, city, years_experience,
         open_to_mentoring, open_to_referrals, open_to_chats, last_seen_at, role_insight
    from public.profiles
   where status = 'active' and not ai_opt_out and public.is_active_member();
