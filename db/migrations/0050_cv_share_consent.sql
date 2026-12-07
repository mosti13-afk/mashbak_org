-- PLAN D118 (7 Dec 2026, Mostafa: "we can ask them once about it ... We don't have to ask them every time"). The
-- member's one-time consent that the Mashbak team may pass their CV to a partner company or an employer, for a
-- specific job. null: not answered yet (Home asks once, when the member has a CV); true: yes; false: no. Changed at
-- any time on the profile's private CV part. cv_share_at: when the current answer was given, kept as the record of the
-- consent. Written by the server only (withService), read with the member's own profile and by admins. Private: not
-- in member_profiles or assistant_members. Idempotent.
alter table public.profiles add column if not exists cv_share boolean;
alter table public.profiles add column if not exists cv_share_at timestamptz;

-- The consent is a record: the member's own login cannot write it directly (only the server's owner login does, after
-- the member's answer). protect_profile_columns as in 0011, plus the two columns.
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
    or new.cv_share is distinct from old.cv_share or new.cv_share_at is distinct from old.cv_share_at) then
    raise exception 'protected profile column' using errcode = '42501';
  end if;
  return new;
end $$;
