# Deploying Mashbak

Everything lives in GCP project `mashbak-514315` (Mashbak's own project since 10 Nov, PLAN D43; the old staging in the shared matchbak project `project-d78ee403-2765-46a1-96a` is removed in `docs/plans/M6-gcp-move.md` phase D), region `europe-west1`. Every Mashbak resource is named `mashbak*`; never touch `matchbak*` resources. Always pass `--project` (the local gcloud default is another project).

## Every deploy
```bash
deploy/deploy.sh staging      # or: production
```
It starts with `deploy/preflight.sh` (gcloud installed, signed in, opening `gcloud auth login` in the browser when needed, project reachable, production only from a clean `main`). New machine: `docs/ONBOARDING.md`.

Builds the image with Cloud Build, pushes it to Artifact Registry (`mashbak/app`), runs the migrate job (`node dist/db.mjs migrate`, plus `--seed content,demo` on staging and `--seed content` on production), deploys the Cloud Run service and runs `scripts/smoke.mjs`. Seeds only insert missing rows, so data edited on staging survives.

Rollback (code): `gcloud run services update-traffic <service> --to-revisions <previous revision>=100 --region europe-west1 --project mashbak-514315`. Migrations are forward-only and backwards compatible, so a rollback never needs a down migration. Production revisions before `mashbak-00010-7l4` run as `mashbak-run`, which can no longer read production secrets, so they cannot start: roll production back only to `mashbak-00010-7l4` or later, or redeploy an older commit with `deploy.sh`.

Logs: `gcloud run services logs read <service> --region europe-west1 --project mashbak-514315 --limit 100`; job: `gcloud run jobs executions list --job <service>-migrate --region europe-west1 --project ...`.

| | staging | production (live since 10 Nov) |
|---|---|---|
| Service | `mashbak-staging` | `mashbak` |
| URL | https://mashbak-staging-379450422296.europe-west1.run.app (basic auth, noindex; never gets a domain) | https://mashbak.org since 12 Nov 2026 (the `deploy.sh` default `SITE_URL`); https://mashbak-379450422296.europe-west1.run.app is a noindex alias |
| Database (instance `mashbak-pg`) | `mashbak_staging` | `mashbak` |
| Owner / runtime login | `mashbak_staging_owner` / `mashbak_staging_web` | `mashbak_prod_owner` / `mashbak_prod_web` |
| Secrets prefix | `mashbak-staging-*` | `mashbak-prod-*` |
| Uploads bucket | `mashbak-staging-uploads-514315` | `mashbak-prod-uploads-514315` |
| Warm instances | 0 | 1 |
| Scheduler jobs | `mashbak-staging-{outbox,reminders,digest,careers}` | `mashbak-prod-{outbox,reminders,digest,careers}` |
| Alerts | none | 5xx, error logs, `/api/health` uptime on mashbak.org, email to Mohammad (channel "Mashbak alerts (Mohammad)") |

Staging gate credentials: `gcloud secrets versions access latest --secret mashbak-staging-basic-auth --project mashbak-514315` (format `user:password`).

## One-time infrastructure (done for staging on 2026-11-08; repeat the environment parts for production at M6)
```bash
P=mashbak-514315
# Cloud SQL (PLAN D11, M1 plan decision 10); root password kept in mashbak-pg-root-password
gcloud sql instances create mashbak-pg --project $P --region europe-west1 --database-version POSTGRES_16 \
  --edition ENTERPRISE --tier db-f1-micro --storage-type SSD --storage-size 10 --storage-auto-increase \
  --availability-type zonal --backup-start-time 01:00 --enable-point-in-time-recovery \
  --retained-backups-count 7 --retained-transaction-log-days 7 --maintenance-window-day SAT \
  --maintenance-window-hour 1 --deletion-protection --root-password "<from mashbak-pg-root-password>"
gcloud artifacts repositories create mashbak --project $P --repository-format=docker --location=europe-west1
gcloud iam service-accounts create mashbak-run --project $P --display-name="Mashbak Cloud Run"
gcloud projects add-iam-policy-binding $P --member=serviceAccount:mashbak-run@$P.iam.gserviceaccount.com --role=roles/cloudsql.client --condition=None
```
Per environment (`ENV` = `staging` or `prod`):
1. Secrets: `deploy/create-env-secrets.sh <env>` creates the four random ones below and grants the accessor (step 2) in one go. Secrets (random values piped in, never echoed): `mashbak-$ENV-db-owner-password`, `mashbak-$ENV-db-password`, `mashbak-$ENV-session-secret` (48 chars), `mashbak-$ENV-cron-secret`, staging only `mashbak-staging-basic-auth` (`mashbak:<random>`); shared `mashbak-actions-key` (`openssl rand -base64 32`). Example: `printf '%s' "$VALUE" | gcloud secrets create <name> --project $P --replication-policy=automatic --data-file=-`.
   Email (D17), once a Microsoft 365 admin has registered the Entra app (Mail.Send application permission, admin consent, limited to info@mashbak.org): `mashbak-$ENV-ms-tenant-id`, `mashbak-$ENV-ms-client-id`, `mashbak-$ENV-ms-client-secret`. `deploy.sh` wires them when the client secret exists; without them email is simulated. On staging, real mail goes only to `SEND_ALLOWLIST` (pass it when running `deploy.sh`).
2. Grant `roles/secretmanager.secretAccessor` on each secret to the environment's own runtime account (production `mashbak-run-prod`, staging `mashbak-run`; never both); on `mashbak-actions-key` to both and to the Cloud Build identity `379450422296-compute@developer.gserviceaccount.com`.
3. Database and roles, as `postgres` through the proxy (`cloud-sql-proxy --gcloud-auth --port 5445 "$P:europe-west1:mashbak-pg"`):
   ```bash
   PGPASSWORD="<root password>" psql "host=127.0.0.1 port=5445 user=postgres dbname=postgres sslmode=disable" \
     -v db_name=<db> -v owner_user=<owner> -v owner_password="<owner password>" \
     -v web_user=<web> -v web_password="<web password>" -f deploy/sql/bootstrap-env.sql
   ```
4. `deploy/deploy.sh <env>`.

### Production service account (security review, done 11 Nov 2026)
Done 11 Nov with Mohammad's go-ahead: production runs as `mashbak-run-prod` since revision `mashbak-00010-7l4`, and `mashbak-run` (staging) has no access to `mashbak-prod-*` secrets or the production bucket. Before, both services ran as `mashbak-run`, so code deployed to staging (branches before the review gate) could read the production database owner password and session secret. Never deploy production with `SA_NAME=mashbak-run` now: that account cannot read production secrets. The commands, for a rebuild of the project:
```bash
P=mashbak-514315; PSA=mashbak-run-prod@$P.iam.gserviceaccount.com; OLD=mashbak-run@$P.iam.gserviceaccount.com
gcloud iam service-accounts create mashbak-run-prod --project $P --display-name="Mashbak Cloud Run (production)"
gcloud projects add-iam-policy-binding $P --member=serviceAccount:$PSA --role=roles/cloudsql.client --condition=None
gcloud iam service-accounts add-iam-policy-binding $PSA --project $P --member=serviceAccount:$PSA --role=roles/iam.serviceAccountTokenCreator
gcloud storage buckets add-iam-policy-binding gs://mashbak-prod-uploads-514315 --member=serviceAccount:$PSA --role=roles/storage.objectAdmin
for s in $(gcloud secrets list --project $P --filter="name~mashbak-prod-" --format="value(name.basename())") mashbak-actions-key; do
  gcloud secrets add-iam-policy-binding $s --project $P --member=serviceAccount:$PSA --role=roles/secretmanager.secretAccessor >/dev/null; done
deploy/deploy.sh production        # from a clean main; the smoke test must pass before the next step
for s in $(gcloud secrets list --project $P --filter="name~mashbak-prod-" --format="value(name.basename())"); do
  gcloud secrets remove-iam-policy-binding $s --project $P --member=serviceAccount:$OLD --role=roles/secretmanager.secretAccessor >/dev/null; done
gcloud storage buckets remove-iam-policy-binding gs://mashbak-prod-uploads-514315 --member=serviceAccount:$OLD --role=roles/storage.objectAdmin
```
Check: `gcloud secrets get-iam-policy mashbak-prod-session-secret --project $P` lists only `mashbak-run-prod`, and `gcloud run services describe mashbak --project $P --region europe-west1 --format='value(spec.template.spec.serviceAccountName)'` shows it. Vertex AI later (`AI_PROVIDER=vertex`): grant `roles/aiplatform.user` to the account of each environment that uses it.

### Uploads bucket and signing (M3, done for staging 2026-11-08)
```bash
P=mashbak-514315; SA=mashbak-run@$P.iam.gserviceaccount.com; ENV=staging   # prod at M6
gcloud storage buckets create gs://mashbak-$ENV-uploads --project $P --location europe-west1 \
  --uniform-bucket-level-access --public-access-prevention --default-storage-class STANDARD
gcloud storage buckets add-iam-policy-binding gs://mashbak-$ENV-uploads --member serviceAccount:$SA --role roles/storage.objectAdmin --project $P
gcloud services enable iamcredentials.googleapis.com --project $P
gcloud iam service-accounts add-iam-policy-binding $SA --member serviceAccount:$SA --role roles/iam.serviceAccountTokenCreator --project $P
```
`deploy.sh` sets `UPLOADS_BUCKET=mashbak-<env>-uploads`. The service account signs V4 URLs only as itself, through the IAM Credentials API.

### Cloud Scheduler jobs (outbox M2, reminders M3, digest and careers M4)
All four call the service with `Authorization: Bearer <cron secret>` (secret piped, never printed). Jobs: `mashbak-<env>-outbox` (`* * * * *` since M4, `/api/cron/outbox`), `mashbak-<env>-reminders` (`*/15 * * * *`, `/api/cron/reminders`), `mashbak-<env>-digest` (`0 9 * * 0`, Sundays at 09:00, `/api/cron/digest`; the summary email goes out every two weeks since D93: the route refuses a run in the 13 days after a finished one, so the job stays weekly) and `mashbak-<env>-careers` (`15 3,4,5 * * *`, `/api/cron/careers`), time zone Asia/Jerusalem, region europe-west1, method GET. Staging sits behind basic auth, which the cron routes bypass only with the bearer.

Digest and careers (M4; each run works for up to 240 s, so both get `--attempt-deadline 300s`):
```bash
P=mashbak-514315; ENV=staging; URL=https://mashbak-staging-379450422296.europe-west1.run.app   # production: ENV=prod and its URL from the table above
gcloud scheduler jobs create http mashbak-$ENV-digest --schedule "0 9 * * 0" --time-zone Asia/Jerusalem \
  --uri $URL/api/cron/digest --http-method GET --attempt-deadline 300s \
  --headers "Authorization=Bearer $(gcloud secrets versions access latest --secret mashbak-$ENV-cron-secret --project $P)" \
  --location europe-west1 --project $P
gcloud scheduler jobs create http mashbak-$ENV-careers --schedule "15 3,4,5 * * *" --time-zone Asia/Jerusalem \
  --uri $URL/api/cron/careers --http-method GET --attempt-deadline 300s \
  --headers "Authorization=Bearer $(gcloud secrets versions access latest --secret mashbak-$ENV-cron-secret --project $P)" \
  --location europe-west1 --project $P
```

Later milestones add: uptime checks and alerts (M6), domain mapping for mashbak.org (cutover, `docs/specs/08-cutover-migration.md`).

### M5 channels and Mashbakni
`deploy/deploy.sh` wires each external channel only when its secret exists; without it the app simulates the channel (logged in the delivery log, never sent). Create secret values from the provider console and pipe them in (`gcloud secrets create <name> --data-file=-`); never print or paste them.

| Channel | Secrets (`mashbak-<env>-...`) | Plain env | Notes |
|---|---|---|---|
| WhatsApp (Meta Cloud API) | `whatsapp-token` (system user, `whatsapp_business_messaging` + `whatsapp_business_management`), `whatsapp-app-secret`, `whatsapp-verify-token` (random) | `WHATSAPP_PHONE_NUMBER_ID` set by the script: staging 1052308371306414 (Meta test number), production 1176186188912998 (D18); `WHATSAPP_PHONE_NUMBER_ID=<id>` in the deploying shell overrides it (a new number id after Coexistence), and `WHATSAPP_PAUSED=1` deploys without a sending number so members get those messages by email (D89) | Webhook: callback `<service URL>/api/webhooks/whatsapp`, field `messages`; the route skips the staging gate and answers 404 until the app secret exists. Submit the 12 `mashbak_*` templates (Utility; ar, en, he) on both WABAs. Staging sends only to `SEND_ALLOWLIST`. `deploy/add-whatsapp-secrets.sh staging|prod` stores the three secrets from hidden prompts (or `prod --from staging` copies them) and checks the token against the environment's phone number. On 11 Nov 2026 Mostafa submitted 26 templates on the production WABA (7 in ar, en, he; the 4 event templates and `broadcast` in Arabic only; `event_promoted` and `broadcast` as Marketing): for those five set the template language to `ar` in the admin |
| WhatsApp through Dualhook (Coexistence, PLAN D90) | `dualhook-key` (the `dh_live_` key from the Dualhook dashboard, scoped to the Mashbak connection; created by Mostafa or Mohammad with a hidden prompt: `read -rs V && printf %s "$V" \| gcloud secrets create mashbak-prod-dualhook-key --project mashbak-514315 --data-file=- && unset V`, then `gcloud secrets add-iam-policy-binding mashbak-prod-dualhook-key --project mashbak-514315 --member serviceAccount:mashbak-run-prod@mashbak-514315.iam.gserviceaccount.com --role roles/secretmanager.secretAccessor`) | `WHATSAPP_VIA=dualhook WHATSAPP_PHONE_NUMBER_ID=<new id> deploy/deploy.sh production`: sends and the template list go to `api.dualhook.com` (Graph v25.0 paths) with that key; the Meta token secret stays for a switch back | The number stays in the WhatsApp Business app on the phone (open it at least every 14 days). Dualhook's Webhook Override signs with Dualhook's app secret, which our signature check rejects (silent 401); so member replies and STOP use `/api/webhooks/whatsapp/<path key>` instead: secret `whatsapp-webhook-path-key` (48 random characters, `deploy/create-env-secrets.sh`), checked in constant time, then only `messages` events for our WABA and phone number id are handled (`webhook-dualhook.ts`). Set Dualhook's webhook URL to that address only after a deploy that has the secret. Templates: the Coexistence signup made a new WABA (1128909846160343, portfolio mashbak_co.impact 1315733755741551, number id 1416409604893104); copy the approved templates with `scripts/copy-wa-templates.mjs` |
| Google Calendar invites (PLAN D85) | `gcal-client-id`, `gcal-client-secret` (OAuth client "Mashbak calendar", Web application, in mashbak-514315) | `GCAL_ACCOUNT` (default mashbak@co-impact.org.il) | Redirect URI `<SITE_URL>/api/admin/calendar/callback`; Google Calendar API enabled in the project. `deploy/add-gcal-secrets.sh prod` stores both from hidden prompts; after the deploy an admin connects the account from Admin > Events (signing in as that account; the refresh token is kept encrypted in the database). |
| SMS and phone verification (Twilio) | `twilio-auth-token` | `TWILIO_ACCOUNT_SID`, `TWILIO_MESSAGING_SERVICE_SID`, `TWILIO_VERIFY_SERVICE_SID` exported in the deploying shell; production defaults the account and the Verify service "Mashbak" in `deploy.sh` (12 Nov 2026, SMS only, Fraud Guard on, no messaging service yet). `TWILIO_VERIFY_CHANNELS` (default `sms`) must list only channels enabled on the Verify service, separated by `;` (a comma breaks `--set-env-vars`), for example `sms;whatsapp`; deploy.sh forwards it and the code form offers exactly those | Israel needs a registered alphanumeric sender for notification SMS (Verify sends codes on its own sender). Staging verifies and sends only to allow-listed numbers |
| Mashbakni (Anthropic API, D41) | `mashbak-$ENV-anthropic-api-key` (Anthropic Console key, Co-Impact workspace with a spend limit; accessor for `mashbak-run`) | `deploy.sh` adds `AI_PROVIDER=anthropic`, `ANTHROPIC_MODEL=claude-sonnet-5-5` when the secret exists (env.ts then prices cache reads at $0.10) | Takes precedence over `AI_LIVE`. Delete the secret (or its versions) and redeploy to switch back to Vertex or off. App cap `AI_MONTHLY_CAP_USD` 90 on production, 10 on staging (17 Nov, $100 in all) |
| Mashbakni (Claude on Vertex, D12) | none (Cloud Run service account with `roles/aiplatform.user`, granted 9 Nov) | `AI_LIVE=1 deploy/deploy.sh <env>` adds `GOOGLE_CLOUD_PROJECT`, `VERTEX_REGION=global`, `ANTHROPIC_MODEL=claude-sonnet-5-5` | Off by default: Google auto-denied Claude quota on 9 Nov 2026. Before `AI_LIVE=1`, check that a call works: `gcloud beta quotas preferences list --project mashbak-514315` shows a granted value, and a `rawPredict` on the global endpoint returns 200. App cap `AI_MONTHLY_CAP_USD` 90 on production, 10 on staging (17 Nov, $100 in all); GCP budget `mashbak-vertex-ai-monthly` (220 ILS) as backstop |

No new Scheduler jobs: `mashbak-<env>-outbox` (every minute) drives the WhatsApp bulk lane and the M5 cleanups.

## Deploy from GitHub (28 Nov 2026)

The live code's one home is github.com/mosti13-afk/mashbak_org (Mustafa, 28 Nov 2026). Every push to `main` runs CI
(typecheck, lint, unit, build, integration) and then `deploy/deploy.sh production` in GitHub Actions
(`.github/workflows/deploy.yml`), signed in to `mashbak-514315` without any stored key (Workload Identity Federation,
trusted only for this repository's `main`, that workflow file and the `production` environment).

- One-time setup, by a project owner in Cloud Shell: `bash deploy/setup-github-deploy.sh` (deployer account
  `mashbak-deployer`, its roles, the trust, repository variables `GCP_WIF_PROVIDER` and `GCP_DEPLOY_SA`). Until it runs,
  the Deploy job is skipped.
- The workflow copies the operator settings of the live service (`WHATSAPP_VIA`, `WHATSAPP_WABA_ID`,
  `WHATSAPP_PHONE_NUMBER_ID`, Twilio ids, `SITE_URL`, ...) into deploy.sh's environment (`scripts/live-env.mjs`), so a
  deploy keeps what the last hand deploy set. It stops before building when the live service holds a setting deploy.sh
  would drop.
- By hand: Actions, Deploy, Run workflow, branch `main`. `deploy/deploy.sh production` from Cloud Shell stays the
  fallback, run only from a clean clone of this repository's `main`. Deploying from any other copy of the code
  overwrites the live site with that copy.
