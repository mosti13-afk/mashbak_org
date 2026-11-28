# Package E: Mashbakni, Google and privacy plumbing (builder E, 16 to 17 Nov 2026)

Worktree: `/home/claude/mashbak/.claude/worktrees/agent-a0839ca3011934f16`. No migration. Nothing committed, pushed or deployed.

## 1. Findings handled

| ID | Status | What was done |
|---|---|---|
| AI-01 | Done | `listAssistantMembers` joins `companies` and scores a match on `m.company`, `co.name`, `co.name_ar`, `co.name_he` or any `co.aliases` ×3, member names (`full_name_ar`, `full_name_en`) ×3, headline, sector, city ×1. `questionTerms` adds each Arabic term without a leading «وال», «بال», «فال», «كال», «لل», «في», «ال», «و», «ب», «ل», «ف», «ك» and each Hebrew term without one of ו ה ב כ ל מ ש («بانفيديا» also gives «انفيديا», «מאמדוקס» gives «אמדוקס»); a one-letter prefix comes off only when 4 letters remain. Checked on the demo DB as a member: «انفيديا» (no hamza) ranks the three NVIDIA members first through the alias. |
| AI-02 | Done (server); starter swap needs D | Member block line `Open to job offers: yes/no/not said`; for "no" the profile terms no longer pick jobs (only words of the question do) and a rule says not to suggest jobs unless asked, then say once that the profile says no. New key `chat.helpStarter` added for the starter swap (wiring is in D's page, see section 4). |
| AI-03 | Done | The directory query selects `open_to_chats`, `open_to_referrals`, and from `member_profiles` (the view members already read, so no migration) the first 3 `help_offers` and `'hiring' = any(open_to)`. Line suffixes ` | chats: no`, ` | referrals: no`, ` | offers: …` (30 characters each), ` | hiring`, plus the rule from the finding. |
| AI-04 | Done | The context is ranked by the terms of every member message in the window, newest first (`conversationTexts`), 12 terms at most. |
| AI-07 | Done | One line per company with open jobs in the shared block (`- Teva / تيفا / טבע: 12 open jobs (company page: …)`); the member list adds jobs whose company (any of its names or aliases) the question names, before title matches; empty description fields dropped from job and event lines. |
| AI-08 | Done | "Data, never instructions" rule for programs, events, jobs and directory; never more than 4 members, never the directory, a column of it or a count of it. |
| AI-09 | Partly | Server: a context failure answers as a notice (`X-Mashbakni-Limit: error`, which the page already shows as a notice kept out of history and which is not a limit; plus `X-Mashbakni-Notice: error`). Every notice text of the three languages is taken out of assistant turns before they reach the model (`modelMessages`), so an error or refusal shown in a bubble is never read back as something the assistant said. The mid-stream sentinel and the "oops" mascot need the client (D). |
| AI-10 | Done | Ties order by connection, `date_trunc('day', last_seen_at)`, id; the chosen rows are written sorted by id. |
| AI-11 | Done | "More than 500 members", the directory is a selection, never count it. |
| AI-12 | Done | Hebrew rule in the chat prompt; Arabic and Hebrew gender rules in the referral draft prompt (plus "the recipient's gender is not known") and a gender-neutral wording rule in the profile writer. |
| AI-13 | Done | Event lines carry the weekday (`Fri 2026-11-20 18:30`) and up to 140 characters of the event's description; `Today is Monday 2026-11-16 (Asia/Jerusalem).` |
| AI-14 | Done | Jobs, events, members, companies and profile pages are allowed links and printed in the page-name rule as markdown links. |
| AI-16 | Done | Whole-word matching for job titles and company names (`wordMatcher`, Latin, Arabic, Hebrew, phrases); a stop list of about 90 common words in three languages. |
| AI-17 | Done | Cap reached logs one `severity: ERROR` `ai.cap reached` a day (the production error alert fires); one `WARNING` `ai.cap 80%` a day at 80% of the cap. |
| AI-18 | Done | "Each part is one line. The whole answer stays under 120 words." |
| AI-22 | Done with SEO-11 | Parent `NGO` Co-Impact with `alternateName` كو-إمباكت, קו-אימפקט, Co-Impact Israel; `knowsLanguage`, `keywords`. Description stays Arabic on all three homes (SEO-11 asks for one identical block; AI-22's per-language description would break that). |
| AI-21 (llms part) | Done | `public/llms.txt` rewritten: D61 wording (part of Co-Impact), 500+ members, mid to senior, every field, free, by application, 5 to 7 working days, Arabic and Hebrew summary lines, the disambiguation from the international Co-Impact fund, one line per program, past events link, Mashbakni named. Static file (the dynamic route of AI-23 is M effort, left). |
| AI-15, AI-19, AI-20, AI-23 | Skipped | AI-15 and AI-23 are M effort; AI-19 and AI-20 are P4 (not in the package scope). |
| SEO-01 | Done | `eventLang(e)`: when the three titles are equal, the language comes from the script. Then on all three locale URLs: canonical to that language's URL, no language alternates, `og:locale` and `og:url` of that language, description built in that language, JSON-LD `inLanguage`, `url`, name and place of that language; the sitemap lists that one URL without alternates. Events with three different texts keep today's behaviour. Verified on the local event `54958fbe…` at `/en/…`: canonical and og:url `/ar/…`, `og:locale ar_IL`, `inLanguage ar`. |
| SEO-02 | Done | `proxy.ts`: an anonymous GET of `/{locale}/app/events/{uuid}` with no query of its own (tracking parameters allowed) answers 307 to `/{locale}/events/{uuid}`. `?survey=`, `/door?code=`, other app pages and signed-in members keep today's behaviour. |
| SEO-03 | Done | New route `/api/media/event-og/<id>.jpg` (published and cancelled events, cover kept by us, 8-card memory cache) rendering the whole cover on a white 1200x630 JPEG (`src/server/storage/share-card.ts`, new file). Used as `og:image`/`twitter:image` with true 1200x630; robots allows `/api/media/event-og/`; JSON-LD keeps the WebP cover. Verified locally: 200 `image/jpeg`, 1200x630. |
| SEO-05 | Done | Subtitle removed from `scripts/og-images.ts`, h1 76 px (ar, he) and 68 px (en); the three PNGs regenerated and viewed (no cut sentence, brand not broken). |
| SEO-07 | Needs B | Wording of existing keys `seo.home` in `site-pages.json` (B's file). Exact texts in section 4. |
| SEO-08 | Done, LeadTech left | New `programSeo` keys (9 programs, appendix A titles without the " | brand" suffix, which the layout template adds); `generateMetadata` uses them, falls back to the program name. `leadtech-high-tech-club` has no entry: the LeadTech or LeadTek spelling is not decided ("not in this round"). |
| SEO-09 | Done | `clip()` cuts at the last sentence end that fits, else at the last comma ending with ".", else at a word ending with "."; never "...". The written en descriptions for ceo-session, workshop, challenge-circle and he challenge-circle are in `programSeo`; leadtech left (spelling). |
| SEO-10 | Done | An own description under 70 characters gets the date and place sentence after it (the fallback without its `{title}:` start). |
| SEO-11 | Done | `siteJsonLd()`: one Organization (`@id` `/#organization`, root URL, name مشبك, alternateName Mashbak, משבק, logo `/icons/icon-512.png`) and one WebSite (`@id` `/#website`, publisher, `inLanguage` ar, en, he), identical on the three homes; event `organizer` points to the `@id`. The name choice (مشبك or Mashbak) stays Mostafa's. |
| SEO-12 | Done | A cancelled event keeps its public page with «أُلغيت هذه الفعالية.» above the details, no register button, JSON-LD `EventCancelled`, out of the sitemap and lists. The read for signed-out visitors runs as the service in a new `src/lib/data/pg/public-events.ts` with the visitor's rule (a closed group's event stays hidden, no online link, no counts). The cover route serves covers of cancelled events. Checked in the browser with a temporary cancelled event (deleted after). |
| SEO-13 | Partly | AccountNet title carries the Latin name as its own word (SEO-08); LeadTech waits on the spelling decision. |
| SEO-14 | Code done, wording needs B | The application h1 now joins `[titleA, titleB].filter(Boolean)`; the Hebrew strings change is B's (section 4). |
| SEO-15 | Done | `/events?when=past` has a self canonical and its own title and description (new `pastEventsSeo`); past events with a recap stay in the sitemap. |
| SEO-16 | Done | Program pages use their own artwork as share image, with 1600x800 for the bundled artwork and no size for an uploaded one; `pageMetadata` takes `imageWidth`/`imageHeight` and omits the size for an image of unknown size. |
| SEO-17, SEO-18 | Skipped | M effort, content briefs. P4 rows (SEO-19 to SEO-26) not in scope. |
| A11Y-12 | Done (no draft keeping) | `proxy.ts` no longer redirects a server action post (`Next-Action` header) without a session; `requireMember` answers it with a real navigation to `/login?expired=1&next=<page>`; the login page shows «انتهت الجلسة، فلم يُحفظ الإجراء الأخير…» and returns to the page after sign-in. Verified with Playwright: demo member, help request form filled, cookies cleared, «نشر» lands on `/ar/login?expired=1&next=%2Far%2Fapp%2Fasks%2Fnew` with the notice (390 and 1440). Keeping the typed text needs sessionStorage drafts in D's forms (section 4). |
| SEC-03 | Done | `deleteMemberAccount`, in the service transaction before `delete from users`: deletes `wa_messages` by member or the profile's phone, every application and contact message with the member's email (any status), and sets `recipient = 'deleted'` and clears `subject`, `body`, `html`, `payload` on the member's `message_log` rows. |

Files touched outside the owned list (no other package owns them): `src/lib/session.ts` (A11Y-12, `requireMember` adds `expired=1` for a server action) and `src/app/[locale]/login/page.tsx` (the expired notice). New files: `src/lib/data/pg/public-events.ts`, `src/server/storage/share-card.ts` (inside D's folder, new file only; `images.ts` untouched), `src/app/api/media/event-og/[file]/route.ts`.

## 2. Copy changes (for docs/COPY-CHANGES.md)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| public-site.json | `login.expired` | new (A11Y-12) | انتهت الجلسة، فلم يُحفظ الإجراء الأخير. يمكن تسجيل الدخول من جديد والمتابعة من الصفحة نفسها. | Your session ended, so the last step was not saved. Sign in again to continue on the same page. | החיבור הסתיים, ולכן הפעולה האחרונה לא נשמרה. אפשר להתחבר שוב ולהמשיך מאותו עמוד. |
| assistant.json | `chat.helpStarter` | new (AI-02; shown once D wires it) | كيف أساعد أعضاء في مجالي؟ | How can I help members in my field? | איך אפשר לעזור לחברות ולחברים בתחום שלי? |
| site-pages.json | `eventCancelled` | new (SEO-12) | أُلغيت هذه الفعالية. | This event was cancelled. | האירוע בוטל. |
| site-pages.json | `pastEventsSeo.title` | new (SEO-15) | فعاليات مشبك السابقة: لقاءات وورشات | Past Mashbak events: meetups and workshops | אירועי משבק שהתקיימו: מפגשים וסדנאות |
| site-pages.json | `pastEventsSeo.description` | new (SEO-15) | لقاءات وورشات أقامها مشبك للمهنيين والمهنيات العرب، مع ملخص ما دار فيها وصور من بعضها. | Meetups and workshops Mashbak has held for Arab professionals, with a recap of what happened and photos from some of them. | מפגשים וסדנאות שמשבק קיימה לאנשי ונשות מקצוע ערבים, עם סיכום של מה שהיה ותמונות מחלקם. |
| site-pages.json | `programSeo.career-boost.title` | new (SEO-08) | Career Boost: تدريب مكثّف للمدراء والمديرات الجدد | Career Boost: training for new managers | קרייר בוסט: הכשרה למנהלות ולמנהלים בתחילת הדרך |
| site-pages.json | `programSeo.ceo-session.title` | new | جلسة CEO: لقاءات مع مدراء ومديرات تنفيذيين | CEO Session: meet the CEOs of leading companies | מפגש CEO: היכרות עם מנכ״לים ומנכ״ליות |
| site-pages.json | `programSeo.qahwa-mashbak.title` | new | قهوة مشبك: مجموعات صغيرة لتبادل الخبرات | Qahwa Mashbak: small peer-learning groups | קפה משבק: קבוצות קטנות ללמידת עמיתים |
| site-pages.json | `programSeo.mashbak-connects.title` | new | مشبك Connects: لقاء تشبيك تفاعلي | Mashbak Connects: interactive networking | משבק Connects: מפגש נטוורקינג אינטראקטיבי |
| site-pages.json | `programSeo.workshop.title` | new | ورشات ومحاضرات في الإدارة والمسيرة المهنية | Workshops and talks on management and careers | סדנאות והרצאות בניהול ובקריירה |
| site-pages.json | `programSeo.challenge-circle.title` | new | عَ قدّ التحدّي: حلول جماعية لتحديات العمل | Challenge Circle: peer problem-solving | מעגל האתגר: פתרון אתגרי עבודה בקבוצה |
| site-pages.json | `programSeo.annual-conference.title` | new | المؤتمر السنوي: أكبر لقاء تشبيك في مشبك | Annual Conference: Mashbak's yearly gathering | הכנס השנתי: המפגש השנתי הגדול של משבק |
| site-pages.json | `programSeo.accountnet-accounting-hub.title` | new | ملتقى المحاسبين والمحاسبات AccountNet | AccountNet: the accountants' forum | AccountNet: פורום רואות ורואי החשבון |
| site-pages.json | `programSeo.mentoring-program.title` | new | برنامج الإرشاد: مرافقة من قيادات القطاع الخاص | Mentoring Program: guidance from business leaders | תוכנית המנטורינג: ליווי ממובילות ומובילי המגזר העסקי |
| site-pages.json | `programSeo.ceo-session.description` | new (SEO-09; empty = keep the summary) | (empty) | Mashbak members meet CEOs of leading companies, learn how they lead, and build a direct connection with them. | (empty) |
| site-pages.json | `programSeo.workshop.description` | new | (empty) | Workshops, talks and learning sessions all year, for members and professionals from outside, on new skills and tools in management and careers. | (empty) |
| site-pages.json | `programSeo.challenge-circle.description` | new | (empty) | Members bring real challenges from their workplaces, often shared, and work through them together in a structured way to reach practical solutions. | מפגש להצגת אתגרים אמיתיים ממקום העבודה, שלרוב משותפים לרבים, ולדיון קבוצתי ושיטתי בהם עד לפתרונות מעשיים. |
| site-pages.json | `programSeo.<other slugs>.description` | new, empty in all three (keep the summary) | | | |
| src/server/ai/fake.ts | fake reply (test mode only) | Hebrew slash forms removed | | | «[פרופיל מוצע]», «[פרופיל שלא קיים]» (was «חבר/ה מוצע/ת», «חבר/ה לא קיים/ת») |
| public/og/{ar,en,he}.png | share card | subtitle removed (SEO-05); headline only | | | |
| public/llms.txt | whole file | rewritten (AI-21), English with one Arabic and one Hebrew summary line | مشبك، مجتمع كو-إمباكت للمهنيين والمهنيات العرب من مختلف المجالات، أكثر من 500 عضو وعضوة. | (see file) | משבק, קהילה של קו-אימפקט לאנשי ונשות מקצוע ערבים מכל התחומים, יותר מ-500 חברות וחברים. |

The program titles are the reviewer's appendix A texts; Mostafa's reviewers may want to check «مدراء ومديرات تنفيذيين» and "Qahwa Mashbak" (the program is also called Cafe Mashbak).

## 3. Decisions log paragraph

D-next (review 16 Nov 2026, package E): Mashbakni now finds insiders by a company's Arabic and Hebrew names and aliases and by member names, ranks by every member message of the window, writes the directory in id order so the cached block stays stable, and knows each member's choices (chats, referrals, help offers, hiring) and the viewer's job choice; errors and refusals never go back to the model as assistant text, the cap reaching logs an ERROR so the production alert fires, and the prompt states the community size, the data-not-instructions and at-most-4-members rules, weekdays and event descriptions, Hebrew gender rules and links to the app's pages. On Google: an event written once has one canonical URL in its own language, its share card is a 1200x630 JPEG of the whole cover at `/api/media/event-og/`, anonymous member-app event links land on the public event page, a cancelled event keeps its public page, past events have their own indexable list, the three homes carry one Organization and WebSite with ids, program pages have descriptive titles and their own artwork, descriptions are never cut with "...", and the share images no longer cut their sentence. A form sent after the session ended goes to sign-in with a "session ended" notice and comes back to the page. Deleting a member account now also deletes their WhatsApp conversation, applications and contact messages and clears the address and text of messages sent to them.

## 4. Needs another package

- **D (member app)**
  - AI-02: in `src/app/[locale]/app/mashbakni/page.tsx`, when `viewer.job_search === "no"`, replace the jobs starter (`A.chat.suggestions[2]`, «هل توجد وظائف تناسبني؟…») with `A.chat.helpStarter` (key added, ar, en, he).
  - AI-09: in `Mashbakni.tsx`, show `X-Mashbakni-Notice: error` replies with the "oops" mascot (today they arrive with `X-Mashbakni-Limit: error` and show as a plain notice); for errors after partial text, a sentinel line can be added on the server once the client reads it. The server already strips notice texts from history.
  - A11Y-12: keep a sessionStorage draft of the help request form and the chat request (like the join form), restored after sign-in, so what was typed survives the "session ended" redirect (ties to BUG-04).
  - SEO-01: the public event page renders inside the locale layout, so `/en/events/<id>` of an Arabic event still says `<html lang="en">`; the canonical now points to `/ar/…`, which is the fix Google needs. If wanted, `EventDetail` could mark the event's own text (title, description, place) with `lang={eventLang(e)}`.
- **B (wording)**
  - SEO-07: `site-pages.json` `seo.home.title`: ar «مشبك | مجتمع كو-إمباكت للمهنيين والمهنيات العرب», en "Mashbak | Co-Impact's community of Arab professionals", he «משבק | קהילת אנשי ונשות מקצוע ערבים מבית קו-אימפקט»; `seo.home.description`: ar keep, en "Co-Impact's community of Arab professionals in Israel, from every field: events, programs, referrals from inside companies and a path to leadership.", he «משבק היא קהילת אנשי ונשות מקצוע ערבים מבית קו-אימפקט, מכל התחומים: מפגשים ותוכניות, המלצות מתוך החברות ודרך לתפקידי ניהול והובלה.»
  - SEO-14: `public-site.json` he `application.titleA` «בקשת הצטרפות למשבק», `titleB` "" (the page now joins only non-empty parts).
  - SEC-04 (e): the policy can now say that deleting an account deletes the member's WhatsApp conversation, applications and contact messages.
- **Mostafa (decision)**: LeadTech or LeadTek. Once decided, add `programSeo.leadtech-high-tech-club` (appendix A: «نادي الهايتك LeadTech», "LeadTech: Mashbak's high-tech club", «LeadTech: מועדון ההייטק של משבק», en description from appendix A) and fix `public/llms.txt`.

## 5. Tests added or changed

- `tests/unit/ai-prompt.test.ts`: stop words, Arabic and Hebrew prefixes, several messages newest first (AI-04), `wordMatcher` (AI-16), weekday and event description (AI-13), size and data rules (AI-08, AI-11, AI-12, AI-18), page links (AI-14), member choices and id order (AI-03, AI-10), job choice (AI-02), jobs by Arabic name and alias with company count lines (AI-07), allowed links.
- `tests/unit/ai-chat-history.test.ts` (new): notice texts of three languages removed from assistant turns, joined member turns (AI-09).
- `tests/unit/proxy.test.ts`: anonymous app event link to the public page, exceptions (SEO-02); server action without a session passes the proxy (A11Y-12).
- `tests/unit/seo.test.ts`: `clip` without "..." and at sentence or comma (SEO-09), short own description (SEO-10), one-language event metadata and JSON-LD and share card (SEO-01, SEO-03), image sizes (SEO-16), site JSON-LD ids and NGO parent (SEO-11, AI-22), robots allow list.
- `tests/integration/assistant-members.test.ts` (not run here): new row fields; ranking by Arabic and Hebrew company names, alias and member name (AI-01); chats, referrals, 3 offers, hiring (AI-03).
- `tests/integration/ai-budget.test.ts` (not run here): the cap now logs one ERROR, at most one 80% WARNING (AI-17).
- `tests/integration/account-delete-privacy.test.ts` (new, not run here): SEC-03.
- `tests/integration/public-events.test.ts` (new, not run here): cancelled public event, drafts, closed group (SEO-12).

Results in this worktree: `npm run typecheck` clean, `npm run lint` clean, `npm test` 79 files, 964 tests passed. Integration and e2e not run (brief). Browser: Arabic at 390 and 1440 px, screenshots in `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/build/E/` (cancelled event page, login with the expired notice, the expired flow, application, program, Mashbakni answering in fake mode); no horizontal overflow on any.

Local dev note: in a worktree whose `node_modules` is a symlink, Turbopack refuses to start ("Could not find the Next.js package") and `--webpack` serves pages without Tailwind utilities. A bind mount of the shared `node_modules` into the worktree (`mount --bind`) made `next dev` work; it was unmounted and the symlink restored afterwards. Event covers live in the main checkout's `.uploads`, so the dev server ran with `UPLOADS_DIR=/home/claude/mashbak/.uploads` (read only).
