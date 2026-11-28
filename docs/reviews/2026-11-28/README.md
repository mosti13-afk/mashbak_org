# Pre-launch review, 28 November 2026

Asked by Mostafa on 28 Nov 2026, the day before the launch to members (Sun 29 Nov): "a big, detailed prompt to review every inch of the website", run it, then (same day) "do all the recommendations". The prompt is `prelaunch-review-prompt.md` in this folder. The findings document is the Claude Doc "Mashbak.org pre-launch review (28 Nov 2026)". Decision row: PLAN D100.

## How it was run

- Production from the outside only, read-only, in a browser: public pages, headers, robots, sitemap, share data, health.
- Local copy of `main` (294a272) with demo data: every public, member and Admin page at 390 and 1440 px as visitor, member and admin (148 page loads: status, console errors, sideways overflow, screenshots), and one full journey on a phone (apply with mistakes, sign in while pending, accept as admin, first sign-in, onboarding, tour).
- Code: limits, permissions, templates, capacity settings, the records of 16 and 22 Nov.
- A pattern scan of the 2,680 Arabic strings, then a read of the public pages and the join emails.

## What was found and built (D100)

| # | Finding | What changed |
|---|---|---|
| 1 | One network address is not one person. 10 sign-in codes and 5 applications an hour per address would lock out a conference hall on one Wi-Fi, an office, or people behind a carrier's shared address. Verified locally: the 11th person, a different email, got "too many attempts" | `LIMIT_PER_IP` 300 codes an hour (email and SMS share it), applications 200, Google sign-in 300. Per-email limits unchanged |
| 2 | The day cap on application mail was 200: the 201st applicant of a day got no confirmation while the page said one was sent | 2,000 |
| 3 | Every application emailed every admin | One alert an hour with the number waiting (`{pending}`) and the latest applicant |
| 4 | Onboarding question 1 said the career goal shows on the profile; goals are private since D93 | `seen = [false, false, true]` |
| 5 | Mashbakni stopped for everyone at the monthly cap | Mostafa: warn, do not stop. Past the cap it keeps answering; one ERROR a day reaches the alert; Admin shows "Over budget" |
| 6 | Admin applications: no way to find a person among hundreds | Search by name, email, company, title or phone, kept through the tabs and a decision |
| 7 | A birth date under 18 was answered by the browser, in the phone's language | The form's own `ageError` on the field |
| 8 | A pasted LinkedIn link kept its tracking tail | Query and fragment are cut |
| 9 | Copy: tour (first person, jobs line), one name for sign-in, the "received" page, the acceptance email, the closing band, the stories line | `docs/COPY-CHANGES.md` D100 |
| 10 | FAQ had only the joining questions | Five rows in the content seed (phone, referral, Mashbakni, deletion, registering again) |
| 11 | About read as a company brochure (principles, vision and mission, "what sets us apart", values; the same abstract words in all four) | The page shows the story, what happens in Mashbak, the five stations, Co-Impact, the platform. The four settings stay in the database and in Admin |
| 12 | The public pages were on brand in colour and type but had nothing that could only be Mashbak's | `components/site/brand.tsx`: the logo's outline drawn around the hero photo (it draws itself once), the closing band as a filled speech bubble, the stations as stops on a line. The blurred colour clouds and the yellow tint left |

## Not done, on purpose

- **A separate path for existing members.** Mostafa: everyone applies, because the member data is being updated. The FAQ now says why.
- **Events.** None on the live site yet; they will be added later (Mostafa).
- **Goals and interests out of `member_profiles`.** The people suggestions match on shared interests and name none of them (D93). No page sends either column to another member's browser (checked on four page types).
- **Terms of use.** The draft still waits for Mostafa's review (22 Nov audit, S1).
- **The station icons.** They are not in the repository as vector files; the stops use the station colours. Add the icons when the files arrive.

## Not verified

- Whether `clientIp()` sees each visitor's own address behind the production front end (asked on 16 Nov, never recorded as checked). One production log line of a sign-in request answers it.
- The member app, Admin and Mashbakni's real answers on production (no sign-in with real accounts).
- Load: the tool was not available in the review workspace. Settings: up to 3 instances, 80 requests each.
- Real delivery (email in a phone inbox, WhatsApp templates, SMS code), Google sign-in end to end, event day, the NFC keychain path.

## Tests

- `npm run typecheck`, `npm run lint`, `npm test` (1,335): pass.
- `npm run test:int`: 627 of 629. The two that fail do so on `main` too in the review workspace: `health.test.ts` (the local database trusted every password, so "wrong password" still connected) and, only in a full run, a count in `seeds.test.ts` that another test file's row can raise while it runs.
- Playwright with the system Chrome (no bundled Chromium in the workspace; WebKit not run): desktop, the whole suite, 255 passed and 3 skipped; phone size, six specs (public, product review, onboarding, apply, home, audit round 1), 42 passed.

## Second round the same day (D101)

Mostafa asked for the inside findings (A to N), the emails and WhatsApp messages, and a home page that feels premium.

- **Inside, fixed:** A (what comes after a yes), C (Jobs on a phone), E (Home: completion line under the greeting, the WhatsApp question in two columns), F, G, H, I (one bar on editing screens), J (order of the notification settings; the per-channel choices stay, D91), L, M, N.
- **Not a product fault after all:** D. The demo seed wrote whole letters into Activity; production already wrote them without the greeting. The seed now does the same. What was really wrong there: two-line clamps that never clamped (`line-clamp` beside `block`), in 12 places.
- **Already as recommended:** K. The Groups tab shows only on the Groups page itself; nothing links to it for a member in no group.
- **His call, untouched:** B (who is in the room on the first day).
- **Emails:** one frame, preview line, footer by reader, the team's closing lines, the sign-in code email in the same design, templates reworded in three languages.
- **WhatsApp:** the texts are Meta-approved templates and are not in this repository. Editing an approved template sends it back to review, and it cannot be sent while it waits, so nothing was changed the day before the launch.
- **Home:** shorter hero text, plain titles, one set of edges, alternating grounds.
- **Coming soon (asked later the same day):** a card for the annual conference, January 2027, on the Events pages and the home page. Not an event, so nobody can register. Setting `COMING_EVENT`, on by default.

## Third round, the evening (D102)

Prompt: `polish-review-prompt.md`. Measured first, then looked: a script walked 10 public and 32 member screens at 390 and 1440 px and reported sideways scroll, clipped text, overlapping text boxes and broken images. Findings and what was done are in the D102 row of `docs/PLAN.md`. Two things the measuring got wrong and the eye caught: an "overlap" inside the Mashbakni chat was text scrolled out of view inside its own panel, and missing company logos were only the local machine having no bucket.

## Lessons for the next review

- **Ask what a limit counts.** "10 an hour per IP" read as generous until the unit was a hall, not a person.
- **A cap that fails silently needs a second look before every launch.** The mail cap of 200 logged an error and told the applicant a confirmation was on its way.
- **Check a recommendation against how the product uses the data.** Dropping two columns from the member view looked like tidy privacy work; the suggestions depend on one of them.
- **Test clicks on the built site, not the dev server.** In the review workspace the dev server never hydrated (its live-reload socket was refused), so the welcome questions looked broken there and were fine on the build.
- **A decoration that imitates the logo has to be as good as the logo.** The outline drawn around the hero photo was removed the same day it was added.
- **A full-page screenshot does not show scroll-driven motion.** Elements that animate on a view timeline look unfinished in one; take them in view.
