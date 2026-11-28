# 03 Authentication and authorization

Status: draft 2026-11-08. Spec references: 6.1 (Sign in), 7.2, 11 (security).

## Methods
| Method | Launch | Notes |
|---|---|---|
| Email code (6 digits) | yes | primary; sent from info@mashbak.org through Microsoft Graph (D17) |
| Google | yes | Google Identity Services button, ID token verified on the server |
| LinkedIn (OpenID Connect) | when Co-Impact's LinkedIn app is approved (Q20) | authorization code flow |
| Phone code (SMS) | since D62 (14 Nov 2026), where Twilio Verify is configured | see "Mobile code flow"; email stays required for every member and is the first sign-in |

## Sign-in gate
Before sending a code or accepting an identity, call `can_sign_in(email)`: true for an existing profile that is not suspended, or for an approved application. States shown on `/login` (copy from `03-content`):
- Not found: explain that only approved members can sign in; links to Apply and Contact.
- Pending applicant: "Your application is under review". An email that only has a pending application gets this state from the gate (`"pending"`, `/login?error=pending`): no code is sent, nothing is created and there is no session, so no sign out. A signed-in profile that is not active gets the same box with sign out.
- Suspended: cannot sign in, contact the team.
The not-found message reveals whether an email is a member (spec behaviour); rate limits keep enumeration slow.

## Email code flow
1. POST email (server action): normalize, rate limit (3 per 15 min and 10 per day per email, 10 per hour per IP), gate, create `login_codes` row with HMAC-SHA256(code) (key derived from `SESSION_SECRET` + email), expiry 10 min, send email (template in 3 languages, code large and `dir="ltr"`).
2. POST code: max 5 attempts per code, constant-time compare, single use; on success upsert `users` (by email), `user_identities` (email), create the session.
3. Resend (new code, the old one is invalidated) and Change email, as in the screenshots.
4. Test environments only: `E2E_FIXED_CODE` makes codes predictable for Playwright; refused when `APP_ENV=production`.

## Mobile code flow (D62)
`/login?by=phone`, offered only when `phoneLoginOffered()` (Twilio Verify configured, or a local or test run). Code: `src/server/auth/phone-login.ts`, actions `sendPhoneLoginCode` and `verifyPhoneLoginCode`.
1. POST phone and a per-form nonce: E.164 or "not a phone number"; 10 code requests per hour per IP (the counter is shared with email codes); the number must belong to exactly one profile (`memberByPhone`: profiles keep numbers as typed or in E.164, so they are compared after normalisation; two profiles with one number resolve to the one that verified it, else to nobody); suspended is refused; then `startPhoneVerification` (M5: one open row per member, 3 starts per hour per member, 5 per day per number, Twilio Verify by SMS). Nothing is sent to a number that is not a member's.
2. POST code: `confirmPhoneVerification(member, code, phone)`, at most 5 wrong codes; the open verification must be for that very number (one the member opened in their settings for another number does not count). On success the session starts and the number is marked verified.
3. A simulated code (no Twilio, or a number that is not allow-listed on staging) never opens a session outside local and test runs: it can be read in the database and on the member's settings page.
4. An approved applicant without a profile signs in by email the first time (`handle_new_user` builds the profile from the application on that sign-in).
The not-found message reveals whether a number is a member's, like the email one; the same limits keep enumeration slow.

## Google
- OAuth client "Mashbak web" in `mashbak-514315` (D43; created 10 Nov, app external and published, scopes openid, email, profile only); authorized JavaScript origins: https://mashbak-staging-379450422296.europe-west1.run.app, https://mashbak.org, https://www.mashbak.org. The old staging in the shared project used the client in Mostafa's `matchbak` project.
- Button rendered with Google Identity Services (popup mode); the credential is POSTed to our route (Origin checked).
- Verify with jose against Google's JWKS: issuer `accounts.google.com` or `https://accounts.google.com`, audience `GOOGLE_CLIENT_ID`, not expired, `email_verified` true.
- Gate on the email, link identity (`google`, `sub`), create the session.

## LinkedIn
- Authorization code flow with `state` and `nonce` in a short-lived httpOnly cookie, scopes `openid profile email`.
- Callback `/auth/callback?provider=linkedin`: exchange the code, verify the ID token with the keys and issuer from LinkedIn's OIDC discovery document, check `nonce`, require a verified email, gate, link identity (`linkedin`, `sub`), create the session.

## Account matching
Providers match members by verified email only. If a member's Google or LinkedIn email differs from their member email, sign-in is refused with a hint to use the email code. Linking extra emails from the Account page is a post-launch idea.

## First sign-in
Inserting into `users` fires the ported `handle_new_user` trigger: the profile is created from the approved application with status active (spec 7.1). Imported members from the old platform already have a profile, so the trigger only links.

## Sessions
- Cookie `mb_session`: jose HS256 JWT with `sub` (user id), `sv` (session_version), `iat`, `exp`; httpOnly, Secure, SameSite=Lax, path `/`; 30 days, refreshed when under 7 days remain.
- Each request: verify the token, load the profile once (React `cache`), reject when `sv` differs from `users.session_version` or status is suspended.
- Sign out clears the cookie. "Sign out everywhere" and admin suspension increment `session_version`.

## Authorization
- `requireMember(locale)`: signed in and active (admins pass); pending profiles go to `/login?pending=1`.
- `requireAdmin(locale)`: role admin.
- Data access goes through `withViewer` so RLS applies (see `02-data-model.md`); server actions re-check ownership where the reference relied on RLS for writes.
- `proxy.ts` only redirects anonymous visitors away from `/app` and `/admin`; it never makes authorization decisions.
- Server actions rely on Next.js's Origin check; route handlers check Origin and session; cron routes check the bearer secret.

## Admin and demo
- Admins are members with role admin (no extra roles at launch, Q5). Initial admins are set by a one-off script from the list in Q5.
- `DEMO_LOGIN=1` (local and staging only) shows "Sign in as member" and "Sign in as admin" for seeded demo users, matching the reference demo mode.
