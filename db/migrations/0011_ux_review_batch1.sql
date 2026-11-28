-- 0011: first batch after the new-member experience review of 13 Nov 2026 (Mostafa).

-- 1. Defense-sector roles and warehouse or shift work are not listed, whatever the company (src/lib/blocked-jobs.ts keeps
--    them out of the next imports). The jobs are closed, not deleted: a member's referral request on one stays readable.
update public.jobs set is_open = false
 where is_open and source = 'careers'
   and (title ~* '\m(defen[cs]e|military|weapons?|munitions?)\M|ביטחוני|צבאי'
     or title ~* '\m(warehouse|pickers?|packers?|couriers?|shift supervisor|forklift)\M|מלקט|משמרת|מחסנא|שליחים');

-- 2. "Management role" only when the role itself is one: not "Principal", not a word in brackets
--    (src/server/careers/index.ts looksManagerial). Imported jobs only; a member's own post keeps what the member chose.
update public.jobs set is_managerial = false
 where source = 'careers' and is_managerial
   and regexp_replace(title, '\([^)]*\)', ' ', 'g') !~* '\m(manager|head of|director|lead|vp|vice president|chief|team lead|group lead)\M|מנהל|ראש צוות|ראש קבוצה|مدير|قائد';

-- 3. "What topic would you like for the next event?" (item 12): asked on the home page when no event is scheduled.
--    One row per member and topic; the topic is the option's index (0, 1, 2), so the three languages count together.
create table public.event_topic_votes (
  member_id uuid not null references public.profiles (id) on delete cascade,
  topic smallint not null check (topic between 0 and 9),
  created_at timestamptz not null default now(),
  primary key (member_id, topic)
);
alter table public.event_topic_votes enable row level security;
create policy "topic votes own" on public.event_topic_votes for all
  using (member_id = auth.uid()) with check (member_id = auth.uid() and public.is_active_member());
create policy "topic votes admin read" on public.event_topic_votes for select using (public.is_admin());

-- 4. "Since your last visit" on the home page (item 10): last_seen_at moves forward at most every 30 minutes, and the
--    visit before it is kept in prev_seen_at, so a reload in the same visit still shows what was new.
alter table public.profiles add column if not exists prev_seen_at timestamptz;
create or replace function public.touch_seen() returns timestamptz
language plpgsql security definer set search_path = public as $$
declare prev timestamptz;
begin
  if auth.uid() is null then return null; end if;
  update profiles set prev_seen_at = last_seen_at, last_seen_at = now()
   where id = auth.uid() and status = 'active' and (last_seen_at is null or last_seen_at < now() - interval '30 minutes');
  select prev_seen_at into prev from profiles where id = auth.uid();
  return prev;
end $$;
revoke all on function public.touch_seen() from public;
grant execute on function public.touch_seen() to mashbak_app;

-- 5. "Are you open to job offers?" (item 26): yes, only something exceptional, no. Private: not in member_profiles.
alter table public.profiles add column if not exists job_search text check (job_search in ('yes', 'maybe', 'no'));

-- 6. "Open to" on a profile (item 38): mentoring, hiring, speaking, board roles. Shown to members.
alter table public.profiles add column if not exists open_to text[] not null default '{}';
create or replace view public.member_profiles with (security_barrier = true) as
  select id, full_name_ar, full_name_en,
         coalesce(avatar_url, case gender when 'female' then '/avatars/female.svg' when 'male' then '/avatars/male.svg' end) as avatar_url,
         headline, company, company_id, sector, city, years_experience,
         linkedin_url, bio, career_goals, interests, help_offers, open_to_mentoring, open_to_referrals, open_to_chats, created_at,
         open_to
    from public.profiles
   where status = 'active' and public.is_active_member();

-- 7. A short recap after an event (item 31), written by the team, shown on the past event and on the home page.
alter table public.events add column if not exists recap text not null default '';

-- 8. Groups inside the community (item 27): a program marked as a group gets a page in the member area with its
--    members, events and posts. Members join and leave themselves; the accountants' forum and the high-tech club start.
alter table public.programs add column if not exists is_group boolean not null default false;
update public.programs set is_group = true where slug in ('accountnet-accounting-hub', 'leadtech-high-tech-club');
create table public.group_members (
  program_id uuid not null references public.programs (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (program_id, member_id)
);
alter table public.group_members enable row level security;
create policy "group members read" on public.group_members for select using (public.is_active_member() or public.is_admin());
create policy "group members join" on public.group_members for insert
  with check (member_id = auth.uid() and public.is_active_member()
              and exists (select 1 from public.programs g where g.id = program_id and g.is_group and g.is_active));
create policy "group members leave" on public.group_members for delete using (member_id = auth.uid() or public.is_admin());

-- 9. Mentors are approved by an admin (Mostafa, 13 Nov 2026): a member asks to be a mentor (mentor_requested_at), an
--    admin turns open_to_mentoring on. A member may turn it off, never on. Members who had switched it on themselves,
--    or offered "Career mentoring" as help, become requests for the admins to review.
alter table public.profiles add column if not exists mentor_requested_at timestamptz;
update public.profiles set mentor_requested_at = coalesce(mentor_requested_at, now()), open_to_mentoring = false where open_to_mentoring;
update public.profiles
   set mentor_requested_at = coalesce(mentor_requested_at, now()),
       help_offers = array_remove(array_remove(array_remove(help_offers, 'إرشاد مهني'), 'Career mentoring'), 'ליווי מקצועי')
 where help_offers && array['إرشاد مهني', 'Career mentoring', 'ליווי מקצועי']::text[];
create or replace function public.protect_profile_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Plain function: current_user is the runtime login on direct DML, the owner inside security definer functions.
  if pg_has_role(current_user, 'mashbak_app', 'member') and not public.is_admin() and (
       new.email is distinct from old.email or new.admin_notes is distinct from old.admin_notes
    or new.avatar_url is distinct from old.avatar_url or new.cv_file is distinct from old.cv_file
    or new.deletion_requested_at is distinct from old.deletion_requested_at
    or new.onboarded_at is distinct from old.onboarded_at or new.created_at is distinct from old.created_at
    or (new.open_to_mentoring and not old.open_to_mentoring)) then
    raise exception 'protected profile column' using errcode = '42501';
  end if;
  return new;
end $$;

-- 10. A short survey after each event (Mostafa, 13 Nov 2026): event_reviews (0001) gets the second open question, and
--     events remember when the survey went out (sent once, from an hour to two days after the end).
alter table public.event_reviews add column if not exists improve text;
alter table public.event_reviews add column if not exists updated_at timestamptz not null default now();
alter table public.events add column if not exists survey_sent_at timestamptz;
