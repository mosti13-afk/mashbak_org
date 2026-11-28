# Full platform audit, 22 November 2026

Asked by Mostafa on 22 Nov 2026: one audit of the whole platform ("UI, UX, usability, bugs, everything"), a recommendation list for his review, then the fixes. The audit prompt and the build prompt are in the claude.ai Project as `claude/full-audit-prompt-2026-11-22.md` and `claude/audit-fixes-prompt-2026-11-22.md`; the full findings document is the Claude Doc "Mashbak platform audit: findings and recommendations (22 Nov 2026)".

## How it was run

- Local copy, demo data, demo accounts: 438 page loads (every route, three languages, 390 and 1440 px, as visitor, member and admin) with status, console errors, sideways overflow at 360, 390, 768 and 1440 px, axe (WCAG 2.2 AA), tap sizes, images, language, headings, titles and timing; the main forms and actions with empty, too long and mixed input, double submits and an expired session; an access matrix (visitor, member, admin on every private page and API route) and a planted-value privacy test.
- Production from the outside only: headers, robots, sitemap, share data, mail records (SPF, DKIM, DMARC), the Terms address, plus read-only checks in Mostafa's signed-in session (logos, job locations, timings).
- Nothing broken or harmful was found (no P1).

## Lessons for the next audit

- **A tap area is where a tap lands, not the drawn box.** The sweep measured bounding boxes and reported the filter chips at 36 px; they are enlarged on purpose (`.chip::after`) and answered over 42 px. Measure with `elementFromPoint`.
- **Check a finding against the decisions log before reporting it.** Two findings were withdrawn after the list went out: the event listed once in the sitemap is decision SEO-01 of 16 Nov, and the "one alternate language" in the share data was a measuring mistake (a regular expression that kept the last match).
- **Check that a string is shown before reporting its wording.** `asks.tagsPh` is not used by any page.
- **Look for the helper before writing one.** The first version of AD1 kept the typed values with new code; `KeptForm` had done exactly that since 16 Nov (BUG-04), including clearing on sign-out. The independent review caught it.
- **Know what the other program does with the file.** Removing the apostrophe before phone numbers in the CSV exports looked like a fix; a spreadsheet then reads `+972500000005` as a number and may show it as 9.725E+11. The apostrophe stays.

## Round 1 (PLAN D96): what was built

| ID | Finding | What changed |
|---|---|---|
| AD1 | The new event form came back empty after a refused save | The form is a `KeptForm` (the helper of BUG-04, 16 Nov), so what was typed comes back after a refused save, on the new and the edit page; `EventFormGuard` checks the two time rules of `EventSchema` in the browser with the same sentences |
| B1 | Companies list on a phone cut English names at their first letters, or the counts line | `dir="auto"` on the name; below 480 px the badges sit under the name |
| B3 | An event in another year showed no year | `fmtDate` adds the year to a day and month in another year (Asia/Jerusalem), on screens and in the event emails, notes, WhatsApp parameters and the summary email; `fmtTileDay` beside date tiles |
| B4 | A jobs search with no match said "No jobs here right now" | `jobs.noMatch` and a "Clear search" button that keeps the chosen filters, only when a search word is active |
| B6 | Repeated tab titles | The unknown-address page and each profile part name themselves |
| M1 | Tap areas under 44 px | Chips 44 px (was 42, and 36 on Asks); the mark-all-read button 44 px on phones; `.tap-44` on the logo links, program names, the company link on a member's page and two Admin links |
| M2 | The Members search hint was cut on a phone | Shorter hint in three languages |
| M3 | The chips row ran off the edge with no hint | `.fade-end`: a 16 px fade over the row's trailing padding on phones |
| A1 | The header photo link had no accessible name at phone width | `aria-label` with the words of its visible label |
| U1 | The browser answered a missed field in its own language | `FieldMessages`: required and email messages in the page's language, site-wide |
| U3 | The unknown-address page spoke three languages and offered only the logo | One language, a home button, and "Ask Mashbakni" inside the member area |
| AD3 | Small Admin links on a phone | Enlarged tap areas |
| S4 | No `security.txt` | `/.well-known/security.txt` (contact info@mashbak.org, expiry always one year ahead) |

## Withdrawn

| ID | Why |
|---|---|
| W2 | An event is written once, in one language; listing it once for search engines is decision SEO-01 (16 Nov) |
| W3 | Measuring mistake: the share data names both other languages |
| L1 | `asks.tagsPh` is shown nowhere |
| B7 | The apostrophe keeps phone numbers readable in a spreadsheet (see lessons) |
| A2 | Measuring mistake: the accessibility statement already names the coordinator (Mostafa Bakri) with his work email |
| L2 | Demo data only; the demo member's greeting matches the seed, and changing the seed's fields of work risks the test suite for no member-facing gain |

## Waiting

- **Mostafa:** S1 Terms of use (draft to review), W1 whether the conference is meant to be off the public Events page, B5 the Palo Alto Networks logo. Answered 23 Nov and built in D97: S2 stays as it is, AD2 accepting asks first, U2 an email after a deletion request.
- **Mohammad:** B2 job locations cleaned at import, P1 email when WhatsApp fails (MSG-05), P2 nightly jobs shown in Admin (OPS), S3 retention and automatic deletion (SEC-02), U4 Arabic and Hebrew work wishes in Mashbakni (D95 follow-up), U5 drafts kept in the browser, P3 picture sizes, P4 Admin lists in pages, P5 minor updates, S5 HSTS for names under the domain, S6 `PATCH_KEYS` tidy-up.
- **Not covered by this audit:** sign-in with Google and by phone, real message delivery and how emails look in a phone inbox, the second step of the join form, onboarding from zero, event day (ticket, QR, door, survey), Admin broadcast and test send, a read of the Hebrew and English screens by eye, screen reader and keyboard passes, slow connection and offline, backups and costs, behaviour with 500 members.
