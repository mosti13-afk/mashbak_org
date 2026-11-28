# 04 Notifications

Status: draft 2026-11-08; updated 2026-11-09 for what M5 built (WhatsApp, SMS, phone verification, webhook; `docs/plans/M5.md` decisions 1 to 9). Spec references: 7.11, 7.12, 8.5, 3 (A3, D3). Reference code: `src/lib/notify/{index,hooks,prefs,render,store,templates}.ts`, `WHATSAPP_TEMPLATES.md`. Copy: `03-content/notification-templates.json`, `notification-preferences.json`.

## Model
| Category | Templates | Default channels |
|---|---|---|
| requests (for you) | connection_request, job_application | email, WhatsApp |
| updates (on your requests) | connection_accepted, job_application_update, ask_reply | email, WhatsApp |
| events | event_registered, event_waitlisted, event_promoted, event_reminder | email, WhatsApp |
| digest | weekly_digest | email |
| news | broadcast | email |
| account (always on enabled channels) | application_received, application_approved, application_rejected, contact_received, contact_reply, admin_new_application, admin_new_contact | email, WhatsApp |

Every notification to a member is also stored in-app (`notifications`, shown in Activity, Updates tab). Master switches per channel (`notify_email`, `notify_whatsapp`, `notify_sms`) plus per-category choices (`notify_prefs`). SMS needs a verified phone (see Phone verification). `ask_reply` has no approved Meta template, so it goes by email and in-app only.

## Pipeline (decision D4, M5 decisions 2, 3, 6)
1. A domain action (server action or SQL trigger) calls `notify(template, recipients, vars, link)`.
2. Same transaction: insert in-app rows (title and body in 3 languages); for each recipient and channel that passes the rules, insert a `message_log` row: `pending` when the channel's mode for that recipient is real, else `simulated` with a full preview. WhatsApp rows store `payload = {name, lang, params}`, so the send needs no re-render.
3. After commit: `flushOutbox` sends the call's own pending rows inline within about 3 s (email, then WhatsApp, then SMS); no send starts with less than 1.5 s left. Each send is claim (short transaction, attempt counted, row leased 15 min), send with no connection held, record.
4. `/api/cron/outbox` (every minute) runs `retryDue` for due transactional rows of every channel, then the bulk email and bulk WhatsApp lanes, then cleanups (phone verifications one day after expiry, webhook events after 30 days).
5. Nothing in this path throws into the user flow.

Channel rules per recipient: template enabled for the channel (admin toggle) AND master switch on AND (account template OR `notify_prefs[category][channel]`) AND address present AND (WhatsApp: a valid E.164 phone and an approved Meta template, or an admin override naming one; SMS: `smsAllowed`, a verified phone, verified through Twilio once the SMS driver is real). An invalid phone writes no WhatsApp or SMS row.

### Retry rules (M5 decision 3)
| Outcome | Email | WhatsApp, SMS |
|---|---|---|
| throttled (HTTP 429; Meta 4, 80007, 130429, 131056; Twilio 20429) | attempt not counted, wait `Retry-After` or 60 s, stop that channel for the run | same |
| retry (5xx, or the request never left: DNS, refused, TLS) | backoff 5, 15, 60 min, at most 3 attempts | same |
| failed (permanent: Meta 100, 131026, 131051, 190, 132000 to 132015, other 4xx; Twilio 21211, 21408, 21610, 21614, 60200, 60203) | final | final |
| unknown (the request left, no answer) | waits at least 60 min and retries (M4) | final, error `unknown outcome: ...`, never retried: a duplicate is worse than a missing message when the email and in-app copies exist |

### Recipient re-check at send time (M5 decision 6)
Before a claimed WhatsApp or SMS row with a `member_id` goes out: the member exists and is active, the row's recipient still equals their phone (`samePhone`), the master switch is on (SMS: `smsAllowed`), and the category still wants the channel (account templates skip this). Otherwise the row becomes `skipped` with a reason and the attempt is not counted. Rows without a member (applicants, admins, admin tests) send as written. Deleting a member account marks their pending rows skipped. Bulk email keeps M4's `stillWanted` check.

## Providers (each falls back to simulated)
| Channel | Driver |
|---|---|
| Email | Microsoft Graph `sendMail` from info@mashbak.org (D17), otherwise simulated |
| WhatsApp | Meta Cloud API template messages (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`), otherwise simulated. No Twilio WhatsApp |
| SMS | Twilio Messages API (Messaging Service or `TWILIO_SMS_FROM`), otherwise simulated |
| Phone verification | Twilio Verify (`TWILIO_VERIFY_SERVICE_SID`), otherwise a simulated 6-digit code shown on screen |

A real send needs credentials AND (production OR the recipient on `SEND_ALLOWLIST`, which holds emails and E.164 phones). Simulated sends are logged with status `simulated` and a full preview so admins can read them (spec). Staging WhatsApp uses Meta's test number (D18), which reaches only recipients registered on the test WABA. Launch state: WhatsApp and SMS simulated (Q18 A, Q19 A) until Meta access and Twilio exist.

### Bulk WhatsApp lane (M5 decision 7)
Broadcasts with "Also send on WhatsApp" write batch-tagged WhatsApp rows. `sendBulk({ channel: "whatsapp" })` runs under its own lease `outbox-bulk-whatsapp` (email keeps `outbox-bulk`), at most `WHATSAPP_BULK_PER_MINUTE` (60) real sends a minute counted from Meta sends of the last 60 s, stops at the first throttle, and only sends rows that belong to a member (re-checked as above). Bulk WhatsApp is held between 22:00 and 08:00 Asia/Jerusalem (lane result `held`); transactional sends are never held. SMS is never used for bulk.

## Rendering
- Subject and body per template and language: defaults from `notification-templates.json`, overridden by `notification_templates` rows edited in admin.
- Variables: `{from}`, `{job}`, `{title}`, `{event}`, `{soon}`, `{when}`, `{where}`, `{applicant}`; unknown variables fail the template test, never the send.
- Email: branded HTML (logo, navy header, body, call-to-action button, footer with a link to notification settings), `dir` and fonts per language, plain-text part. Digest and broadcast emails carry `List-Unsubscribe` and `List-Unsubscribe-Post` headers with a signed one-click link that turns that category off.
- WhatsApp: Meta templates `mashbak_*` in ar, en, he with positional parameters; templates only, no free-form messages. `META_TEMPLATES` (`whatsapp-templates.ts`) lists the 12 from `WHATSAPP_TEMPLATES.md` (application_received, application_approved, application_rejected, connection_request, connection_accepted, job_application, job_application_update, event_registered, event_waitlisted, event_promoted, event_reminder, broadcast); an admin override that names a template switches on a 13th without a deploy. Language is the recipient's locale unless the override sets one. `waParam` cleans each parameter for Meta: new lines and tabs to spaces, runs of spaces collapsed, trimmed, cut to 300 code points, `-` when empty.
- SMS and short WhatsApp text: "Mashbak: {subject}" plus the link (spec).
- Recipient language: the member's `locale`; applicants: the application's locale; admin alerts: `ADMIN_LOCALE`.

## Admin (spec 6.3 Notifications)
- Channel status cards (`channelStatus`): email, WhatsApp, SMS and verification show `on` (configured, production), `allowlist` (configured, outside production), `simulated` or `off`; AI shows `on`, `paused`, `fake` or `off` with the AI usage card (month-to-date cost against the cap, messages today, and a flagged line with this month's refused and failed calls).
- Broadcast: title, message, audience, link, also email and/or WhatsApp; history in `broadcasts`.
- Send a test (`sendTestMessage`) on email, WhatsApp (template `broadcast` to an E.164 phone) or SMS; a form nonce makes a double submit one send; 10 per admin per hour; on staging the phone must be allow-listed to go out for real.
- Templates tab: enable channels per template, WhatsApp template name and language, subject and body overrides per language, reset; notes which templates have an approved Meta template.
- Delivery log: channel, provider, template, recipient, status, error, body preview, delivery status and time for WhatsApp rows, the template name and parameters from `payload`; filters.

## Email sender prerequisites (D17)
No DNS changes: mail leaves the Microsoft 365 mailbox info@mashbak.org, which is already aligned with the domain's SPF, DKIM and DMARC. A Microsoft 365 admin of the mashbak.org tenant registers an Entra app with the `Mail.Send` application permission, grants admin consent and limits the app to info@mashbak.org; the client secret goes to Secret Manager. Exchange Online sending limits (about 30 messages a minute, 10,000 recipients a day) apply: the outbox sends digests and broadcasts at most 25 a minute and retries on HTTP 429 with backoff; sign-in codes go out immediately. Verify with real Gmail and Outlook inboxes before launch, and check that DKIM signing is enabled for mashbak.org in Microsoft 365.

Findings 8 Nov (public DNS and Microsoft's realm endpoint, read only):
- Tenant ID `0cefc64a-5cf9-4884-a91a-10f1c3aedfd3` (public). The tenant is federated with GoDaddy ("Microsoft 365 from GoDaddy"); such tenants often withhold Global Admin and Entra app consent, so D17 may need its fallback. Mostafa checks admin.microsoft.com and entra.microsoft.com.
- DKIM is not enabled for mashbak.org (no `selector1`/`selector2._domainkey` records). SPF already covers Microsoft 365 (`include:secureserver.net` reaches `spf.protection.outlook.com`), so Graph sends from info@mashbak.org pass DMARC (`p=quarantine`, relaxed SPF alignment) through SPF alone. Enabling DKIM later: two CNAMEs in GoDaddy plus the switch in Microsoft Defender (needs a Microsoft 365 admin).

## WhatsApp webhook (M5 decision 8)
`/api/webhooks/whatsapp`, exempt from the staging gate.
- GET: Meta's subscription check; `hub.verify_token` compared with `WHATSAPP_VERIFY_TOKEN` in constant time, `hub.challenge` echoed only when it is 1 to 64 digits; 404 when the token is unset, else 403.
- POST, checks in this order: not configured (no `WHATSAPP_APP_SECRET`) 404; body over 256 KB 413 (read in chunks, never buffered past the cap); invalid UTF-8 401; `X-Hub-Signature-256` (`sha256=` HMAC-SHA256 of the raw body, constant time) 401; then JSON. A signed body that is not JSON answers 200; a database error answers 500 so Meta retries.
- Bounded walk over `entry[].changes[].value` (at most 100 of each level), field `messages` only.
- Dedupe: each status (`<wamid>:<status>`) and inbound message id is inserted into `webhook_events` first; a conflict means already handled.
- Statuses: match `message_log` by `provider = 'meta'` and `provider_message_id`; set `delivery_status`, `delivery_at` and, for `failed`, `delivery_error` (code and title). The status never moves backwards: `read` beats `delivered` beats `failed` beats `sent`.
- STOP opt-out: an inbound `text` whose body, trimmed, lowercased and at most 20 characters, is `stop`, `unsubscribe`, `إيقاف` (any alef form, so `ايقاف` too), `توقف`, `עצור` or `הסר` sets `notify_whatsapp = false` on every profile with that phone (last 9 digits, then `samePhone`), with an `audit_log` row `whatsapp.optout` (actor null). No reply is sent; other inbound messages are ignored (no inbox). No message text is stored or logged.
- Not in M5: Twilio status callbacks and Twilio STOP (the Messaging Service handles STOP; its 21610 error is a permanent failure).

## Phone verification (spec 6.2, M5 decision 9)
Server side in `src/server/notify/verify.ts` and `phone_verifications` (service pool only); no cookies.
- Start (`startPhoneVerification(member, phone, channel, nonce)`): `toE164` or `invalid`; the same nonce returns the first result (double submit); limits 3 starts per member per hour and 5 per phone per day, counted only after a code actually went out; the member's open verification is closed and a new row opened with `expires_at = now() + 10 min`. A failed Twilio start removes the new row and costs nothing.
- Simulated mode (no Verify service, or outside production for a number not on `SEND_ALLOWLIST`): a 6-digit code from `randomInt`, stored as an HMAC keyed from `SESSION_SECRET` (`mashbak-phone-verify-v1`; no `VERIFY_SECRET`), and the plain code in `sim_code` so the page can show it. Twilio mode: Twilio Verify keeps the code.
- Confirm: digits only (Arabic-Indic digits read as Western); at most 5 attempts per row, then `locked`; expired rows close. The attempt is counted before Twilio is asked and given back on a Twilio error. On success, in one service transaction: `profiles.phone`, `phone_verified_at`, `phone_verified_via` (`twilio` or `simulated`), row closed, audit `phone.verify`.
- Simulated verifications never unlock real SMS: once the SMS driver is real, `smsAllowed` needs `phone_verified_via = 'twilio'`, and members verified by simulation see "Verify again".
- UI (notification settings): number with country code, send the code via WhatsApp or SMS, code step (the code shown on screen in simulated mode), verified badge; a refused start keeps what was typed. Changing the number clears `phone_verified_at` and `phone_verified_via` (trigger).
