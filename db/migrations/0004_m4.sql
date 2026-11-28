-- 0004 M4: engagement and automation (docs/plans/M4.md section 1)
--
-- 1. Asks and offers (decision 1): members update only status and closed_at of their posts (column grants; the 0001
--    "asks update" policy keeps the row rule: author or admin). "replies insert" now needs an open post that still has
--    an author and is not the replier's own; one reply per member per post stays the 0001 unique key.
-- 4. Careers imports (decision 4): partial index for the open careers jobs of a company (close-missing step).
-- 6. Member-added companies (decision 6): members cannot set the last_sync_* columns on insert.
-- 10. Weekly digest (decision 10): digest_runs(week) records each run (admins read, the service pool writes).
-- 11. Broadcasts (decision 11): link, status (queued, enqueued) and enqueue progress; append-only for the app role.
-- 12. Bulk outbox lane (decision 12): message_log.batch tags bulk rows (digest:<week>, broadcast:<id>); indexes for
--     the bulk claim, per-batch progress and the per-minute count of real Graph sends.
-- 10, 11, 12. notify_once (idempotency keys for notify(..., { once })) and cron_leases (cross-instance cron leases)
--     are service-only.

-- 1. Asks and offers --------------------------------------------------------------------------------------------------
revoke update on public.asks from mashbak_app;
grant update (status, closed_at) on public.asks to mashbak_app;

drop policy "replies insert" on public.ask_replies;
create policy "replies insert" on public.ask_replies for insert with check (
  member_id = auth.uid() and public.is_active_member()
  and exists (select 1 from public.asks a
               where a.id = ask_id and a.status = 'open' and a.member_id is not null and a.member_id <> auth.uid()));

create index asks_member_idx on public.asks (member_id, created_at desc);
create index ask_replies_ask_idx on public.ask_replies (ask_id, created_at);

-- 4 and 6. Companies and careers imports ------------------------------------------------------------------------------
drop policy "companies add" on public.companies;
create policy "companies add" on public.companies for insert with check (
  public.is_active_member() and created_by = auth.uid()
  and last_synced_at is null and last_sync_status is null and last_sync_count is null);

create index jobs_careers_open_idx on public.jobs (company_id, is_open) where source = 'careers';

-- 12. Bulk outbox lane ------------------------------------------------------------------------------------------------
alter table public.message_log add column batch text;
create index message_log_bulk_idx on public.message_log (created_at) where status = 'pending' and channel = 'email' and batch is not null;
create index message_log_batch_idx on public.message_log (batch) where batch is not null;
create index message_log_graph_sent_idx on public.message_log (sent_at) where provider = 'graph';

-- 10, 11, 12. Service-only tables -------------------------------------------------------------------------------------
create table public.notify_once (
  key text primary key,
  created_at timestamptz not null default now()
);
create index notify_once_created_idx on public.notify_once (created_at);

create table public.cron_leases (
  name text primary key,
  until timestamptz not null
);

create table public.digest_runs (
  week date primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  members int not null default 0,
  queued int not null default 0
);

alter table public.notify_once enable row level security;
alter table public.cron_leases enable row level security;
alter table public.digest_runs enable row level security;

-- The 0001 default privileges grant DML on new tables to mashbak_app; take it back.
revoke all on public.notify_once, public.cron_leases from mashbak_app;
revoke insert, update, delete, truncate on public.digest_runs from mashbak_app;
create policy "digest admin read" on public.digest_runs for select using (public.is_admin());

-- 11. Broadcasts ------------------------------------------------------------------------------------------------------
alter table public.broadcasts
  add column link text,
  add column status text not null default 'queued' check (status in ('queued', 'enqueued')),
  add column enqueued int not null default 0,
  add column enqueued_at timestamptz;
-- Existing rows were sent by the reference in one go.
update public.broadcasts set status = 'enqueued', enqueued = recipients, enqueued_at = created_at;
revoke update, delete, truncate on public.broadcasts from mashbak_app;
