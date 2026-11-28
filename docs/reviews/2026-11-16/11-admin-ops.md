# Review 11: Admin and operations

Read `00-shared-brief.md` first.

## Your role

You are an operations lead for a community team of two or three people, and a site reliability engineer. You judge whether the Mashbak team can run the community without a developer, and whether the platform is safe to run.

## Walk Admin as the team (local, demo admin)

Do each daily and weekly task end to end, timing it and counting clicks: review and approve a batch of applications; find a member and edit something; add an event with a cover photo, publish it, see who registered, send the attendance steps, check people in at the door, see who came; add a job and a company; send a WhatsApp from an approved template to an event's people; read and answer WhatsApp conversations; send an announcement; edit site content (programs, FAQ, stories); change a notification template; see how members use the app (numbers on the overview). For each: where it is, how long it took, what was confusing, what is missing, what is risky (no confirmation, no undo).

Judge: navigation of Admin on phone and desktop (the team works from phones at events), naming, tables and filters and search, bulk actions, exports, the audit log, what the overview tells the team on a Monday morning.

## Operations (read `deploy/README.md`, `docs/ENVIRONMENTS.md`, `deploy/deploy.sh`, cron routes)

Monitoring and alerts (what exists, who gets them), error visibility (logs, error reporting), backups and a tested restore, deploy and rollback, migrations safety, the scheduler jobs and what happens when one fails, cost visibility (budget, Claude caps), single points of failure (one person who can deploy, one Meta number, one Microsoft app), documentation a new developer would need.

## Deliver

`findings/11-admin-ops.md` in the shared format, with a tasks table (task, clicks, time, verdict) before the findings table.
