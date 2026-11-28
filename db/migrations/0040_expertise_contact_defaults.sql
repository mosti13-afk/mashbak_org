-- PLAN D93 (22 Nov 2026, Mostafa).
-- 1. "Areas of expertise" (مجالات خبرتي): a few short tags in the member's own words, what they are especially good
--    at ("an accountant who specialises in renewable energy"). Part of the profile other members read, and Mashbakni
--    reads it to find the right person.
alter table public.profiles add column if not exists expertise text[] not null default '{}';

-- 2. Contact is the default for everyone ("people contacting me ... should be a default option for everyone in this
--    community. This shouldn't be a second question"): the questions left the profile, and every member is set to yes
--    for referral requests and for the phone after an accepted تشبيك, also those who had switched one off. Mostafa
--    chose "Remove them, yes for everyone", and confirmed it for the phone on 22 Nov after the review asked: "Phone
--    sharing is open for everyone, even current members" (the members so far are test members from the close circle).
--    The phone is still shown only to a member whose تشبيك was accepted (connection_phone). Idempotent.
alter table public.profiles alter column open_to_referrals set default true;
alter table public.profiles alter column show_phone_to_connections set default true;
update public.profiles set open_to_referrals = true where open_to_referrals is distinct from true;
update public.profiles set show_phone_to_connections = true where show_phone_to_connections is distinct from true;

-- 3. The two views other members and Mashbakni read gain the column at the end (create or replace may only append).
create or replace view public.member_profiles with (security_barrier = true) as
  select id, full_name_ar, full_name_en,
         coalesce(avatar_url, case gender when 'female' then '/avatars/female.svg' when 'male' then '/avatars/male.svg' end) as avatar_url,
         headline, company, company_id, sector, city, years_experience,
         linkedin_url, bio, career_goals, interests, help_offers, open_to_mentoring, open_to_referrals, open_to_chats, created_at,
         open_to, role_insight, expertise
    from public.profiles
   where status = 'active' and public.is_active_member();

create or replace view public.assistant_members with (security_barrier = true) as
  select id, full_name_ar, full_name_en, headline, company, company_id, sector, city, years_experience,
         open_to_mentoring, open_to_referrals, open_to_chats, last_seen_at, role_insight, expertise
    from public.profiles
   where status = 'active' and not ai_opt_out and public.is_active_member();
