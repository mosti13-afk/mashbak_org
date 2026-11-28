# Package D: member app, accessibility and speed (review of 16 Nov 2026)

Builder D, worktree `/home/claude/mashbak/.claude/worktrees/agent-a2a83bb5caf2ab26a`. Typecheck, lint and unit tests (80 files, 965 tests) pass. Integration and e2e suites were not run (shared databases); the tests I wrote or changed are listed in section 5. Browser checks on my dev server (port 3104, local demo data), Arabic at 390 and 1440 px plus Hebrew and English samples and 320 px for the public header; screenshots in `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/build/D/`.

## 1. Findings

| ID | Status | What was done |
|---|---|---|
| UX-02 | Done | `listMembers` `q` also matches the member's company by `name`, `name_ar`, `name_he`, `sector` and `aliases` (`src/lib/data/pg/members.ts`). The live search and the Home field use the same query. Checked: «تيفع», «إنتل», «pharma» now find the members (were «لا نتائج»). Integration test added |
| UX-03 | Done | Stored list values shown in the page's language: fields of work and cities through a new `src/i18n/messages/place-names.json` (81 fields, 116 localities, en and he; an admin label in Admin > lists still wins), onboarding answers (offers, goals) through their option index (`src/lib/member-labels.ts`). Used on the Members filters and cards, the member profile, event attendees, group members and the profile form lists. Stored keys stay Arabic. No migration: the names live in code, so fresh, test and production databases all get them. Localities I was not sure of (البياضة, بيت نقوبا, طلعة عارة) stay Arabic |
| UX-04 | Done | «يمكن طلب» chips removed from the profile. Under the primary button, when the member is open to referrals and their company has open jobs: «للتوصية: من صفحة إحدى وظائف {company} أدناه.» |
| UX-05 | Done | Home "your experience can help here" (next step `give` and helpee rows) links to `/members/{id}?offer=1`; there the button and dialog title read «عرض دردشة 20 دقيقة» and the message starts with «مرحبًا {first}، رأيت أن هدفك {goal}...» (goal in the page's language; a shorter sentence when the member listed no goal). Same request type |
| UX-11 | Done | Mentors block removed from Members. On phones the three lists (field, region, help) open under one «تصفية» button (`FoldOnPhone`), open from the start while one of them is chosen; from `sm` they show as before. Search and the four chips stay |
| UX-12 | Done | Hints removed from Events, Jobs and Activity; the Members hint stays (see PERF-11). Their strings are now unused (section 4) |
| UX-18 | Done | No visible tags field on the help request form; a hidden `tags` input only when the page is opened with `?tags=` (group page) |
| UX-20 | Done | The «الترتيب منصف...» line removed from the job and company pages (string now unused) |
| BUG-04 | Done (other mechanism) | New `KeptForm` (`src/components/ui/KeptForm.tsx`): named fields go to sessionStorage on submit and are put back when the page returns with `?error=`, then removed. Used by the profile form, share a job, the referral box (message, insider, CV choice) and the chat request. Chosen over converting the server-rendered profile form to `useActionState` (would ship the whole dictionary to the client). Phone input gets `pattern="[+0-9 \(\)\-]{9,20}"` (escaped for the browser's `v` flag). Whitespace-only `required` fields: not changed |
| CON-05 | Partly | `ConfirmButton` added to `components/ui/client.tsx` and used for cancelling a held seat (leaving the waitlist stays one tap) and withdrawing a referral (job page and Activity). The re-export from `components/admin/DeleteButton.tsx`, the calendar `confirm()` and removing `SubmitButton`'s `confirm` prop are in Admin files (section 4) |
| CON-07 | Partly | `nameFor(p, locale)` in `src/lib/names.ts` (same rule as `displayName`, accepts `full_name_*` and `name_*`), used in the door page. Other inline pickers are outside my files (section 4) |
| A11Y-01 | Done | Focus outline navy on light surfaces, mint inside `.bg-navy`, `.bg-navy-deep`, `.bg-navy-ink`, `.mesh`, `.bubble-me`. Switch and chip focus rings navy with an offset. Elements with `tabindex="-1"` (focused headings, `main`) show no frame: the unlayered rule had been overriding their `outline-none` |
| A11Y-02 | Done (member pages) | `generateMetadata` on every member page: tab pages use the words of their h1 (`src/lib/member-titles.ts`), detail pages the member's name, the event title, «job · company», the company, the group and the post title (one cached read shared with the page). Also UX-16's h1 part: asks, groups and companies pages now name their tab |
| A11Y-03 | Done | Public header `gap-2 sm:gap-4`; below 375 px the sign-in button reads «دخول». Menu button visible at 320 px in ar and en |
| A11Y-04 | Done | `scroll-padding-bottom: 96px` below 1024 px; the hidden sticky join bar is `inert` |
| A11Y-05 | Done | WhatsApp buttons (profile, Activity, My network) navy-deep on the WhatsApp green |
| A11Y-07 | Done | `Dialog`: `aria-labelledby` its title, 44 px close button named «إغلاق» / "Close" / «סגירה», the first field takes the focus with the caret after any text |
| A11Y-08 | Done | Join form: the new step's heading takes the focus; smooth scroll only without reduced motion |
| A11Y-09 | Partly | Public phone menu: everything behind it is `inert` while open (checked: Tab never reaches the page behind). Admin menu is in `NavLinks.tsx` (section 4) |
| A11Y-10 | Partly | Skip link and `main#main-content` in the member app. Admin `Shell.tsx` is package C's |
| A11Y-11 | Done | `ResultStatus`: one always-present `role="status"` under the filters on Members and Jobs (count, or the empty title spoken), and the empty result on Companies |
| A11Y-13 | Done | Conversation is no longer a live region; one sr-only status says Mashbakni's "thinking" label while busy and the whole answer once it ends. Thinking dots `role="img"` |
| A11Y-14 | Done, for Mostafa to know | The bottom-bar ring turns once (5 s) when a page opens, then stays still; the idle blink runs once. Mascot drawing unchanged. This changes the 14 Nov "turns every 6 seconds" wording in DOMAIN-RULES (package B) |
| A11Y-15 | Done | Switch off track `#7d8d99`; search placeholder `ink-2` |
| A11Y-18 | Done | `langOf()` (`src/lib/text-lang.ts`): `lang="en"` on job titles, company and place in job rows, member headlines, companies and cities on cards and the profile, the job page title and the company page title |
| UI-06 | Done (my files) | Tokens `danger`, `danger-deep`, `danger-soft`, `danger-line`, `amber-soft`, `amber-line`; `.btn-danger`, `.badge-red` and `.dot` use them; literals replaced in member pages, account, uploads, onboarding, referral, profile writer, counted text, cards, join form, site sections, group post button. Remaining literals are in Admin, `ui/index.tsx`, `NavLinks.tsx`, `login`, `unsubscribe` (section 4) |
| UI-08 | Done (member) | Profile completion 16/14 px, event cancellation note `t-small`, install row 16/14 px |
| UI-09 | Done | `--text-xs--line-height` and `--text-sm--line-height` 1.6 in `@theme` (covers Admin); testimonial headline and closing band body at 1.6 |
| UI-11 | Done | Group page sections 32 px apart (measured), one dashed empty line for events, posts and members, post button on `sand` tokens |
| UI-12 | Done | No kind badge on help request rows; "managerial" is a word in the job row's meta line; at most two badges per job row (closed, waiting, accepted, insiders, partner, in that order) |
| UI-15 | Skipped | Mostafa's call (Rubik for Hebrew bold vs no synthesized bold); no Rubik files in the repo |
| UI-16 | Done (member) | `src/app/[locale]/app/loading.tsx` (title bar and three rows, still under reduced motion, spoken «جارٍ التحميل»); bottom bar and sidebar icons dim while their page loads (`useLinkStatus`). Checked: live search keeps the focus and caret with the boundary in place. Admin `loading.tsx` is package C's |
| UI-17 | Not done | The program cards are inline in `(site)/our_programs/page.tsx` (package E) |
| UI-22 | Done (my files) | `font-semibold` to `font-bold` in member, form, site and layout files (Admin and `ui/index.tsx` still have it) |
| UI-25, AI-26 | Done | The two findings disagree; the subtitle now shows once per device: in the header from `sm`, under the greeting on phones |
| PERF-01 | Done | `experimental.inlineCss` removed. Local production builds, demo member session: `/ar` HTML 327,974 B raw / 62,548 B gzip before, 111,569 / 22,717 after; `/ar/app` 53,464 to 13,679 B gzip; `/ar/app/members` 57,815 to 19,113 B gzip. The CSS is now 2 files, 19,698 B gzip together, immutable and cached. Not measured: Lighthouse LCP on production `/ar` (the finding's guard: put the flag back if public LCP worsens by more than 150 ms) |
| PERF-02 | Done | At upload an event photo also gets `-800.webp` (whole) and `-160.webp` (square), written by `putObject` so the upload routes are untouched; deleting a photo deletes its copies; `readObject` answers a missing copy with the original, so photos from before need no script. Event rows use `-160`; `EventCover` uses `srcSet` 800w/1600w and `-160` for the blurred background |
| PERF-03 | Done | `EventCover` is a fixed frame (`aspect-[4/3]` card, `aspect-[16/10]` page, same height caps), the photo `object-contain` inside it: still whole, nothing moves |
| PERF-06 | Done (file only) | Migration `0033_member_speed.sql`: `ask_replies_member_idx`; `drop index if exists profiles_search_idx` (PERF-20 confirmed by grep: no `to_tsvector` in `src`) |
| PERF-07 | Done | `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` on `/media`, `/brand`, `/icons`, `/avatars`, `/og`, `/videos` |
| PERF-08 | Done | Service worker: cache first only for `/_next/static/` and `/fonts/`; other images stale-while-revalidate. `VERSION` bumped to `mashbak-v2-3` |
| PERF-10 | Partly | Avatars get `-128.webp` at upload (same mechanism). Using it needs `Avatar` in `ui/index.tsx` (package C, section 4) |
| PERF-11 | Done | "Got it" kept in the `mbk_hints` cookie and read on the server, so the hint is in the first HTML or absent; a hint closed before (localStorage) is moved to the cookie on first view |
| PERF-12 | Done | Quicksand 400 preloaded on Arabic pages |

Also done because they sat in the same lines: UX-16 h1 of asks, groups and companies (see A11Y-02); `aria-hidden` on several decorative icons I touched.

## 2. COPY-CHANGES rows

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| member-extra.json (new) | profile.referralLine | New (UX-04) | للتوصية: من صفحة إحدى وظائف {company} أدناه. | For a referral: open one of the {company} jobs below. | להמלצה: דרך אחת המשרות של {company} למטה. |
| member-extra.json | profile.offerChat | New (UX-05) | عرض دردشة 20 دقيقة | Offer a 20-minute chat | הצעה לשיחה של 20 דקות |
| member-extra.json | profile.offerText | New (UX-05) | مرحبًا {first}، رأيت أن هدفك {goal}. مررت بهذه الخطوة ويسعدني أن أشاركك تجربتي في دردشة قصيرة. | Hi {first}, I saw your goal is {goal}. I have been through this step and would be glad to share my experience in a short chat. | היי {first}, ראיתי שהמטרה שלך היא {goal}. עברתי את השלב הזה ואשמח לשתף מהניסיון שלי בשיחה קצרה. |
| member-extra.json | profile.offerTextNoGoal | New (UX-05, member without a goal; my wording) | مرحبًا {first}، رأيت ملفك في مشبك. يسعدني أن أشاركك تجربتي في دردشة قصيرة. | Hi {first}, I saw your profile on Mashbak. I would be glad to share my experience in a short chat. | היי {first}, ראיתי את הפרופיל שלך במשבק. אשמח לשתף מהניסיון שלי בשיחה קצרה. |
| member-extra.json | confirm.keep | New (CON-05, the dialog's way back) | رجوع | Back | חזרה |
| member-extra.json | confirm.cancelRegTitle | New (CON-05) | إلغاء التسجيل؟ | Cancel your registration? | לבטל את ההרשמה? |
| member-extra.json | confirm.cancelRegBody | New (CON-05) | يُتاح مقعدك لمن ينتظر، وقد لا يعود متاحًا. | Your seat goes to the waitlist and may not come back. | המקום יעבור לרשימת ההמתנה ואולי לא יתפנה שוב. |
| member-extra.json | confirm.withdrawTitle | New (CON-05, my wording) | سحب طلب التوصية؟ | Withdraw this referral request? | למשוך את בקשת ההמלצה? |
| member-extra.json | confirm.withdrawBody | New (CON-05, my wording) | يُلغى الطلب ولا يبقى بانتظار الرد. يمكن إرسال طلب جديد لاحقًا من صفحة الوظيفة. | The request is cancelled and no longer waits for an answer. You can send a new one later from the job page. | הבקשה תבוטל ולא תמתין עוד לתשובה. אפשר לשלוח בקשה חדשה מאוחר יותר מדף המשרה. |
| ui-client.json (new) | close | New (A11Y-07, dialog close button; was "close" in English everywhere) | إغلاق | Close | סגירה |
| ui-client.json | loading | New (UI-16, spoken only) | جارٍ التحميل | Loading | בטעינה |
| place-names.json (new) | fields.*, cities.* | New (UX-03): English and Hebrew names of the 81 fields of work and 116 localities of the join form lists, keyed by the stored Arabic word ("a - b" written "a-b"). For a reviewer to read through, especially the Hebrew locality names | (the stored word) | e.g. Accounting, Haifa, Shefa-Amr | e.g. חשבונאות, חיפה, שפרעם |
| (pages) | asks, groups, companies h1 | Existing labels reused: the h1 names the tab (UX-16) | طلبات مساعدة / المجموعات / الشركات | Help requests / Groups / Companies | as in the dictionary |
| (all member pages) | document title | Built from existing h1 words plus « \| مشبك» (A11Y-02) | | | |

No existing string was edited.

## 3. Decisions log paragraph

D-review-16 Nov, package D (member app, accessibility, speed): the stylesheet is a file again (inlineCss off: member home HTML 53 to 14 KB gzip); uploaded photos get small copies (event 800 and 160, avatar 128) written by the storage layer, and a missing copy is answered with the original, so older photos need no script; the event photo sits in a fixed frame, still whole. Member search finds people by their company's Arabic and Hebrew names, aliases and sector. Stored fields, cities and onboarding answers show in the page's language from a names file (admin labels still win). Forms refused by the server keep what was typed through a session copy (`KeptForm`) instead of `useActionState`. Help requests have no tags field; a member who gives opens a profile in "offer a chat" mode with a first sentence written; profiles lose the dead "can be requested" chips. Cancelling a held seat and withdrawing a referral ask first. Accessibility: navy focus outline, page titles on every member page, skip link, dialogs named, live regions for search results and Mashbakni, `lang="en"` on English text; the Mashbakni ring turns once per page instead of every 6 seconds and the blink runs once (WCAG 2.2.2). The Members filters fold under one button on phones, the mentors block and three of four section hints are gone, and a light loading frame shows on every tap.

## 4. Needs another package

- **C (Admin, `ui/index.tsx`, `NavLinks.tsx`, `Shell.tsx`)**:
  - CON-05: replace `ConfirmButton` in `components/admin/DeleteButton.tsx` with `export { ConfirmButton } from "@/components/ui/client";` (same props plus an optional `confirmLabel`), switch the calendar disconnect (`admin/events/page.tsx:55`) to it, then remove the `confirm` prop of `SubmitButton` (`components/ui/client.tsx`; only that Admin call uses it).
  - PERF-10: in `Avatar` (`ui/index.tsx`) use `mediaVariant(src, 128)` from `@/server/storage/names` when `size <= 64` (the copy exists for new uploads; older ones are served whole under the same name).
  - A11Y-09: `AdminMenu` Escape, focus into the sheet, focus return, and `inert` on the page behind (same as `MobileMenu` in `HeaderClient.tsx`).
  - A11Y-10: skip link and `main#main-content tabIndex={-1}` in `Shell.tsx` (copy from `app/[locale]/app/layout.tsx`).
  - UI-16: `src/app/[locale]/admin/loading.tsx` can be `export default function Loading() { return <LoadingRows />; }` (`LoadingRows` in `components/ui/client.tsx`).
  - UI-06 and UI-22: red literals and `font-semibold` remain in Admin pages, `components/admin/*`, `ui/index.tsx` (`Notice` red, `#6b5000`) and `NavLinks.tsx` (`#d64545` dots: use `bg-danger`).
  - CON-07: use `nameFor` from `@/lib/names` in `admin/programs/[id]/page.tsx:25` and `admin/events/[id]/page.tsx:188,297`.
- **A (notify)**: CON-07 in `server/notify/index.ts:203` and `notify/bulk.ts:76` (Hebrew emails greet with the Arabic name today).
- **E (AI, public pages)**: CON-07 in `server/ai/pitch.ts:16` and `ai/prompt.ts:43`; UI-17 (programs list on phones) lives in `(site)/our_programs/page.tsx`; PERF-21 (immutable cover cache) would also suit the new `-160`/`-800` names in `api/media/event`.
- **Unowned**: CON-07 in `src/lib/wa-opening.ts:11` and `server/notify/campaign-audience.ts:50,84`; UI-06 literals in `src/app/[locale]/login/page.tsx` and `unsubscribe/page.tsx`.
- **B (wording)**: strings now unused, for CT-34 once merged: `guidance.hub.hints.events`, `.jobs`, `.activity`; `guidance.hub.mentors`; `guidance.profile.openTo`, `.openChat`, `.openReferral`, `.openMentoring`; `member-area.job.insidersSub`; `member-area.asks.tags`; `member-engagement.asks.tagsPh`, `.tagsHint`. DOMAIN-RULES: the Mashbakni ring now turns once when a page opens (A11Y-14); the Members page has no mentors block (UX-11); help requests have no tags field (UX-18).
- **Main session**: `src/app/mashbakni.css` was not in any package's list; I changed only the two animation iteration counts (A11Y-14). Turbopack's dev server does not start with a symlinked `node_modules` outside the worktree ("Could not find the Next.js package"); I used a hard-linked copy (`cp -al`), which is gitignored.

## 5. Tests

- Unit (new, run, pass): `tests/unit/review-d.test.ts` (nameFor, langOf, list labels and the names file, variant names and URLs), `tests/unit/storage-variants.test.ts` (copies written, read fallback, deleted with the photo, none for a non-image).
- Integration (new, not run): `tests/integration/member-search-companies.test.ts` (search by company Arabic and Hebrew names, alias, sector; Teva by «تيفع» and its sector when the seed is loaded).
- E2E updated for intended changes (not run): `asks.spec.ts` (tags come with `?tags=`, hidden), `d69.spec.ts` (no tags field; open the phone filter fold), `d67.spec.ts` (open the fold on phones; an English offer reads in Arabic on the Arabic page), `directory.spec.ts` (no "can be requested" chips), `events.spec.ts` and `referral.spec.ts` (confirm in the dialog), `product-review.spec.ts` (header sign-in label read as visible text).
- Migration `0033` not applied anywhere.
