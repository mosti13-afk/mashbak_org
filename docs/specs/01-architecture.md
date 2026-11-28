# 01 Architecture

Status: updated 2026-11-08 with Mohammad's decisions (PLAN D1, D6, D11 to D14); updated 2026-11-09 for what M5 built (channels, webhook, AI, PWA; `docs/plans/M5.md`). Product behaviour: Mostafa's spec. This file: how we build and run it.
Placement: GCP project `mashbak-514315` (Mashbak's own project, D43), region `europe-west1`. GCP resources only; every Mashbak resource is named `mashbak-*` and nothing named `matchbak*` is touched.

## System
```
Browser (PWA) ──HTTPS──> Cloud Run: Next.js (standalone)
                            ├── Cloud SQL Postgres 16 (private IP or connector)
                            ├── GCS: uploads bucket (private, signed URLs), public bucket (video)
                            ├── Microsoft 365 via Graph (email) · Meta WhatsApp Cloud API (WhatsApp) · Twilio (SMS, Verify)
                            ├── Vertex AI global endpoint: Claude Sonnet 5.5 (Mashbakni), same GCP project
                            └── Careers sites (Workday, Greenhouse, Lever, SmartRecruiters, Ashby, Comeet, JSON-LD)
Cloud Scheduler ──Bearer CRON_SECRET──> /api/cron/{reminders,careers,digest,outbox}
Meta ──X-Hub-Signature-256──> /api/webhooks/whatsapp (delivery statuses, STOP replies; exempt from the staging gate)
Secret Manager (mashbak-*) · Cloud Logging/Monitoring (uptime, 5xx, error logs) · Artifact Registry
```

## Repository layout (target)
```
src/app/[locale]/(site)/...        public pages (/, about, our_programs, events, faq, contact, application, policy, accessibility)
src/app/[locale]/login/            sign in
src/app/[locale]/app/...           member area
src/app/[locale]/admin/...         admin area
src/app/api/mashbakni/{,pitch,profile}/route.ts
src/app/api/jobs/preview/route.ts
src/app/api/cron/{reminders,careers,digest,outbox}/route.ts
src/app/api/webhooks/whatsapp/route.ts   Meta subscription check (GET) and signed events (POST)
src/app/manifest.ts, src/app/offline.html/route.ts, public/sw.js, src/components/pwa.tsx   PWA
src/app/api/health/route.ts        DB ping for uptime checks
src/app/api/a/route.ts             cookieless analytics beacon (page path, locale, referrer host; no IP or cookie stored)
src/app/auth/callback/route.ts     LinkedIn OIDC callback (path kept from the reference)
src/lib/data/                      repo.ts (interface ported from the reference), index.ts (`repo`), pg/*.ts (implementation by area)
src/lib/session.ts                 getViewer, requireMember, requireAdmin (reference-compatible path)
src/app/actions.ts                 server actions (reference-compatible path, split by area when it grows)
src/server/                        server-only infrastructure
  db/        config.ts (connection settings, shared with the CLI), index.ts (pools, withViewer, withService)
  auth/      token.ts (jose, also used by proxy.ts), session.ts, codes.ts, gate.ts, rate-limit.ts, google.ts, linkedin.ts
  seed/      content.ts, demo.ts, data/*.json
  notify/    index.ts (notify, channelStatus, sendTestMessage), templates.ts, render.ts, rules.ts (smsAllowed), outbox.ts, bulk.ts,
             email.ts, whatsapp-templates.ts (META_TEMPLATES, waParam), verify.ts (phone verification), webhook.ts (Meta events),
             providers/{types,select,meta,twilio,simulated,http}.ts
  careers/   adapters/*.ts, sync.ts
  ai/        client.ts, budget.ts, prompt.ts, links.ts, chat.ts, pitch.ts, profile.ts, once.ts, http.ts, fake.ts
  storage/   gcs.ts (signed upload and read URLs)
src/lib/                           shared and pure: insiders.ts, match.ts, format.ts, types.ts, schemas/*.ts
src/i18n/                          config.ts, messages/{landing,public-site,member-area,app-dictionary,app-shell-navigation}.json
src/components/{ui,site,app,admin,shell}/
db/migrations/NNNN_name.sql        forward-only
db/bootstrap/local-init.sql       local roles and databases (Docker)
scripts/db.ts                      database CLI: migrate [--seed content,demo], seed, reset; bundled to dist/db.mjs for the Cloud Run job
deploy/deploy.sh, deploy/sql/bootstrap-env.sql, Dockerfile, cloudbuild.yaml
tests/{unit,integration,e2e}/
docs/
```

## Request flow
1. `proxy.ts` (Next 16 name for middleware; `middleware.ts` on older versions): locale prefix redirect, `mb_locale` cookie, fast redirect of `/app` and `/admin` to login when no session cookie. No authorization decisions here.
2. Layouts call `requireMember` or `requireAdmin` (session check plus profile status).
3. Server components read through `repo` with the viewer; server actions validate with zod, call `repo`, enqueue notifications, `revalidatePath` or `revalidateTag`.
4. Route handlers (`/api/*`) check session, Origin and rate limits; cron routes check the bearer secret; the WhatsApp webhook checks Meta's signature.

## Channel providers (M5)
`src/server/notify/providers/`: one driver interface per channel (`types.ts`: `WhatsAppDriver`, `SmsDriver`, `SendOutcome` = sent, throttled, retry, failed or unknown). Drivers never throw; Meta and Twilio are called with `fetch` on fixed hosts (no SSRF surface).
- `select.ts` picks by configuration: `whatsappDriver()` is Meta (`meta.ts`) when `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are set; `smsDriver()` is Twilio (`twilio.ts`) when the account SID, auth token and a Messaging Service SID or `TWILIO_SMS_FROM` are set; `verifyProvider()` is Twilio Verify when `TWILIO_VERIFY_SERVICE_SID` is also set. Otherwise the simulated twins (`simulated.ts`). No Twilio WhatsApp.
- Per recipient, `whatsappMode`, `smsMode` and `verifyMode` are `real` only when configured AND (production OR the phone is on `SEND_ALLOWLIST`, compared after `toE164`); everything else is recorded as `simulated` without calling a driver.
- `http.ts` shares the error handling: a fetch that failed before the request left is `retry`, a timeout or reset after it left is `unknown`; provider messages are cut and digit runs of 7 or more are masked.
- `__setDriversForTest()` swaps drivers in `APP_ENV=test` only.

## WhatsApp webhook (M5)
`/api/webhooks/whatsapp` (`route.ts` plus `src/server/notify/webhook.ts`). GET answers Meta's subscription check (`WHATSAPP_VERIFY_TOKEN`, constant time; 404 when unset). POST: 404 without `WHATSAPP_APP_SECRET`, 413 over 256 KB, 401 for invalid UTF-8 or a bad `X-Hub-Signature-256`, then JSON; 200 for everything after a valid signature (also shapes we ignore), 500 only on a database error so Meta retries. It applies delivery statuses and opt-out replies (`04-notifications.md`). `src/proxy.ts` skips the staging gate for `/api/webhooks/`.

## AI modules (M5, `src/server/ai/`)
| File | Role |
|---|---|
| `client.ts` | `aiMode()`: `fake` (`AI_FAKE=1` in test or local), `on` (the selected provider is configured), else `off`. `aiClient()` is a lazy singleton behind an `AiClient` interface. `AI_PROVIDER=vertex` (default): `AnthropicVertex` with `GOOGLE_CLOUD_PROJECT` and `VERTEX_REGION`, ADC auth. `AI_PROVIDER=anthropic`: the Anthropic API with `ANTHROPIC_API_KEY`; built and tested but off by decision. Refusal fallback middleware only when `ANTHROPIC_FALLBACK_MODEL` is set. `__setAiClientForTest()` in `APP_ENV=test` only |
| `budget.ts` | reserve then settle in `ai_calls`, daily limits, monthly cap, cost from `AI_PRICES`, `aiStatus()` for the admin card |
| `prompt.ts` | the grounded system prompt: a cached stable block and a member block, plus the allowed links |
| `links.ts` | single-pass link filter on the streamed answer |
| `chat.ts` | `POST /api/mashbakni` after the guards: reserve, build context, stream through the link filter, settle |
| `pitch.ts`, `profile.ts`, `once.ts` | referral draft and profile writer: one-shot calls with a 20 s cap and a template fallback |
| `http.ts` | shared route guards (same origin, active member, 64 KB body, zod) and call logging (no content) |
| `fake.ts` | the fake driver: a canned reply per locale, streamed in 5 chunks, with one allowed and one unknown member link |

Details in `07-integrations.md`.

## PWA (M5)
- `src/app/manifest.ts`: one manifest for all locales (strings from `pwa.json`), `start_url` `/app?source=pwa` (the proxy adds the locale), icons from `public/icons`.
- `public/sw.js`: navigations network first and never cached, with `/offline.html` as the fallback; `/_next/static/`, fonts and images cache first (at most 200 entries); never `/api/*`, non-GET or other origins; a versioned cache name, old caches dropped on activate. `next.config.ts` serves `/sw.js` with `no-cache`.
- `src/app/offline.html/route.ts`: a static page in the three languages from `pwa.json`, precached by the worker; the proxy matcher skips it.
- `src/components/pwa.tsx`: `ServiceWorker` registers `/sw.js` in production builds only (staging, production, the e2e build); `InstallRow` on the account page shows the native prompt on Chrome or the iOS hint.

## Data access
- Two pools: `app` (the environment's runtime login, a member of group role `mashbak_app`, subject to RLS) and `service` (the environment's owner login, bypasses RLS; used by auth internals, cron, notifications, careers sync, seeds).
- `withViewer(viewerId | null, fn)`: runs `fn` in a transaction that starts with `select set_config('app.user_id', $1, true)` (transaction-local, so the identity can never leak to another request through a pooled connection). Content reads run as anonymous and read no cookies; member and admin reads use the viewer. `withService(fn)` runs on the owner pool. Details in `02-data-model.md`.
- Module paths follow the reference (`@/lib/data`, `@/lib/session`, `@/i18n/*`, `@/components/*`, `@/app/actions`) so screen ports stay close to copies (M1 plan decision 1).
- The browser never talks to the database or storage directly.

## Caching
- Public pages: static rendering with tag-based revalidation (`content:settings`, `content:programs`, `content:faqs`, `content:reviews`, `content:events`); admin saves call `revalidateTag`.
- Member and admin pages: dynamic, `noindex`.

## Environments
| Env | URL | Database | Channels |
|---|---|---|---|
| local | localhost:3000 | Docker Postgres | simulated |
| staging | Cloud Run service `mashbak-staging` on its run.app URL (later staging.mashbak.org), app-level basic auth + noindex | `mashbak-pg`, database `mashbak_staging` | simulated by default; real sends only to an allow-list |
| production | Cloud Run service `mashbak` on mashbak.org (www redirects to apex) | `mashbak-pg`, database `mashbak` | real |

Decided (D11): a separate Cloud SQL instance `mashbak-pg` (PostgreSQL 16, smallest tier, europe-west1) with two databases and separate users; not shared with `matchbak-pg`. Cloud Run min instances 0 for both services (D14, Q9 B).

## Configuration (env vars, secrets in Secret Manager)
Source of truth: `src/lib/env.ts` (plain values with defaults) and `.env.example`. Secrets are read where used (`process.env.X`), never exported from `env.ts` and never in `NEXT_PUBLIC_*`. `deploy/deploy.sh` wires each channel only when its secret exists in Secret Manager; without it the app simulates the channel.

| Var | Kind | Purpose |
|---|---|---|
| `APP_ENV` | plain | local, test, staging, production (guards demo login, test codes, fakes, real sends) |
| `SITE_URL` | plain | public base URL for links and QR tickets |
| `DATABASE_URL`, `DATABASE_URL_SERVICE` (local) or `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_OWNER_USER`, `DB_POOL_MAX`, `DB_SERVICE_POOL_MAX` | plain | app role, owner role, pool sizes |
| `DB_PASSWORD`, `DB_OWNER_PASSWORD` | secret | database passwords (Cloud Run) |
| `SESSION_SECRET` | secret | jose HS256 key for the session cookie; also derives the login-code pepper and the simulated phone-code key |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | secret | stable server action ids across instances |
| `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` | secret | email through Microsoft Graph (D17) |
| `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_BULK_PER_MINUTE` (25), `EMAIL_LIST_UNSUBSCRIBE_HEADER` | plain | sender, bulk email rate, List-Unsubscribe headers |
| `ADMIN_EMAILS`, `ADMIN_LOCALE` | plain | admin alerts (Q17) |
| `GOOGLE_CLIENT_ID` | plain | Google sign-in (ID token audience) |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | plain, secret | LinkedIn OIDC |
| `WHATSAPP_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | secret | Meta Cloud API token; webhook signature key (empty = webhook 404); subscription check token |
| `WHATSAPP_PHONE_NUMBER_ID` | plain | sender number (staging: Meta's test number, D18) |
| `WHATSAPP_API_VERSION` | plain | Graph API version, default `v27.0` |
| `WHATSAPP_BULK_PER_MINUTE` | plain | real bulk WhatsApp sends per minute, default 60 |
| `TWILIO_AUTH_TOKEN` | secret | Twilio |
| `TWILIO_ACCOUNT_SID`, `TWILIO_MESSAGING_SERVICE_SID`, `TWILIO_SMS_FROM`, `TWILIO_VERIFY_SERVICE_SID` | plain | Twilio account, SMS sender, Verify service (empty = simulated verification) |
| `AI_PROVIDER` | plain | `vertex` (default) or `anthropic` (dormant) |
| `GOOGLE_CLOUD_PROJECT`, `VERTEX_REGION`, `ANTHROPIC_MODEL` | plain | Vertex project (empty = AI off), region default `global`, model default `claude-sonnet-5-5`; auth by the Cloud Run service account (Vertex AI User). Deploy sets them only with `AI_LIVE=1` |
| `ANTHROPIC_API_KEY` | secret | only read when `AI_PROVIDER=anthropic`; not deployed |
| `ANTHROPIC_FALLBACK_MODEL` | plain | refusal fallback model, empty = none |
| `AI_MONTHLY_CAP_USD` | plain | app-enforced monthly AI budget, default 50 (Q21) |
| `AI_PRICE_IN`, `AI_PRICE_OUT`, `AI_PRICE_CACHE_READ`, `AI_PRICE_CACHE_WRITE` | plain | USD per million tokens, defaults 2, 10, 0.20, 2.50 (Vertex global prices; regional endpoints cost 10% more) |
| `AI_FAKE` | plain | test and local only: `1` = fake AI driver |
| `STAGING_BASIC_AUTH` | secret | staging only: `user:password` for the app-level gate |
| `CRON_SECRET` | secret | bearer token for cron routes |
| `UPLOADS_BUCKET`, `UPLOADS_DIR` | plain | private uploads bucket (empty = local driver under `UPLOADS_DIR`) |
| `SEND_ALLOWLIST` | plain | staging only: emails and phones (E.164 after normalising) that may receive real messages |
| `DEMO_LOGIN` | plain | non-production only: demo sign-in buttons |
| `E2E_FIXED_CODE`, `CAREERS_FIXTURES` | plain | test environments only |

## Scheduled jobs (Cloud Scheduler, time zone Asia/Jerusalem)
| Job | Schedule | Route |
|---|---|---|
| Event reminders | every 15 min | `GET /api/cron/reminders` |
| Notification retries, bulk email and WhatsApp lanes, M5 cleanups | every minute | `GET /api/cron/outbox` |
| Careers import | daily 03:00 | `GET /api/cron/careers` |
| Weekly digest | Sunday 09:00 (Q33) | `GET /api/cron/digest` |
| Job expiry (`JOB_AUTO_EXPIRE_DAYS`, 60) | daily 03:30 | part of `/api/cron/careers` or its own route |

## Deploy and rollback
`deploy/deploy.sh <staging|production>`: Cloud Build image to Artifact Registry, run the migrate Cloud Run job, deploy the service revision, smoke test (`/api/health`, `/ar`, `/en/login`), print the revision. Rollback: shift traffic to the previous revision (`gcloud run services update-traffic --to-revisions=<prev>=100`). Migrations are forward-only and backwards compatible (expand, migrate, contract) so a rollback never needs a down migration.

## Security baseline
- Headers: HSTS, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, a CSP limited to self plus the storage and Google sign-in origins, `Permissions-Policy` allowing the camera only on the admin check-in page.
- Rate limits (Postgres-backed counters; per-IP limits count the last `X-Forwarded-For` entry, IPv6 by its /64, and run first; rows older than 31 days and login codes a day past expiry are deleted by the outbox cron; mail from the public forms has an overall cap of 200 a day for applications and for contact alerts, past which submissions are stored without mail): code requests per email (3 per 15 minutes, 10 per day) and per IP, code attempts, application and contact submits per IP, connection requests (spam threshold setting), referral requests, job-link previews, phone verification starts (3 per member per hour, 5 per phone per day), admin test sends (10 per admin per hour). AI calls per member per day (chat 30, draft 10, writer 10) are counted in `ai_calls`, not `rate_limits`.
- Honeypot fields on application and contact forms; zod on every input; React escaping; Mashbakni markdown rendered with an allow-list (internal links only).
- Signed URLs with short lifetimes; CVs readable only by the owner, the insider of a referral that carries it while the request is open or accepted, and admins.
- WhatsApp webhook: raw-body HMAC (`X-Hub-Signature-256`) with a constant-time compare, 256 KB cap, bounded loops, idempotency table.
- Admin actions written to `audit_log` (also `phone.verify` and `whatsapp.optout`).
- Secrets only in Secret Manager; nothing secret in `NEXT_PUBLIC_*`.

## Observability and backups
- JSON logs with severity to Cloud Logging; alert on ERROR rate, 5xx rate, uptime failures (`/ar`, `/api/health`), cron job failures, Cloud SQL storage and CPU; budget alerts on the billing account.
- Cloud SQL automated daily backups and point-in-time recovery (7 days); restore drill before launch and every quarter; object versioning on the uploads bucket.

## Performance
Server rendering by default; fonts self-hosted with `font-display: swap` and unicode ranges; `next/image` with lazy loading; intro video loads only on click (poster first); hero animation with CSS transforms and opacity, paused off screen; target landing LCP under 2.5 s on 4G.
