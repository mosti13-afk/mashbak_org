-- M4 pre-merge review fixes for the bulk pipeline (docs/plans/M4.md findings D1, D5, D6, D7). Additive only: 0004_m4.sql
-- is already applied on staging.
--
-- D5. cron_leases.holder: claimLease stamps a fresh token per claim and releaseLease ends the lease only for that
--     holder, so a slow run whose lease expired cannot release the lease another run now holds.
-- D6. digest_runs.forced: a forced run (?force=1, e.g. a weekday test) is not the "recent run" that refuses the next
--     scheduled Sunday digest.
-- D1. error_passes on digest_runs and broadcasts: passes that ended with notify() errors. Such a pass leaves the run
--     (or broadcast) unfinished so the outbox cron retries the failed members; after a few passes it is finalized anyway.
-- D7. broadcasts.nonce: one per admin form mount; a double submit inserts nothing and returns the first broadcast.

alter table public.cron_leases add column holder uuid;

alter table public.digest_runs
  add column forced boolean not null default false,
  add column error_passes int not null default 0;

alter table public.broadcasts
  add column error_passes int not null default 0,
  add column nonce uuid unique;
