# 07 Integrations: WhatsApp and SMS providers, Mashbakni (AI), careers import, job links

Status: draft 2026-11-08; updated 2026-11-09 for what M5 built (`docs/plans/M5.md` decisions 1, 3, 10 to 16). Spec references: 3 (A1, A2, M3, D2), 7.3, 7.9, 7.10. Reference: `src/lib/mashbakni.ts`, `src/app/api/mashbakni/{route,pitch/route,profile/route}.ts`, `src/components/app/{Mashbakni,ProfileWriter,ReferralBox}.tsx`, `src/lib/careers/{index,sync}.ts`, `src/app/api/jobs/preview/route.ts`, `src/lib/match.ts`.

## Meta WhatsApp Cloud API (M5, `src/server/notify/providers/meta.ts`)
- One template message per call: `POST https://graph.facebook.com/<WHATSAPP_API_VERSION>/<WHATSAPP_PHONE_NUMBER_ID>/messages`, bearer `WHATSAPP_TOKEN`, `to` as digits without `+`, body parameters positional. Fixed host, `fetch`, timeout at most 20 s; never throws.
- Version pinned in env: `WHATSAPP_API_VERSION`, default `v27.0` (latest on 9 Nov 2026; its changes touch the Marketing API, not `/messages`). Moving to another version is an env change; fall back to `v26.0` if v27.0 misbehaves.
- Templates: only the 12 approved `mashbak_*` templates (`META_TEMPLATES`, `04-notifications.md`); no free-form messages, no replies to members.
- Error classes (`classifyMetaError`): throttled for HTTP 429 and codes 4, 80007, 130429, 131056 (honours `Retry-After`); failed (permanent) for 100, 131026, 131051, 190 (expired token), 132000 to 132015 (template errors) and any other 4xx; retry for 5xx. Network errors: retry when the request never left, unknown when it may have (final for WhatsApp). A 2xx is sent, with the `wamid` stored as `provider_message_id` for the webhook. Error texts are cut and digit runs of 7 or more masked.
- Webhook (delivery statuses, STOP): `04-notifications.md`. Staging uses Meta's test number (D18). Status: simulated at launch until Mohammad has the Meta app role, the token, app secret and webhook exist, and Meta approves the templates (M5 section 10).

## Twilio (M5, `src/server/notify/providers/twilio.ts`)
- SMS: Messages API on `api.twilio.com` with Basic auth, sender `TWILIO_MESSAGING_SERVICE_SID` (preferred; handles STOP) or `TWILIO_SMS_FROM`; body cut to 320 code points ("Mashbak: {subject}" plus the link). Throttled on 429 and 20429; failed on 21211, 21408, 21610 (unsubscribed), 21614, 60200, 60203 and other 4xx; retry on 5xx.
- Verify: `verify.twilio.com/v2/Services/<TWILIO_VERIFY_SERVICE_SID>`; start maps 429, 20429 and 60203 to `rate` and invalid-number codes to `invalid`; check maps `approved`, `pending` (wrong code), 404 or canceled or expired (`expired`), else `failed`. Used only in production or for allow-listed numbers on staging.
- No Twilio WhatsApp and no Twilio status callbacks in M5. Status: SMS and verification simulated at launch (Q19 A) until Co-Impact has a Twilio account.

## Claude for Mashbakni (decision D12, M5 decisions 10 to 16)
### Provider and client (`src/server/ai/client.ts`)
- Default `AI_PROVIDER=vertex`: `@anthropic-ai/vertex-sdk` `AnthropicVertex({ projectId: GOOGLE_CLOUD_PROJECT, region: VERTEX_REGION })`, region `global` (the global endpoint; regional endpoints such as `eu` cost 10% more and need the `AI_PRICE_*` values changed). Model `ANTHROPIC_MODEL`, default `claude-sonnet-5-5` (bare id). Auth: Application Default Credentials, i.e. the Cloud Run service account `mashbak-run` with `roles/aiplatform.user`; no key (local live AI only with `gcloud auth application-default login`; otherwise `AI_FAKE=1`). Streaming and prompt caching work on Vertex; billing is on the GCP bill at Google's Claude prices.
- `AI_PROVIDER=anthropic`: the Anthropic API directly with `ANTHROPIC_API_KEY` (secret). Built and unit-tested, **off by decision**: Mohammad chose to wait for Google rather than switch.
- `aiMode()`: `fake` (`AI_FAKE=1`, only honoured when `APP_ENV` is test or local), `on` (the selected provider is configured), `off`. Off: the chat shows the not-enabled state, draft and writer use their templates, the admin card shows off.
- Refusal fallback: `betaRefusalFallbackMiddleware` only when `ANTHROPIC_FALLBACK_MODEL` is set (empty at launch; server-side `fallbacks` do not exist on Vertex).
- Request rules for Sonnet 5.5: `thinking` omitted (adaptive; `disabled` is a 400); `output_config.effort` `low` for chat and draft, `medium` for the writer; no `temperature`, `top_p` or assistant prefill. Chat: `messages.stream`, `max_tokens` 4000, 90 s cap. Draft and writer: `messages.create`, `max_tokens` 1000, 20 s cap.
- Refusals: `stop_reason` is checked before content is read. `refusal` appends the localized `chat.refused` text (chat) or falls back to the template (draft, writer) and settles the call as `refused`; `max_tokens` and `model_context_window_exceeded` keep what streamed.
- Setup done 9 Nov 2026: Claude Sonnet 5.5 enabled in Model Garden (as Co-Impact (Mashbak), info@mashbak.org), Vertex AI User on `mashbak-run`, budget `mashbak-vertex-ai-monthly` (220 ILS; Vertex AI service only, so Claude billed through Marketplace may escape it). **The same day Google auto-denied the Claude quota** (every request, global and EU, any size). `deploy/deploy.sh` therefore sets `GOOGLE_CLOUD_PROJECT`, `VERTEX_REGION` and `ANTHROPIC_MODEL` only when run with `AI_LIVE=1`; without it Mashbakni is deployed off. The real call path has not run live yet.

### Model Garden commitments (what the use-case form promised, and where it lives)
- AI label: the chat shows "Mashbakni uses AI and can make mistakes" under the input at all times (`chat.disclaimer`); the prompt forbids claiming to be a person or staff.
- Opt-out: members with `ai_opt_out` never appear in the directory the model sees (`assistant_members`).
- No advice outside careers: the prompt refuses legal, medical, tax and financial (investment) advice.
- Daily limits per member: chat 30, draft 10, writer 10 (`AI_DAILY_LIMIT`), plus the monthly cap.
- Flagged calls visible to admins: refused and failed calls this month are counted on the admin AI card; their error codes stay in `ai_calls.error`.

### Budget and monthly cap (`budget.ts`, Q21)
- Every call reserves first in one service transaction under `pg_advisory_xact_lock(hashtext('ai:' || month))` (Asia/Jerusalem month): refused as `off`, `duplicate` (the client `requestId` exists), `daily` (member's calls of that kind today, failed ones not counted) or `cap` (settled cost plus open reservations plus this one above `AI_MONTHLY_CAP_USD`, default $50). Otherwise an `ai_calls` row `reserved` holds 0.06 USD (chat) or 0.02 USD (draft, writer).
- `finishAiCall` settles `done` or `refused` with tokens and `cost_usd`, or `failed` (no output; free for the day). Refusals count. Open reservations count at their reserved amount, so the overshoot is bounded by one reservation.
- Cost = tokens times `AI_PRICES` per million: input 2, output 10, cache read 0.20, cache write 2.50 USD (Vertex global prices for Sonnet 5.5, equal to Anthropic's).
- At the cap: chat answers `chat.paused`, draft and writer use templates, the admin card shows paused, one WARNING log line per day. The GCP budget alert is the backstop. Vertex has no hard spend limit.

### Mashbakni assistant (`POST /api/mashbakni`, `chat.ts`, `prompt.ts`, `links.ts`)
- Guards (`http.ts`): same origin (403), active member or admin (401), body at most 64 KB (413), zod schema (400): a `requestId`, the locale, 1 to 12 messages of at most 2,000 characters.
- A refused reservation answers 200 with the localized text and header `X-Mashbakni-Limit` (`off`, `daily`, `cap`, `duplicate`); the page disables the input.
- Prompt layout: two system blocks. Block 1, cached (`cache_control: ephemeral`): rules, programs, FAQ, up to 25 upcoming events (without the viewer's status), top 60 open jobs by insiders; it depends only on locale and content, so all members of a language share it. Block 2, not cached: the member's own profile (never phone or email), their event registrations, the member directory, today's date. Top-level `cache_control` caches the conversation turns.
- Directory: `assistant_members` read as the viewer (RLS), opted-out members and the viewer excluded, at most 250, ranked by matches of the conversation's **first** question (up to 12 terms of 3 or more letters) against company (weight 3), sector, city and headline, then accepted connections, then `last_seen_at`. Ranking by the first question keeps block 2 stable, so the turns stay cached (D8).
- Rules (ported from the reference): reply in the member's language; concise; recommend and link only items in the data; never reveal contact details; no legal, medical, tax or financial advice; never claim to be a person; no actions, only links and drafts; steer off-topic questions back.
- Link filter: every link written into the prompt goes into `allowedLinks`. The stream passes through a single-pass filter that holds at most 400 characters after `[` and rewrites `[label](href)` to `label` unless `href` is allowed; external links are always dropped. In the browser `MashbakniMarkdown` renders paragraphs, lists, bold and internal `/<locale>/` links only.
- Privacy: conversation content is never stored or logged (Q22 B); logs carry the call id, provider, tokens, cost, latency, stop reason and an error code. Chat history lives in the browser tab's `sessionStorage` (`mashbakni:<memberId>`), cleared by "New chat". The privacy policy names Google Cloud Vertex AI (Claude) as processor.
- UI: typing = listening, waiting = thinking, first token = answered; empty state greets the member by name with four starter questions.
- Fake driver (`fake.ts`, `AI_FAKE=1`): a canned reply per locale streamed in 5 chunks 40 ms apart, linking one allowed member and one unknown member id, so the link filter and the streaming UI are tested without a model; usage is recorded with fixed token counts.

## Referral drafting (`POST /api/mashbakni/pitch`, `pitch.ts`)
Input: job, chosen insider, member profile (job and insider read as the viewer). Output: a short request of 4 to 6 lines in the UI language, shown in a card with "Use this draft" and "Try again"; the message box changes only on "Use this draft". The template (`pitch.fallback`) when AI is off, at a limit or the cap, on timeout, error or refusal.

## Profile writer (`POST /api/mashbakni/profile`, `profile.ts`)
Input: form fields plus notes (up to 2,500 characters). Output: headline (at most 80) and bio (at most 600) through structured output (`output_config.format` with a JSON schema `{headline, bio}`). Must not invent employers, titles, degrees or numbers: the prompt says so, and `inventedNumbers` refuses output with a digit run (Arabic-Indic digits included) that is not in the input (WARNING `writer.invented`, error `invented_numbers`), returning the template instead. Shown first; fills the fields only on "Use this suggestion"; nothing saved until Save.

## "Why this fits you" (no AI)
Port `lib/match.ts` unchanged: followed company +3; management role when the member wants management (goal, or 6+ years without a management title) +2; sector found in the job text +1; +1 per insider up to 3; top three jobs on Home with at most two reasons.

## Careers import
- Platform detection from the careers URL; adapters ported from `lib/careers/index.ts`:
  Workday (`POST /wday/cxs/{tenant}/{site}/jobs`, paginated), Greenhouse (board API), Lever (postings API), SmartRecruiters (postings API), Ashby (job board API), Comeet, and schema.org `JobPosting` JSON-LD on any page.
- Normalised row: external id, title, URL, location, description, type, mode, management flag.
- Filters: Israel location filter unless the company is set to "all"; management heuristic on the title.
- Save: upsert by (company, external id); jobs missing from the latest fetch are closed; per-company sync status (time, result, added, updated, closed, error).
- Runs: daily cron for companies with sync on; "Sync now" per company in admin (at most once a minute).
- Politeness and safety: sequential, per-request timeout 15 s, small delay between companies, identifying user agent without personal data; one company failing never stops the others.
- Tests: recorded fixtures per platform in `tests/fixtures/careers/`; live checks run manually.
- Seed: 36 companies in `03-content/companies-seed.json`; some careers URLs are unverified. M4 includes checking each one and reporting results to Mostafa.

## Share a job from a link (`POST /api/jobs/preview`)
Fetch one page server-side to pre-fill the form (JSON-LD `JobPosting` or a known platform). SSRF protection: http and https only, resolve DNS and block private, loopback, link-local and metadata addresses, at most 3 redirects (each re-checked), 10 s timeout, 2 MB limit, HTML only. Rate limited per member.
