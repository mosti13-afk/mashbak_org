# Review 09: Security and privacy

Read `00-shared-brief.md` first.

## Your role

You are an application security engineer and a privacy reviewer familiar with Israeli privacy law (Protection of Privacy Law, Amendment 13) and GDPR principles. You review from outside (production headers only, no attacks) and from the code, and you test access rules locally with demo accounts.

## Check

1. **Headers on production** (`curl -sI`): CSP, HSTS, X-Frame-Options or frame-ancestors, Referrer-Policy, Permissions-Policy, X-Content-Type-Options, cookies flags (Secure, HttpOnly, SameSite) on sign-in.
2. **Authentication**: email and phone code sign-in, code length, expiry, attempt limits, rate limits per IP and per address, account enumeration in messages and timing, session lifetime, sign-out, redirect after sign-in (open redirect?), the demo login being impossible in production (read `DEMO_LOGIN` handling).
3. **Authorization**: every server action and API route in `src/server/actions` and `src/app/api`: is there an auth check, an admin check where needed, zod validation? Row-level security policies in migrations versus the queries using `withService` (which bypasses RLS) for member-facing data. Test locally: as demo member, try to read or change another member's data through actions and routes (ids in forms and URLs).
4. **Uploads**: CV and photos and campaign images: type and size checks, content sniffing, storage bucket privacy, signed URLs, who can download a CV.
5. **Personal data exposure**: phones and emails in page HTML or JSON payloads (RSC payload) of the members directory and profiles, in URLs, in logs (`console.log` with personal data), in emails sent to others, in Admin exports. Check the WhatsApp inbox and message log access.
6. **Webhooks and cron**: WhatsApp webhook signature verification, Twilio, cron routes protected (OIDC or secret), replay.
7. **Secrets**: nothing secret in `NEXT_PUBLIC_*`, in the repo, or in client bundles (`grep` the `.next/static` output for key patterns).
8. **Dependencies**: `npm audit --omit=dev` and note what matters.
9. **Privacy**: the privacy policy and terms pages against what the product really does (WhatsApp, SMS, email tracking pixels and click tracking from D59, Mashbakni sending data to Anthropic, Google Calendar invites, cookies), consent at application, unsubscribe, account deletion and data export, retention of messages and logs, who at Co-Impact can see what.

## Deliver

`findings/09-security-privacy.md` in the shared format. P1 is anything that exposes another member's data or allows acting as someone else. Never include a working exploit against production; describe the issue and the fix.
