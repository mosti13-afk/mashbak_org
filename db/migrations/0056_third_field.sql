-- PLAN D125 (21 Dec 2026, Mostafa: "People in the registration or inside the profile could have the option to put up to
-- 3 fields"). A member may name up to three fields of work: the profile gains a third (sector_3, next to sector and the
-- sector_2 of 0043), and the application asks for up to three, copied to the profile at first sign-in. The extra fields
-- are optional and never repeat an earlier one. The member then appears in each of their fields: the Members filter,
-- the search box, a message to one field, Mashbakni and the suggestions read all three. Idempotent.
alter table public.profiles add column if not exists sector_3 text;
update public.profiles set sector_3 = null
 where sector_3 is not null and (btrim(sector_3) = '' or sector_3 = sector or sector_3 = sector_2);
alter table public.profiles drop constraint if exists profiles_sector_3_check;
alter table public.profiles add constraint profiles_sector_3_check
  check (sector_3 is null or (char_length(sector_3) <= 80 and sector_3 is distinct from sector and sector_3 is distinct from sector_2));

alter table public.applications add column if not exists sector_2 text;
alter table public.applications add column if not exists sector_3 text;
alter table public.applications drop constraint if exists applications_sector_2_check;
alter table public.applications add constraint applications_sector_2_check
  check (sector_2 is null or char_length(sector_2) <= 80);
alter table public.applications drop constraint if exists applications_sector_3_check;
alter table public.applications add constraint applications_sector_3_check
  check (sector_3 is null or char_length(sector_3) <= 80);

-- The two views other members and Mashbakni read gain the column at the end (create or replace may only append)
create or replace view public.member_profiles with (security_barrier = true) as
  select id, full_name_ar, full_name_en,
         coalesce(avatar_url, case gender when 'female' then '/avatars/female.svg' when 'male' then '/avatars/male.svg' end) as avatar_url,
         headline, company, company_id, sector, city, years_experience,
         linkedin_url, bio, career_goals, interests, help_offers, open_to_mentoring, open_to_referrals, open_to_chats, created_at,
         open_to, role_insight, expertise, sector_2, sector_3
    from public.profiles
   where status = 'active' and public.is_active_member();

create or replace view public.assistant_members with (security_barrier = true) as
  select id, full_name_ar, full_name_en, headline, company, company_id, sector, city, years_experience,
         open_to_mentoring, open_to_referrals, open_to_chats, last_seen_at, role_insight, expertise, sector_2, sector_3
    from public.profiles
   where status = 'active' and not ai_opt_out and public.is_active_member();

-- The member's profile on first sign-in: as in 0051, plus the application's second and third fields
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.applications;
begin
  select * into a from public.applications
   where lower(email) = lower(new.email) and status = 'approved'
   order by reviewed_at desc nulls last limit 1;
  insert into public.profiles (id, email, full_name_ar, full_name_en, phone, headline, company, sector, sector_2, sector_3, city,
                               years_experience, linkedin_url, gender, date_of_birth, academic_title, is_manager,
                               mentoring_participated, locale, notify_whatsapp, notify_sms, status, notify_prefs, news_consent_at)
  values (new.id, new.email,
          coalesce(a.full_name, ''),
          coalesce(a.full_name, ''),
          a.phone, a.headline, a.company, a.sector,
          -- the same field twice is one field (the checks above): a repeat is dropped, never refused
          case when a.sector_2 is distinct from a.sector then a.sector_2 end,
          case when a.sector_3 is distinct from a.sector and a.sector_3 is distinct from a.sector_2 then a.sector_3 end,
          a.city, a.years_experience, a.linkedin_url, a.gender, a.date_of_birth,
          a.academic_title, a.is_manager, a.mentoring_participated, coalesce(a.locale, 'ar'),
          coalesce(a.whatsapp_opt_in, true), coalesce(a.sms_opt_in, false),
          case when a.id is not null then 'active'::public.member_status else 'pending'::public.member_status end,
          case when a.news_consent is false
               then '{"digest":{"email":false,"whatsapp":false,"sms":false},"news":{"email":false,"whatsapp":false,"sms":false}}'::jsonb
               else '{}'::jsonb end,
          case when a.id is not null and a.news_consent is not false then a.created_at end);
  return new;
end $$;
