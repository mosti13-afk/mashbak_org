# 02 Data model and database port

Status: draft 2026-11-08; updated 2026-11-09 for migration `0005_m5.sql` (M5). Source schema: `handoff/.../05-database/0001_init.sql` to `0005_channels.sql` (1,033 lines, Supabase flavour: 24 tables, 31 security definer functions, 8 triggers, about 63 RLS policies, 56 `auth.uid()` uses, storage policies for a `cvs` bucket).

## Target
- `db/migrations/0001_schema.sql`: the five source migrations consolidated and made Supabase-free; later changes as new numbered files.
- Applied by `db/migrate` (tracks `schema_migrations`), locally and as a Cloud Run job before each deploy.

## Port rules
1. **`auth.uid()` shim** so policies and functions keep working unchanged:
   ```sql
   create schema if not exists auth;
   create or replace function auth.uid() returns uuid language sql stable as $$
     select nullif(current_setting('app.user_id', true), '')::uuid
   $$;
   ```
   The app sets `app.user_id` inside each transaction (`withViewer`, `set_config(..., true)`), empty for anonymous visitors; the value ends with the transaction.
2. **Users instead of `auth.users`**:
   - `users(id uuid pk default gen_random_uuid(), email citext unique not null, email_verified_at timestamptz, session_version int not null default 1, created_at, last_sign_in_at)`
   - `user_identities(user_id fk, provider text check in ('email','google','linkedin','phone'), subject text, created_at, unique(provider, subject))`
   - `profiles.id` references `users.id`. The `on_auth_user_created` trigger (`handle_new_user`, latest version in 0005) moves to `after insert on users`: it creates the profile from the approved application (names, phone, title, company, sector, city, years, LinkedIn, gender, date of birth, academic title, manager, mentoring, language, channel choices) with status active.
3. **Roles** (M1 plan decision 3):
   - `mashbak_app`: NOLOGIN group role; gets the grants the source gave to `anon, authenticated` (table DML, sequences, function execute) and is the only role name migrations mention. Auth and service tables (`users`, `user_identities`, `login_codes`, `rate_limits`, and from M5 `phone_verifications`, `webhook_events`) are not granted to it; `ai_calls` is select-only for it (admins read it through RLS).
   - Per environment, an owner login owns all objects and runs migrations, seeds, cron and service writes (owners bypass RLS; no `force row level security`), and a runtime login is a member of `mashbak_app` (no ownership, so RLS applies): local `mashbak_owner` / `mashbak_web`; staging `mashbak_staging_owner` / `mashbak_staging_web`; production `mashbak_prod_owner` / `mashbak_prod_web`. `connect` on each database is granted only to its two logins.
   - On Cloud SQL the roles, the database and the extensions are created by `postgres` with `deploy/sql/bootstrap-env.sql`.
   - The source policies have no `TO` clause, so they apply to the runtime logins as written.
4. **Security definer functions** stay as plain Postgres functions owned by `mashbak_owner` with `set search_path = public`: `can_sign_in, is_admin, is_active_member, company_insiders, member_stats, platform_stats, respond_referral, withdraw_referral, referral_outcome, register_for_event, cancel_registration, checkin, event_counts, connection_phone, ask_reply_counts, match_company, application_pending, notify, companies_backfill, jobs_link_company, profiles_link_company, protect_phone_verified, on_ask_reply, on_connection_change, on_referral_change`.
5. **Storage**: drop `storage.buckets` and `storage.objects` policies. Files live in GCS:
   - `avatars/{member_id}/{uuid}.webp` (resized on upload; readable by signed-in members),
   - `cvs/{member_id}/{uuid}.pdf` (Q25 B; PDF only, size-limited; readable by the owner, the insider of a referral that carries it, and admins),
   - `events/{event_id}/cover.webp`, `programs/...` for admin uploads.
   Access is decided in app code, then a short-lived V4 signed URL is issued.
6. **Service-role code paths** in the reference (`supabaseAdmin()` in notifications, delivery log, reminders, phone verification, careers sync) use the `service` pool.
7. **Phone verification guard**: the `protect_phone_verified` trigger (rewritten in 0005) reverts a member's change to `phone_verified_at` or `phone_verified_via`, and a phone change clears both; the server sets them through the service pool only.
8. Extensions: `citext` (emails); `gen_random_uuid()` is built in.

## Tables (from spec section 9; new ones marked)
| Table | Notes |
|---|---|
| `users`, `user_identities` (new) | see rule 2 |
| `login_codes` (new) | email, code_hash (HMAC-SHA256), expires_at (10 min), attempts, consumed_at, ip, created_at |
| `rate_limits` (new) | key, window_start, count; primary key (key, window_start) |
| `analytics_daily` (new, D13) | day, path, locale, referrer_host, device (mobile or desktop), views; plus funnel events (application_started, application_submitted); no IPs, no cookies, no user ids |
| `ai_calls` (new, 0005; replaces the unused `ai_usage` of 0001) | one row per AI call: id (the client request id), member_id, kind (chat, pitch, profile), day and month (Asia/Jerusalem), status (reserved, done, refused, failed), reserved_usd, cost_usd, input, output, cache read and cache write tokens, latency_ms, error (a code only), created_at, finished_at. No conversation content (Q22 B). Drives the daily limits and the monthly cap |
| `phone_verifications` (new, 0005) | member_id, phone (E.164), channel (sms, whatsapp), provider (twilio, simulated), code_hash and sim_code (simulated rows only), attempts, nonce (unique), expires_at, closed_at; at most one open row per member |
| `webhook_events` (new, 0005) | id (`<wamid>:<status>` or the inbound message id), received_at; idempotency for Meta's webhook, deleted after 30 days |
| `profiles` | names ar/en, email (required, Q12), phone, avatar (GCS object), headline, company, company_id, sector, city, years, LinkedIn, CV link `cv_url` and uploaded PDF `cv_file` (Q25 B), bio, goals, interests, help offers, open_to_referrals/chats (default true), open_to_mentoring (default false), show_phone_to_connections (default true, also for imported members, Q26 A), `ai_opt_out` (default false, "Don't suggest me in Mashbakni", Q22 B), locale, notify_email/whatsapp/sms, notify_prefs (jsonb), phone_verified_at, `phone_verified_via` (twilio or simulated, 0005), role, status, deletion_requested_at (Q31) |
| `applications` | all form fields, whatsapp_opt_in, sms_opt_in, locale, age_confirmed, `referral_source` (now asked in step 3, Q29 b; list `REFERRAL_SOURCE` in `dropdown_options`), status, review note, reject reason, reviewer; duplicate pending check by email; rejected ones deleted after 12 months (Q31) |
| `companies`, `company_follows` | names en/ar/he, aliases, logo, website, sector, careers URL, location_filter israel or all, sync flag and last sync state |
| `jobs` | source member, link or careers; external id and URL; location, type, mode, management flag, description, requirements, apply URL, open, archived, expiry; unique (company_id, external_id) for imports |
| `referral_requests` | job, requester, insider, message, CV link or uploaded CV file (the requester picks one), status, insider note, outcome; one open request per requester per job (partial unique index) |
| `connections` | requester, recipient, message, status |
| `asks`, `ask_replies` | kind ask or offer, title, details, tags, status open or closed |
| `events`, `registrations`, `event_reviews` | events in 3 languages, cover, location or online URL, start, end, capacity, program link, members_only, cancellation deadline hours, status draft, published or cancelled, send_24h_reminder, send_2h_reminder, reminded_*_at; registrations unique (event, member) with check-in code; `event_reviews` has no UI in the spec (out of launch scope) |
| `programs`, `member_reviews`, `faqs`, `partners` | content; `partners` has no UI in the spec (out of launch scope) |
| `notifications` | in-app: member, kind, title and body in 3 languages, link, read |
| `notification_templates` | admin overrides per template and language, channel toggles, WhatsApp template name and language |
| `message_log` | delivery log and outbox for every channel: channel, provider, template, recipient, member_id, status (pending, sent, failed, skipped, simulated), attempts, next_attempt_at, error, body preview, batch; from 0005 `payload` (WhatsApp `{name, lang, params}`), `provider_message_id` (Meta wamid, Twilio SID; unique per provider), `delivery_status` (sent, delivered, read, failed), `delivery_at`, `delivery_error` |
| `broadcasts`, `contact_messages`, `dropdown_options`, `site_settings`, `audit_log` | as in the source |

## Migration 0005 (M5)
`db/migrations/0005_m5.sql`, forward-only:
- `message_log`: the five columns above; indexes `message_log_provider_msg_idx` (unique provider and message id), `message_log_bulk_idx` rebuilt on (channel, created_at) for pending batch rows of every channel, `message_log_meta_sent_idx` (per-minute count of real Meta sends), `message_log_due_idx` (channel, next_attempt_at) for pending rows.
- `profiles.phone_verified_via`, `phone_verifications`, `webhook_events`, `ai_calls` (above); `ai_usage` dropped.
- View `assistant_members` (`security_barrier`): active members minus `ai_opt_out`, only while the viewer is an active member (`is_active_member()`); columns id, names, headline, company, company_id, sector, city, years, mentoring, referral and chat flags, last_seen_at (never phone or email). `mashbak_app` may only select it.
- RLS: enabled on the three new tables. `phone_verifications` and `webhook_events` are service-only (all privileges revoked from `mashbak_app`); `ai_calls` has the policy "ai calls admin read" (`is_admin()`) and no write grants. Covered by `tests/integration/rls-m5.test.ts` and `migrations.test.ts`.

## Invariants enforced in SQL (keep, and test in integration)
- Event capacity and waitlist: `register_for_event` locks the event row; when full, status waitlist; `cancel_registration` promotes the earliest waitlisted member and notifies; cancellation blocked after the deadline.
- Referral state machine: only the insider can accept or decline a pending request; only the requester can withdraw while pending; outcome only after acceptance, only by the requester.
- One open referral per requester per job; connection cooldown and spam threshold from `site_settings`.
- Members cannot change their own role, status, `phone_verified_at` or `phone_verified_via`; changing the phone clears both.
- `connection_phone(other)` returns a phone only for an accepted connection where the owner allows it.

## Seeds
- `src/server/seed/content.ts` (insert-if-missing, so edits survive reruns, also the admin "Install defaults" button): programs (10), FAQs (8), testimonials (6), site settings and about sections, form dropdown options (318 in 11 lists), companies (36), notification template defaults stay in code (DB holds overrides only).
- `src/server/seed/demo.ts`: local and staging only; demo emails end in `@mashbak.test`; ported from the reference `lib/data/demo-seed.ts` with `04-media/members` photos. Never runs in production.

## Members from the spreadsheet
Nothing migrates from the current platform (PLAN D16). Members come from Mostafa's spreadsheet and the Monday.com export: import script and mapping in `08-cutover-migration.md` section 3. Keyed by normalised email (E.164 phone to match rows across the two lists), so reruns update instead of duplicating; no legacy ids.

## Alternative considered
Dropping RLS and filtering in every query (app-only authorization). Rejected for the port: the reference data layer relies on RLS for row filtering, so each ported query would need new filters, and a missed one leaks data. We keep RLS and add an authorization test matrix.
