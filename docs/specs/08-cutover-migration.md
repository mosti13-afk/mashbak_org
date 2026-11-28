# 08 Data migration and cutover

Status: updated 2026-11-08 after Mohammad's decision (PLAN D16): nothing migrates from the current platform; members come only from Mostafa's spreadsheet and the Monday.com export. Section 1 stays as the description of what we replace.

## 1. Current platform (what we replace)
| Item | Finding |
|---|---|
| Public site | `www.mashbak.org` and `mashbak.org`: Next.js with next-intl, nginx on a VPS (185.190.142.52); redirects `/` to `/ar` |
| Admin | `dashboard.mashbak.org` on the same server, title "meshbk Dashboard", login redirect with `callbackUrl` (NextAuth style); admin account on the `meshbek.dev` domain |
| Member sign-in | by phone number with country code (`/login`) |
| Media | GCS bucket `mashbak-public` (`reviews/avatars/...`, `programs/icons/...`) |
| Data model | `0002_live_parity.sql` mirrors it: programs with icons, images, audience, sessions; full application form; profile questionnaire (career goals, interests, challenges, opportunities, mentoring, with min and max selections in settings); jobs; events with registration windows, waitlist and reminders; notification texts; delivery log; broadcasts; audit log |
| Size | live counter shows 9 active members; the community is 450+ (Q11) |
| SEO | no robots.txt or sitemap; Hebrew contact metadata contains placeholder text |
| Routes | `/{ar,en,he}`, `/our_programs`, `/about`, `/contact`, `/application`, `/policy`, `/login` (V2 keeps all of them) |

## 2. What we need (Q11; Q10 dropped and Q13 narrowed by PLAN D16; deadlines in `docs/PLAN.md` section 3)
1. The member list Co-Impact keeps in a spreadsheet and on Monday.com: sample by Thu 12 Nov, final by Tue 24 Nov. Required columns: full name (ar and/or en), email, phone with country code, company, job title, LinkedIn. If available: city, sector, years of experience, manager yes/no, preferred language, agreed to WhatsApp yes/no.
2. Nothing from the current platform: no database export, no `mashbak-public` access, no developer contact. Applications, events, avatars and media start fresh; content and media come from the handoff.

The two lists overlap, so the import de-duplicates by normalised email first, then by E.164 phone; conflicts go to a review list for Mostafa instead of being merged silently.

## 3. Import design (members only)
- `scripts/import-members.ts`: reads the spreadsheet and Monday.com exports as UTF-8 CSV, writes through the owner connection, idempotent by normalised email (a rerun updates the same member), `--dry-run` prints counts, merge decisions and rejected rows with reasons. Run locally against staging through the Cloud SQL proxy, or as a Cloud Run job.
- Members: `users` (email, lowercased) and `profiles` (status active; role admin only for the admins named in Q5); phone normalised to E.164; names to `full_name_ar` and `full_name_en`; company matched with `match_company`; job title, LinkedIn, city, sector, years and manager flag mapped through `dropdown_options` keys where they exist; locale from the list, default `ar`; notification defaults from `notification-preferences.json` with email on, WhatsApp on only where the member agreed (otherwise off until they opt in), SMS off; `show_phone_to_connections` per Q26.
- Members without a valid email: listed for Mostafa (Q12); they cannot sign in until an email is added.
- Not imported: applications, events and registrations, contact messages, avatars and other media. Members add their own photo.
- Content (programs, FAQs, testimonials, settings, dropdowns, companies): from the handoff JSON (`src/server/seed`).
- Mapping table (spreadsheet column to profile field, transform, notes): filled in when the sample arrives (Thu 12 Nov).

## 4. Rehearsal (M6, staging; Thu 26 to Sun 29 Nov, final run Mon 30 Nov)
1. Run the member import against staging with `--dry-run`, fix the mapping, run for real.
2. Staging keeps channels simulated, except `SEND_ALLOWLIST` (Mohammad, Mostafa), so no real member gets a message.
3. Mostafa checks a sample of 20 members and the review list (duplicates, members without an email).
4. Time the full run; it sets the cutover window.

## 5. DNS and domain (GoDaddy, Q15)
Access: Mohammad's delegate access to Mostafa's GoDaddy account (owner mosti13@gmail.com) covers mashbak.org with DNS edit rights (checked read-only 8 Nov; the account also holds match-bak.com, folooz.com, atmteh.com, atmteh.ai: never touch those).

Inventory of the mashbak.org zone (8 Nov, first 10 of 31 records; page through the rest before any change):
| Record | Points to | At cutover |
|---|---|---|
| A `@` | 185.190.142.52 (old VPS) | Replaced by the Cloud Run records |
| A `api`, `dashboard`, `dev-api`, `dev-dashboard`, `dev-website` | 185.190.142.52 | All stay on the old server until the old platform is off (T+30), then removed by the owner; no `dashboard` redirect (PLAN D46) |
| NS | ns35/ns36.domaincontrol.com | Unchanged |
| CNAME `autodiscover` | autodiscover.outlook.com (Microsoft 365) | Unchanged |
| CNAME `em5596` | u109986225.wl226.sendgrid.net (the old platform sends through SendGrid) | Kept until T+30, then removed with the old platform |
Email needs no new records (D17). Before adding `staging`, check the remaining records for conflicts.

- A week before: lower TTL of `@` and `www` to 300 s.
- Microsoft 365 records (MX, autodiscover, SPF, DMARC) stay untouched; email sends from that tenant (D17).
- At cutover: point `mashbak.org` and `www` to Cloud Run (records from the domain mapping, or a load balancer IP); `www` redirects to the apex; `staging.mashbak.org` stays on the staging service.
- Managed TLS certificates checked before announcing.

## 6. Redirects
- No redirects for the old site's URLs (PLAN D46, 11 Nov 2026): the old site has no users whose links need keeping.
- Non-prefixed paths (`/application`) redirect to the locale version (handled by `proxy.ts`).

## 7. Cutover runbook
| When | Step |
|---|---|
| T-7 days | Mostafa signs off staging; TTL lowered; email DNS verified; WhatsApp templates approved or launch decided on email only (Q2, Q18); member announcement copy approved in 3 languages |
| T-1 day | Final rehearsal with the final member list; go or no-go |
| T-0 | Old site applications paused; final member import; verify counts; switch DNS; verify TLS; smoke tests in 3 locales (public pages, application submit, email-code sign-in with a test member, admin login); enable Cloud Scheduler jobs; send the announcement (broadcast email, WhatsApp community message) |
| T+0 to T+14 | Hypercare: error and delivery log watched daily; fixes shipped through `deploy.sh` |
| Rollback (first hours only) | DNS back to 185.190.142.52 (TTL 300); applications received on the new site in the meantime exported and handed to the team |
| T+30 days (Q14) | Old platform switched off by its owner, who keeps or deletes its data per Q31; VPS and old accounts closed |

## 8. Member announcement (draft content, final copy in 3 languages)
New address stays mashbak.org; sign in with your email (code), Google or LinkedIn; complete your profile and link your company; choose your notification channels; meet Mashbakni (when live).
