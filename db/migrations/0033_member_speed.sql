-- Review 16 Nov 2026, package D (PERF-06, PERF-20). Forward-only and safe to run twice.

-- PERF-06: member_stats() counts each member's help-request replies once per member in every member list (up to 1,500
-- ids with "Show more"). ask_replies had indexes on (ask_id, created_at) and (ask_id, member_id) only, so each count was
-- a scan of the whole table.
create index if not exists ask_replies_member_idx on public.ask_replies (member_id);

-- PERF-20: a full-text index no query uses (member search is ilike, src/lib/data/pg/members.ts; no to_tsvector anywhere
-- in src). Every profile update paid for it.
drop index if exists public.profiles_search_idx;
