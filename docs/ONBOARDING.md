# Onboarding: a new machine, a new developer, a new Claude

For a developer (or Claude Code) starting on Mashbak V2 on another computer. Read this once; day-to-day rules are in `docs/WORKFLOW.md`.

## 1. Architecture at a glance

```
Browser (ar default RTL, en, he; phones first)
   │  HTTPS  (staging: basic auth gate in src/proxy.ts)
   ▼
Cloud Run service  mashbak-staging / mashbak        ◄── Cloud Scheduler: /api/cron/{outbox,reminders,digest,careers}
   Next.js 16 App Router, standalone Docker image       (Authorization: Bearer CRON_SECRET)
   ├─ src/app/[locale]/(site)   public site           ├─ src/server/actions   server actions (zod-validated)
   ├─ src/app/[locale]/app      member area           ├─ src/lib/data/pg      repository (SQL, RLS-aware)
   ├─ src/app/[locale]/admin    admin                 ├─ src/server/notify    notify(), outbox, digest, broadcast
   └─ src/app/api/*             uploads, media, cron  ├─ src/server/storage   GCS (signed URLs) / local disk
                                                       └─ src/server/careers   careers import (safe fetcher)
   │ unix socket (Cloud SQL connector)        │ IAM                  │ HTTPS
   ▼                                          ▼                      ▼
Cloud SQL Postgres 16  mashbak-pg      GCS mashbak-<env>-uploads   Microsoft Graph (email from info@mashbak.org),
 RLS: withViewer sets app.user_id      (private, V4 signed URLs)    Meta WhatsApp, Twilio SMS (simulated until M5),
 owner login (migrations, cron)                                     Vertex AI Claude (Mashbakni, M5)
 runtime login in group mashbak_app
```

- Auth is in the app: signed session cookie (jose), 6-digit email code, Google ID token, LinkedIn OIDC. No Supabase, Firebase or Vercel.
- Every member write goes through a Postgres security definer function or an RLS policy; screens never bypass RLS with the service pool.
- Every notification goes through `notify()`: in-app row plus `message_log` outbox rows; email is throttled (Exchange about 30 a minute).
- Deep dive: `docs/specs/01-architecture.md` (stack), `02-data-model.md` (schema, RLS), `03-auth.md`, `04-notifications.md`, `05-features.md`, `09-testing-qa.md`. Decisions with reasons: `docs/PLAN.md` section 6.

## 2. Install (macOS; Linux equivalents work)

| Tool | Why | Install |
|---|---|---|
| Node 22+ and npm | app, tests, scripts | `brew install node@22` |
| Docker Desktop | local Postgres (only container: `mashbak_db`) | docker.com |
| Google Cloud CLI | deploys, logs, Cloud SQL proxy | `brew install --cask google-cloud-sdk` |
| Cloud SQL Auth Proxy | psql to Cloud SQL (rare) | `gcloud components install cloud-sql-proxy` |
| GitHub CLI | PRs | `brew install gh`, then `gh auth login` |
| Claude Code | the agent | claude.com/claude-code (desktop app or CLI) |

## 3. Get the code running locally

```bash
git clone https://github.com/mohammad-sleiman315/mashbak.git && cd mashbak
npm ci
npx playwright install chromium webkit        # e2e browsers
cp .env.example .env.local                    # local DB URLs and DEMO_LOGIN=1 are prefilled
echo "SESSION_SECRET=$(openssl rand -base64 48)" >> .env.local   # the one value you must add
npm run db:up                                 # Docker Postgres on port 5444 (creates roles and databases)
npm run db:migrate && npm run db:seed         # schema, content and demo data
npm run dev                                   # http://localhost:3000 (redirects to /ar)
```
- Sign in locally with the demo buttons on `/ar/login` (`demo-member@mashbak.test`, `demo-admin@mashbak.test`). Email, WhatsApp and SMS are simulated locally (logged, never sent).
- The design handoff (screens, copy, reference source) is not in git: get `Mashbak-V2-Developer-Handoff.zip` from Mohammad and unzip it into `handoff/` (read-only, gitignored). Screens and reference code are needed for UI work.
- `npm run build:cli` bundles `scripts/db.ts` into `dist/db.mjs` (what the Cloud Run migrate job runs); you rarely need it locally.
- Cloud SQL from your machine (rare, read-only checks): `cloud-sql-proxy --gcloud-auth --port 5445 "mashbak-514315:europe-west1:mashbak-pg"`, then psql to `localhost:5445` with a password piped from Secret Manager (never pasted).
- Ports used: 3000 dev, 3100 Playwright app, 5444 local Postgres, 5445 Cloud SQL proxy. 5432, 5433 and 543xx belong to other projects on Mohammad's Mac.

## 4. Claude Code on this machine

- Open the repo folder in Claude Code. `CLAUDE.md` loads automatically and points to the other docs; keep it short (rules below).
- The browser pane uses `.claude/launch.json` (`mashbak-dev` runs `npm run dev` on 3000). Without the desktop app, use the Playwright MCP server for browser checks.
- Mohammad's personal Claude skills are not in this repo. Everything a session must follow is in `CLAUDE.md` and `docs/WORKFLOW.md`; the bundled `/code-review` command is available in every Claude Code install.
- Claude never signs in with real accounts, never handles live secrets in chat, and never touches `matchbak*` resources (`docs/ENVIRONMENTS.md`).

## 5. Deploy

Staging is the review environment; production is created at M6. One script does everything, and it begins with the machine checks:

```bash
deploy/deploy.sh staging
```

What happens, in order:
1. **Preflight** (`deploy/preflight.sh`, also runnable alone):
   1. Is the Google Cloud CLI installed? If not it stops and prints the install command.
   2. Is there an active, working sign-in? If not it runs `gcloud auth login`, which opens the browser: sign in with the Google account that has access, then return to the terminal.
   3. Can that account open project `mashbak-514315` and list Cloud Run services? If not, ask Mohammad for access (roles below).
   4. Production only: you must be on a clean `main` equal to `origin/main`.
2. **Build**: Cloud Build builds the Docker image and pushes it to Artifact Registry (`mashbak/app:<commit>-<time>`, `-dirty` when uncommitted changes exist).
3. **Migrate**: Cloud Run job `<service>-migrate` applies new files in `db/migrations` (forward-only), plus content and demo seeds on staging (insert-if-missing).
4. **Deploy**: new Cloud Run revision with env vars and Secret Manager secrets (never printed).
5. **Smoke test**: health, Arabic RTL, English LTR, staging gate, noindex. Retries while IAM propagates.
6. **After a staging deploy**: open the key pages on staging at 390 and 1440 px (basic auth: `gcloud secrets versions access latest --secret mashbak-staging-basic-auth --project mashbak-514315`, never paste it anywhere) before telling Mostafa a milestone is ready.

Access a second developer needs (ask Mohammad; prefer the narrowest roles):
- Build: Cloud Build Editor, Service Usage Consumer, Storage Object Admin on the `gs://mashbak-514315_cloudbuild` bucket only, Service Account User on the Cloud Build service account, Artifact Registry Writer on the `mashbak` repository.
- Deploy: Cloud Run Admin, Service Account User on `mashbak-run` (staging) and `mashbak-run-prod` (production, security review 11 Nov; `deploy/README.md` "Production service account").
- Secrets: Secret Manager Viewer (the script checks which secrets exist) plus Secret Manager Secret Accessor on `mashbak-staging-basic-auth` only (the smoke test and the staging gate need it). Every other value is read by Cloud Run, not by you.
- Debugging: Logs Viewer, and Cloud SQL Client for the proxy.
- Test a new role set with that developer's account running `deploy/preflight.sh staging`, then one staging deploy, before relying on it.

Rollback, logs, one-time infrastructure and Scheduler jobs: `deploy/README.md`.

## 6. Where to read next

| Topic | File |
|---|---|
| How we work: branches, tests, browser checks, code review | `docs/WORKFLOW.md` |
| Product rules that must not drift (names, copy, tokens, rotation, referrals, events, notifications, mobile) | `docs/DOMAIN-RULES.md` |
| Environments, GCP resources, external systems, people | `docs/ENVIRONMENTS.md` |
| Plan, milestones, decisions log | `docs/PLAN.md`, `docs/plans/M<n>.md` |
| Copy changes for Mostafa's reviewers | `docs/COPY-CHANGES.md` |
