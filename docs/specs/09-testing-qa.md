# 09 Testing and acceptance

Status: draft 2026-11-08; updated 2026-11-09 for M5. Tests never run against production. Channels are simulated or replaced by test drivers; Claude is faked or stubbed (never called) except in a manual evaluation run once Vertex quota exists.

## Test doubles (M5)
- Channel drivers: `__setDriversForTest({ whatsapp, sms, verify })` in `src/server/notify/providers/select.ts` swaps the Meta, Twilio SMS and Twilio Verify drivers for stubs; it throws unless `APP_ENV=test`; `undefined` restores the defaults. Without credentials every channel is simulated anyway, so e2e needs no stubs. The Meta and Twilio drivers also take a `fetchImpl` for unit tests.
- AI client: `__setAiClientForTest(client)` in `src/server/ai/client.ts` replaces the Vertex or Anthropic client with a stub that has the SDK's `messages.create` and `messages.stream` shape, so the real call path (budget, refusal handling, structured output, link filter) runs without network; it throws unless `APP_ENV=test`.
- `AI_FAKE=1`: the fake driver (`src/server/ai/fake.ts`), honoured only when `APP_ENV` is test or local: a canned reply per locale in 5 streamed chunks with one allowed and one unknown member link. Playwright's `E2E_ENV` sets `AI_FAKE=1` and `AI_MONTHLY_CAP_USD=50`; `.env.example` sets it for local development.
- Per-agent databases: integration runs use `mashbak_test`, or `MASHBAK_TEST_DB=mashbak_test_<name>` (pattern enforced in `tests/integration/env.ts`) so parallel agents do not reset each other's data; e2e uses `mashbak_e2e` behind one lock: `mkdir .e2e-lock && { npx playwright test ...; rmdir .e2e-lock; }` (`docs/WORKFLOW.md`).

## Layers
### Unit (Vitest)
- `insiders.ts`: same order for the same viewer, context and day; different across viewers, contexts and days; viewer and members not open to referrals excluded; an insider with many pending requests sinks on average (statistical test over seeds); signals.
- `match.ts`: each scoring rule, reason selection (at most two), ranking.
- Notification routing: categories x channels x master switches x verified phone x template toggles; account templates ignore category prefs.
- Template rendering: all templates in 3 languages render with sample variables; unknown variables fail.
- zod schemas: application (18+ from date of birth, phone, required consent), profile, job, event, settings sections.
- Careers adapters on recorded fixtures (one per platform), Israel filter, management heuristic.
- Formatting: dates in Asia/Jerusalem across daylight-saving changes, Western digits.
- M5 (`tests/unit/`): `phone` (E.164 parsing), `meta-driver` and `twilio-driver` (request shape, error classes, network outcomes), `wa-params`, `webhook-meta` (signature, opt-out words), `notify-routing` (channel matrix with `smsAllowed`; no WhatsApp for `ask_reply` or an invalid phone), `verify-schema`, `ai-client` (provider selection, fake only in test and local, fallback middleware, test hook guard), `ai-cost`, `ai-links` (link filter), `ai-markdown`, `ai-prompt`, `ai-schemas`, `profile-guard` (`inventedNumbers`), `pwa-manifest`, `offline-page`, `proxy` (webhook path skips the staging gate).
- Copy rules (CL-16): message files and templates have identical keys in ar, en, he; no U+2013 or U+2014 anywhere in copy; no "משבכ"; no `#F0AB5D` in styles.

### Integration (Vitest + real Postgres 16 in Docker)
- Migrations apply from empty; seeds idempotent.
- Authorization matrix: anonymous, applicant, member A, member B, suspended member, admin x every table (select, insert, update, delete) through `withViewer`, asserting RLS outcomes; service pool bypass only where intended.
- SQL functions: `register_for_event` under concurrent registrations (capacity never exceeded, waitlist order), `cancel_registration` promotion and deadline, referral state machine (`respond_referral`, `withdraw_referral`, `referral_outcome`), one open referral per job, connection cooldown and spam threshold, `connection_phone` visibility, `protect_phone_verified`, `can_sign_in`, duplicate pending application, first sign-in profile creation from an approved application.
- Repo methods behave like the reference implementation for the same seed.
- M5 (`tests/integration/`): `notify-m5` (WhatsApp and SMS rows real or simulated by configuration and allow-list, payload, SMS only for Twilio-verified members, `sendTestMessage`), `outbox-channels` (retry rules per channel, unknown outcome final for WhatsApp and SMS, send-time re-check), `outbox-bulk-whatsapp` (lease, per-minute budget, night hold), `phone-verify` and `verify-actions` (limits, nonce, attempts, expiry, simulated and Twilio paths), `whatsapp-webhook` (order of checks, dedupe, monotonic status, STOP), `admin-test-send`, `rls-m5` (service-only tables, `ai_calls` admin read, `assistant_members`), `ai-budget` (reservations, daily limits, cap under concurrency), `assistant-members` (opt-out excluded, ranking), `mashbakni-routes` (guards, limit header, streaming, refusal, writer fallback); `migrations` and `cron-outbox` updated for 0005 and the new cron result shape.

### End-to-end (Playwright)
Projects: Chromium desktop 1440, Chromium mobile 390, WebKit mobile 390 (iPhone users). Key flows run in ar; smoke in en and he.
1. Apply: three steps, validation errors, under-18 error, duplicate error, confirmation screen.
2. Admin approves, applicant signs in with a code, profile created, Home shows the completion banner.
3. Pending applicant and not-found email states on login.
4. Referral: member A requests via insider B; B accepts in Activity; A sees status and reports "interview"; both see notifications; withdraw path; decline path.
5. Chat request: A requests, B accepts, WhatsApp button visible to A only when B shares the phone.
6. Events: capacity 1; A registers, B waitlisted, A cancels, B promoted and notified; cancel after the deadline refused; QR ticket shown; admin check-in by code.
7. Asks and offers: create, reply, author notified, close.
8. Notification settings: toggles saved; SMS disabled until the phone is verified (simulated code). `phone-verify.spec.ts`.
9. Profile writer: suggestion shown, fields change only after "Use this suggestion", nothing saved until Save. `profile-writer.spec.ts`; referral draft card in `referral-draft.spec.ts`.
10. Mashbakni (`AI_FAKE` stream): streaming text, links to existing items only (the unknown member link arrives as plain text), character states change, limit message. `mashbakni.spec.ts`.
11. Admin content edit (FAQ, program, settings) appears on the public site.
12. Language switch keeps the path; `dir` correct; switcher absent from top bars.
13. Admin channels (`admin-channels.spec.ts`): channel cards, AI usage card, test send on email, WhatsApp and SMS, delivery log with a WhatsApp row.
14. PWA (`pwa.spec.ts`, Chromium only; skipped on Playwright WebKit): manifest, service worker, offline page, install row.

### Layout, accessibility, performance
- Overflow (CL-17): for every route and widths 360, 390, 768, 1024, 1440, assert `scrollWidth <= innerWidth`.
- axe (`@axe-core/playwright`) on every public page and key member and admin pages: no serious or critical violations.
- `acceptance.spec.ts` (M6) sweeps every public, member and admin route in ar, en and he: overflow at the five widths, axe at 390 and 1440, and no error status or unexpected redirect. Desktop project only (it sets its own viewports). Add new routes to its lists.
- Keyboard-only run of application and sign-in; reduced-motion emulation (hero shows its final frame, Mashbakni static).
- Lighthouse mobile on staging landing: LCP under 2.5 s (4G profile, applied throttling `--throttling-method=devtools`, D42). Measure against staging, not localhost: on localhost every request finishes before the first paint, and Lighthouse's simulated throttling then counts all of them (JS, fonts, images) into LCP. `--throttling-method=devtools` gives a realistic local figure.
- Security checks: member blocked from `/admin`; suspended member cannot sign in; another member's CV URL not obtainable; cron routes return 401 without the secret; honeypot submissions dropped; rate limits return the right errors; security headers present.

## Visual review
Not pixel diffs: per milestone, Playwright captures each screen in the same viewport as the handoff screens (1440 desktop, 390 mobile) in ar, plus en and he for key pages, and puts them next to the handoff images for Mostafa's review.

## Acceptance checklist mapping (spec section 12)
| Id | Checklist item | Covered by |
|---|---|---|
| CL-1 | Every screen reproduced desktop and mobile in Arabic, checked in English and Hebrew | Visual review per milestone |
| CL-2 | Landing has exactly 8 sections; hero follows the timeline; reduced motion shows the final frame | e2e + visual review |
| CL-3 | Mashbakni in one navigation place per device; five states animate | e2e (count entries per viewport) + visual review |
| CL-4 | Public site: the one-letter language switch in the header, none in the footer or mobile menu (replaced "not in the top bar", Mostafa, 10 and 11 Nov 2026) | e2e 12 |
| CL-5 | Application: 3 steps, 18+, duplicate check, opt-ins saved, confirmation | e2e 1, integration |
| CL-6 | Sign in: email code, Google, LinkedIn; approved-only; pending state | e2e 2, 3; Google and LinkedIn manual on staging |
| CL-7 | Company pages, careers import per platform, Israel filter | unit fixtures, manual sync on staging |
| CL-8 | Rotation stable per day per member, changes daily, busy insiders sink | unit |
| CL-9 | Referral send, accept, decline, withdraw, outcome; notifications to both sides | e2e 4, integration |
| CL-10 | Asks and offers with replies; chat requests and WhatsApp after acceptance | e2e 5, 7 |
| CL-11 | Events: register, waitlist, promotion, cancel deadline, QR check-in, reminders | e2e 6, integration, cron unit test |
| CL-12 | Preferences per category and channel respected; SMS only after verification; simulated mode logs | unit routing, e2e 8 |
| CL-13 | Mashbakni recommends only existing data, replies in the member's language, streams | e2e 10, manual eval set (15 questions x 3 languages) |
| CL-14 | Profile writer fills fields only on confirmation | e2e 9 |
| CL-15 | Admin modules work; template overrides; delivery log previews | e2e 11, manual admin pass |
| CL-16 | No long dashes in any copy; Hebrew spelling משבק | unit copy rules |
| CL-17 | No horizontal overflow at 360, 390, 768, 1024, 1440 | overflow suite |

## Definition of done per feature
Acceptance tests green; screens reviewed in 3 locales against the handoff; no new axe violations; copy only from message files; docs updated when behaviour or setup changes.
