-- Shared calendar invites (Mostafa, 16 Nov 2026, PLAN D85): one Google Calendar event per Mashbak event, organised by
-- mashbak@co-impact.org.il, with the guest list hidden. Members are added when they hold a seat and removed when they
-- cancel; a change of time, place or title updates every guest's calendar.
--
-- calendar_auth: the one Google account the site acts for (a refresh token, encrypted by the app with a key derived
-- from SESSION_SECRET). Service pool only: no policy for the app role, every privilege revoked.
create table if not exists public.calendar_auth (
  id int primary key default 1 check (id = 1),
  account text not null check (char_length(account) <= 254),
  refresh_token_enc text not null check (char_length(refresh_token_enc) <= 4000),
  connected_by uuid references public.profiles (id) on delete set null,
  connected_at timestamptz not null default now(),
  last_error text check (char_length(last_error) <= 300)
);
alter table public.calendar_auth enable row level security;
revoke all on public.calendar_auth from mashbak_app;

-- Calendar events to cancel at Google after their Mashbak event was deleted.
create table if not exists public.calendar_deletions (
  gcal_event_id text primary key check (char_length(gcal_event_id) <= 1024),
  created_at timestamptz not null default now()
);
alter table public.calendar_deletions enable row level security;
revoke all on public.calendar_deletions from mashbak_app;

alter table public.events add column if not exists gcal_event_id text;
-- Something the calendar shows changed (a seat taken or freed, the title, time or place); the outbox cron syncs it.
alter table public.events add column if not exists gcal_dirty boolean not null default false;
-- md5 of the details last sent, so a guest-list change does not resend the details to everyone
alter table public.events add column if not exists gcal_hash text;
alter table public.events add column if not exists gcal_error text check (char_length(gcal_error) <= 300);
create index if not exists events_gcal_dirty_idx on public.events (id) where gcal_dirty;

-- Every path that takes or frees a seat (register, cancel, waitlist promotion, WhatsApp answers, account deletion,
-- admin edits) marks the event, so nothing depends on each caller remembering it.
create or replace function public.gcal_mark_registration() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update events set gcal_dirty = true where id = coalesce(new.event_id, old.event_id) and not gcal_dirty;
  return null;
end $$;
drop trigger if exists registrations_gcal on public.registrations;
create trigger registrations_gcal after insert or delete or update of status on public.registrations
  for each row execute function public.gcal_mark_registration();

create or replace function public.gcal_mark_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.title, new.description, new.location, new.is_online, new.online_url, new.starts_at, new.ends_at, new.status)
     is distinct from (old.title, old.description, old.location, old.is_online, old.online_url, old.starts_at, old.ends_at, old.status) then
    new.gcal_dirty := true;
  end if;
  return new;
end $$;
drop trigger if exists events_gcal on public.events;
create trigger events_gcal before update on public.events for each row execute function public.gcal_mark_event();

create or replace function public.gcal_forget_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.gcal_event_id is not null then
    insert into calendar_deletions (gcal_event_id) values (old.gcal_event_id) on conflict do nothing;
  end if;
  return old;
end $$;
drop trigger if exists events_gcal_delete on public.events;
create trigger events_gcal_delete before delete on public.events for each row execute function public.gcal_forget_event();

revoke execute on function public.gcal_mark_registration(), public.gcal_mark_event(), public.gcal_forget_event() from public;
