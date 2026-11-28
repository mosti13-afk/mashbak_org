-- Default avatars by gender in member lists (product decision by Mostafa, 11 Nov 2026).
--
-- A member without a photo is shown with the Mashbak default avatar for a woman or a man instead of initials. Other
-- members read profiles only through member_profiles, which does not expose gender. This migration keeps gender itself
-- out of the view and changes only the avatar_url column: when the member has no photo it carries the default avatar
-- file for their gender (public/avatars/female.svg or male.svg), and stays null when the gender is unknown (the UI
-- then draws the neutral figure). Note for review: the default avatar does reveal the gender of a member without a
-- photo to other active members; the product owner asked for exactly that.
-- Same column list, names, order and types as 0003_m3.sql, so create or replace is enough and every reader keeps working.

create or replace view public.member_profiles with (security_barrier = true) as
  select id, full_name_ar, full_name_en,
         coalesce(avatar_url, case gender when 'female' then '/avatars/female.svg' when 'male' then '/avatars/male.svg' end) as avatar_url,
         headline, company, company_id, sector, city, years_experience,
         linkedin_url, bio, career_goals, interests, help_offers, open_to_mentoring, open_to_referrals, open_to_chats, created_at
    from public.profiles
   where status = 'active' and public.is_active_member();
