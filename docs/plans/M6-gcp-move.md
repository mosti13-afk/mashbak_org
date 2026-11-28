# M6: move to the new GCP project and run production there

Draft, 10 Nov 2026; G1 decided (D43). Covers moving Mashbak out of the shared project `project-d78ee403-2765-46a1-96a` (matchbak's) into a project of its own, then building production there. Launch date unchanged: Tue 1 Dec at the latest (D19).

## 1. What exists today (checked 10 Nov)

| Project | Owner | Org | Billing | Mohammad's role | Contents |
|---|---|---|---|---|---|
| `mashbak-514315` "mashbak" (created 10 Nov) | MOSTI13@gmail.com | none (personal account) | on, `01CF1F-…` | Editor | Staging already deployed by Mostafa today: Cloud Run `mashbak-staging` (image from `66aedcd`, health 200, https://mashbak-staging-yxqcxqdzqa-ew.a.run.app), Cloud SQL `mashbak-pg` (PG 16, db-f1-micro, database `mashbak_staging`), 11 `mashbak-staging-*` secrets plus `mashbak-actions-key` and the root password, bucket `mashbak-staging-uploads-514315`, Artifact Registry `mashbak`, service account `mashbak-run`. No Scheduler jobs, no monitoring |
| `mashbak-v2` "Mashbak V2" (created 8 Nov) | m.bakri@co-impact.org.il | Co-Impact org `818809009474` | on, `0113C6-…` | Editor | Empty; Run and SQL APIs not enabled. Org policy allows public Cloud Run (`iam.allowedPolicyMemberDomains` allows all) |
| `project-d78ee403-…` (today's home) | Mostafa | none | on | Owner-level | Current staging (revision 00011), Cloud SQL `mashbak-pg`, OAuth client "Mashbak", Vertex quota request, matchbak next door |

No data moves: production starts empty apart from seeded content and the two admins; members join through the application (D44), and staging holds only seed and demo data (D16). The move is infrastructure only, rebuilt with `deploy/deploy.sh` and `deploy/README.md`.

## 2. Decisions needed first

| Id | Question | Recommended | Who |
|---|---|---|---|
| G1 | Which project is home? | **Decided 10 Nov (D43):** `mashbak-514315`: it is the one Mostafa set up and already runs staging. Condition: add a Co-Impact account (m.bakri@co-impact.org.il) as a second Owner, or move the project into the Co-Impact org, so the site does not depend on one personal Gmail. Then `mashbak-v2` can be deleted | Mostafa (ownership, billing), Mohammad (confirms) |
| G2 | Mohammad's access | Owner on the chosen project. Editor cannot grant roles, so it cannot give `mashbak-run` its secret, signing, Vertex and SQL roles, or create Scheduler jobs that run as a service account. Minimum alternative: Project IAM Admin + Secret Manager Admin + Service Account Admin on top of Editor | Mostafa |
| G3 | Production database size | `db-g1-small` (about $26 a month) for production. `db-f1-micro` (shared core, about $9) is not covered by the Cloud SQL SLA. Staging and production share the instance (D11); automated daily backups with 7-day PITR | Mohammad |
| G4 | How mashbak.org reaches Cloud Run | Cloud Run domain mapping (free; supported in europe-west1; Google-managed certificate). Fallback: a global HTTPS load balancer with a serverless NEG (about $18 a month) if domain mapping latency or certificate issuance is a problem | Mohammad; DNS change needs his explicit approval |
| G5 | Production warm instance | Q7 A said "one always-warm server for fast pages"; D14 and Q9 B said min instances 0. Recommend `min-instances 1` for production only (about $10 to $15 a month at 1 vCPU idle), so the first visitor and the cron jobs never hit a cold start | Mohammad, cost to Mostafa |
| G6 | Secrets Mostafa created in the new staging | Keep them (they are his values). The Claude key and the Microsoft client secret pasted in chat on 10 Nov should be rotated: new values go straight into the new project and the old ones are revoked | Mostafa creates new values, pipes them in |

## 3. Plan

### Phase A: adopt the new staging (after G1, G2), about half a day
1. **Done 10 Nov.** Mostafa's run is sound: the migrate job (with seed) succeeded and `/api/health` reports the database; `mashbak-run` has `cloudsql.client`, Token Creator on itself, `objectAdmin` on the bucket and accessor on every `mashbak-staging-*` secret; Cloud SQL backups and PITR are on. Gaps: no Scheduler jobs; Google sign-in still uses the client in the matchbak project; Mohammad (Editor) cannot read secret values or grant roles.
2. **Done 10 Nov (branch `docs/m6-gcp-move`).** Point the repo at the new project; `deploy.sh` also names buckets with the project suffix (`mashbak-<env>-uploads-514315`, the unsuffixed names belong to the old project) and takes `GOOGLE_CLIENT_ID` as an override: `deploy/deploy.sh` and `deploy/preflight.sh` default `PROJECT`, the `--project` rule in `CLAUDE.md`, `docs/ENVIRONMENTS.md`, `deploy/README.md`, `docs/ONBOARDING.md`. Old milestone plans stay as history.
3. **Done 10 Nov.** Redeploy staging from `main` with `deploy/deploy.sh staging` (revisions 00003 and 00004; Mostafa's `SEND_ALLOWLIST` kept), then create the four Scheduler jobs the old project runs, with the cron bearer and time zone Asia/Jerusalem: `mashbak-staging-outbox` (`* * * * *`), `-reminders` (`*/15 * * * *`), `-digest` (`0 9 * * 0`), `-careers` (`15 3,4,5 * * *`).
4. **Done 10 Nov.** Google sign-in: create OAuth client "Mashbak web" and its consent screen in the new project (external, published 10 Nov; support email mhmad.sleman1995@gmail.com because Google only offers the signed-in account or its groups, change it to a Co-Impact group later; home page https://mashbak.org, privacy https://mashbak.org/ar/policy, authorised domain mashbak.org, no logo so no verification), with origins for the new staging URL, https://mashbak.org and https://www.mashbak.org; store the client id; redeploy. The old client in `project-d78ee403-…` goes away with that project's Mashbak resources.
5. **Done 10 Nov** (except a real Google sign-in, which needs a person): pages in ar, en, he, demo sign-ins, a Mashbakni answer, avatar upload and media, a real email through Graph to an allow-listed address, cron 200 every minute, the Google button loads for the new origin with no console errors. Originally: smoke test, the e2e smoke and acceptance suites against the new URL (`BASE_URL`, read only), demo sign-in, email code to an allow-listed address, a Mashbakni answer, an upload and its signed URL, cron 200 in the logs.
6. Tell Mostafa's reviewers the new staging URL; the old one stays up until step D2.

### Phase B: production in the new project, 1 to 2 days
**Status 10 Nov:** steps 1, 3, 4, 5 and 7 done (G3 `db-g1-small`, G5 one warm instance, decided by Mohammad); production answers at https://mashbak-379450422296.europe-west1.run.app. Step 2 done 11 Nov with the staging values (Microsoft, Anthropic). Step 6 drill done 11 Nov (below). Step 8 CSP on branch `feat/m6-csp`. Open: 9 Vertex quota, billing budget done by Mostafa 11 Nov (260 ILS a month on `mashbak-514315`, emails to Mohammad at 50, 90 and 100 percent; Mostafa keeps billing access, no billing role for Mohammad), uptime check host to switch to mashbak.org at cutover. The Google client also allows the production run.app URL (added 11 Nov).
1. Database `mashbak` with logins `mashbak_prod_owner` and `mashbak_prod_web` (RLS as on staging), passwords in `mashbak-prod-db-*`.
2. Secrets `mashbak-prod-*`: session, cron, actions key, Microsoft (same Entra app; production has no `SEND_ALLOWLIST`), Anthropic (production workspace key with a spend limit). WhatsApp and Twilio stay simulated until their accounts exist (Q18, Q19).
3. Bucket `mashbak-prod-uploads-<suffix>` (private, uniform access, EU), CORS as staging.
4. `deploy/deploy.sh prod`: service `mashbak`, no basic auth, `DEMO_LOGIN` off, `SITE_URL=https://mashbak.org`, min instances per G5.
5. Scheduler jobs `mashbak-prod-outbox`, `-reminders`, `-digest` and `-careers`, with the same schedules as staging.
6. Backups: automated daily, PITR 7 days; a restore drill into a scratch database before launch (spec 09). **Drill done 11 Nov:** a point-in-time clone `mashbak-pg-drill` (2026-11-10 22:00 UTC) had row counts that matched live in both `mashbak_staging` and `mashbak`; the clone was then deleted.
7. Monitoring: uptime check on `/api/health`, alerts on 5xx rate and error logs to Mohammad's email; billing budget with alerts at 50, 90 and 100 percent (**done 11 Nov by Mostafa**: 260 ILS a month; budget needs a billing account role, so Mostafa or a grant).
8. Security headers and CSP (M6 hardening): nonce-based `script-src` with `'strict-dynamic'` set per request in `src/proxy.ts` (`src/lib/csp.ts`); `style-src` keeps `'unsafe-inline'` for React style attributes, the inlined stylesheet and Google's button.
9. Vertex: request Claude quota again in the new project if Mashbakni should go back to Vertex (D12); Anthropic API stays in use until then (D41).

### Staging order (Mostafa, 11 Nov)
Mostafa's PR #2 (`product/mashbakni-v2-home`, brings migration `0007`) merges before anything else goes to staging. Staging revision `mashbak-staging-00009` was deployed from Mostafa's account at 06:04 UTC on 11 Nov, before PR #2's last four commits, so `0007` has not run on any database yet. Staging and production use the same Microsoft client secret; the two older Entra secrets on the app are unused by us.

### Phase C: launch (planned Mon 16 Nov in D45, done Thu 12 Nov in D47; week plan in `docs/PLAN.md` section 3)
**Domain prep done 11 Nov** (Mohammad approved): mashbak.org verified in Search Console for mhmad.sleman1995@gmail.com (TXT `google-site-verification=gL1X…GbU` on `@` in GoDaddy, keep it); `www` CNAME TTL lowered to 600 s (apex A and AAAA were already 600 s); Cloud Run domain mappings `mashbak.org` and `www.mashbak.org` created for service `mashbak` (certificates wait for DNS). Visitors still reach the old server.

**Switched Thu 12 Nov, about 21:40 IST** (D47, moved up from Mon 16 Nov; Mohammad approved). Done in GoDaddy in Chrome, Mostafa's account through Mohammad's delegate access; GoDaddy asks for an SMS code to Mohammad's phone at sign-in and on every save. The mappings created on 11 Nov had backed off to one certificate attempt every 24 hours, so right after the switch both were deleted and created again (`gcloud beta run domain-mappings delete` then `create --service mashbak`), which restarts issuance within minutes. Production went to `e8c18c9` (revision `mashbak-00012-n5d`) during the certificate wait. Both certificates were issued at 21:53 (IPv4 served them first, two of the four IPv6 frontends a few minutes later); then `fe3ff60` went out as `mashbak-00013-jc8` (22:00) with `SITE_URL=https://mashbak.org`, and the uptime check moved to mashbak.org (an uptime check's host cannot be edited: new check `mashbak-prod-mashbak-org-api-health-H0cEZuHDhtA`, the "health check failing" policy points at it, the run.app check was deleted). To roll back, put the left column back (the old VPS stays up for 30 days):
| Record | Before 12 Nov (old server, values for a rollback) | Since 12 Nov |
|---|---|---|
| `@` A | 185.190.142.52 | 216.239.32.21, 216.239.34.21, 216.239.36.21, 216.239.38.21 |
| `@` AAAA | 2a02:c207:2325:8627::1 | 2001:4860:4802:32::15, 2001:4860:4802:34::15, 2001:4860:4802:36::15, 2001:4860:4802:38::15 |
| `www` CNAME | mashbak.org. | ghs.googlehosted.com. |

Leave everything else alone: MX, SPF and Microsoft TXT, autodiscover, lyncdiscover, sip, msoid, the SendGrid records, and the old platform's `api`, `dashboard`, `dev-*` A records. Then wait for the certificates (`gcloud beta run domain-mappings describe --domain mashbak.org --project mashbak-514315 --region europe-west1`), deploy with `SITE_URL=https://mashbak.org`, and move the uptime check host.

Before launch (by Sun 15 Nov): PR #2 merged and on production (Thu 12); the design-docs gap fixes merged and deployed (Fri 13 to Sat 14); domain verified, mapping created and TTL lowered (Thu 12, with Mohammad's approval); security review pass, manual checks on production (Google sign-in by a person, careers "Sync now", admin pass, Mashbakni spot check); go or no-go Sun 15.
After launch (not blocking): retention job (Q31, nothing is 12 months old yet), side-by-side screen captures (CL-1), full Mashbakni eval set (CL-13), LinkedIn sign-in secrets in `deploy.sh` (the button stays hidden until configured), WhatsApp templates and token, Vertex once quota is granted, Mostafa's copy PR #1, Entra app limited to info@mashbak.org, GitHub move to Co-Impact, second Co-Impact Owner (G1).

1. ~~Member import~~ dropped 11 Nov (D44): members register through the application and give consent there. Admins on production: Mohammad and Mostafa (created 11 Nov).
2. Domain (G4): verify mashbak.org for the deploying account, create the mapping, lower the GoDaddy TTL a day before, switch the records on launch day with Mohammad's approval, then deploy with `SITE_URL=https://mashbak.org` (that turns indexing on; run.app stays noindex) and move the uptime check host. Microsoft 365 MX, SPF and DMARC records stay as they are.
3. Re-point outside callbacks to https://mashbak.org: Meta webhook, LinkedIn redirect URLs, Google OAuth origins (already added in A4).
4. Two weeks of daily checks; the old VPS stays read-only for 30 days (spec 08).

### Phase D: clean up the old project
**Done 11 Nov:** deleted in `project-d78ee403-…`: service `mashbak-staging`, job `mashbak-staging-migrate`, Cloud SQL `mashbak-pg`, bucket `mashbak-staging-uploads`, the 11 `mashbak-*` secrets, 4 Scheduler jobs, Artifact Registry repo `mashbak`, service account `mashbak-run` and its bindings. No Mashbak OAuth client was there (checked in the console 11 Nov: only `match-bak`). Left: budget `mashbak-vertex-ai-monthly`, if it exists, for whoever has billing access on that account. No member import (11 Nov, legal): members join through the application with consent.
1. Once the new staging passes A5: stop pointing anything at the old staging URL.
2. With Mohammad's approval, delete Mashbak resources in `project-d78ee403-…` only (never `matchbak*`): service `mashbak-staging`, Cloud SQL instance `mashbak-pg`, bucket, `mashbak-*` secrets, Scheduler jobs, Artifact Registry repo `mashbak`, service account `mashbak-run`, OAuth client "Mashbak", budget `mashbak-vertex-ai-monthly`. Then drop the shared-project rules from `CLAUDE.md`.

## 4. What Mostafa needs to do
- G1: confirm `mashbak-514315` and add a Co-Impact account as Owner (or move it into the org).
- G2: make Mohammad Owner on it.
- G6: new Claude API key and Microsoft client secret, piped into the new project's secrets.
- Approve the monthly cost: database, warm instance and optional load balancer, roughly $35 to $60 a month in total.
- Delete `mashbak-v2` if it is not needed.
