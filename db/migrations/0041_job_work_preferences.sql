-- PLAN D95 (22 Nov 2026, Mostafa): Mashbakni should learn a member's work preferences ("I want something in the north,
-- hybrid, full time") and the job suggestions should follow them. Four private answers on the profile, next to the
-- fields and roles of 0037: the regions, the work modes, the job types, and whether the member wants a role that
-- manages people. A member sets them in "What I'm looking for", or says them to Mashbakni, which saves them.
-- Private like job_fields: not in member_profiles or assistant_members. Empty means "no preference". Idempotent.
alter table public.profiles add column if not exists job_regions text[] not null default '{}';
alter table public.profiles add column if not exists job_modes text[] not null default '{}';
alter table public.profiles add column if not exists job_types text[] not null default '{}';
alter table public.profiles add column if not exists job_manage text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_job_regions_known') then
    alter table public.profiles add constraint profiles_job_regions_known check (job_regions <@ array['north', 'centre', 'south', 'jerusalem']);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_job_modes_known') then
    alter table public.profiles add constraint profiles_job_modes_known check (job_modes <@ array['onsite', 'hybrid', 'remote']);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_job_types_known') then
    alter table public.profiles add constraint profiles_job_types_known check (job_types <@ array['full_time', 'part_time', 'contract', 'freelance']);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_job_manage_known') then
    alter table public.profiles add constraint profiles_job_manage_known check (job_manage is null or job_manage in ('yes', 'no'));
  end if;
end $$;
