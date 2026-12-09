-- PLAN D120 (9 Dec 2026, Fadi Hashem's review and Mostafa's answers). (1) The join form's consent to news, summaries and
-- reminders becomes optional: joining no longer depends on it. applications.news_consent keeps the applicant's choice
-- (null: an application from before this change, when the box was required, so it counts as given); profiles.news_consent_at
-- keeps when the member last opted in (the application's time, or a later opt-in in the app). An applicant who leaves
-- it unticked starts with the optional categories (digest, news) off on every channel. Service messages are unchanged.
-- (2) Retention (12 months, automatic): the server deletes rejected applications, finished send-log rows and WhatsApp
-- inbox messages older than 12 months (src/server/notify/bulk.ts cleanupM5). Idempotent.
alter table public.applications add column if not exists news_consent boolean;
alter table public.profiles add column if not exists news_consent_at timestamptz;
-- The every-minute retention delete reads wa_messages by age (review: without this it scans the table)
create index if not exists wa_messages_created_idx on public.wa_messages (created_at);

-- Members who joined while the box was required gave that consent with their application. A profile with no approved
-- application (an admin account, an account opened by phone) keeps null: no consent time is invented for it.
update public.profiles p set news_consent_at = a.created_at
  from (select distinct on (lower(email)) lower(email) as email, created_at from public.applications
         where status = 'approved' order by lower(email), reviewed_at desc nulls last) a
 where lower(p.email) = a.email and p.news_consent_at is null;

-- The member's profile on first sign-in: as in 0001, plus the news choice
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.applications;
begin
  select * into a from public.applications
   where lower(email) = lower(new.email) and status = 'approved'
   order by reviewed_at desc nulls last limit 1;
  insert into public.profiles (id, email, full_name_ar, full_name_en, phone, headline, company, sector, city,
                               years_experience, linkedin_url, gender, date_of_birth, academic_title, is_manager,
                               mentoring_participated, locale, notify_whatsapp, notify_sms, status, notify_prefs, news_consent_at)
  values (new.id, new.email,
          coalesce(a.full_name, ''),
          coalesce(a.full_name, ''),
          a.phone, a.headline, a.company, a.sector, a.city, a.years_experience, a.linkedin_url, a.gender, a.date_of_birth,
          a.academic_title, a.is_manager, a.mentoring_participated, coalesce(a.locale, 'ar'),
          coalesce(a.whatsapp_opt_in, true), coalesce(a.sms_opt_in, false),
          case when a.id is not null then 'active'::public.member_status else 'pending'::public.member_status end,
          case when a.news_consent is false
               then '{"digest":{"email":false,"whatsapp":false,"sms":false},"news":{"email":false,"whatsapp":false,"sms":false}}'::jsonb
               else '{}'::jsonb end,
          case when a.id is not null and a.news_consent is not false then a.created_at end);
  return new;
end $$;

-- The time of a consent is a record: the member's own login cannot write it (protect_profile_columns as in 0050, plus it)
create or replace function public.protect_profile_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Plain function: current_user is the runtime login on direct DML, the owner inside security definer functions.
  if pg_has_role(current_user, 'mashbak_app', 'member') and not public.is_admin() and (
       new.email is distinct from old.email or new.admin_notes is distinct from old.admin_notes
    or new.avatar_url is distinct from old.avatar_url or new.cv_file is distinct from old.cv_file
    or new.deletion_requested_at is distinct from old.deletion_requested_at
    or new.onboarded_at is distinct from old.onboarded_at or new.created_at is distinct from old.created_at
    or (new.open_to_mentoring and not old.open_to_mentoring)
    or new.cv_share is distinct from old.cv_share or new.cv_share_at is distinct from old.cv_share_at
    or new.news_consent_at is distinct from old.news_consent_at) then
    raise exception 'protected profile column' using errcode = '42501';
  end if;
  return new;
end $$;
