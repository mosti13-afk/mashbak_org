-- PLAN D91 (17 Nov 2026, Mostafa: "my CV says one thing, but what I'm looking for is a different thing"): what the
-- member is looking for, chosen on the profile. job_fields holds job-field keys (lib/job-fields.ts JOB_FIELDS),
-- job_roles the member's own role names. When either is set, job suggestions come from them first and the CV no
-- longer decides (lib/recommend.ts). Private: members do not see them; Mashbakni reads them. The member writes them
-- through the profile patch (lib/data/pg/members.ts PATCH_KEYS).
alter table public.profiles add column if not exists job_fields text[] not null default '{}';
alter table public.profiles add column if not exists job_roles text[] not null default '{}';
