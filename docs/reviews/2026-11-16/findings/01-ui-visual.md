# Review 01: UI and visual design (findings, 16 Nov 2026)

Reviewer 01, local app http://localhost:3000 (demo data), Arabic first at 390 and 1440 px, sweeps at 360 and 768, Hebrew and English spot checks. 44 screens measured from the DOM (`getComputedStyle` over every visible text node, every button, every card), 88 full-page and 88 first-screen screenshots.
Evidence folder: `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/review/01/` (screenshots in `shots/`, raw measurements in `metrics.json`, scripts `measure.js`, `sizes.js`, `spacing.js`, `extra.js`, `ck2.js`). Paths below are relative to that folder.

## 1. Verdict

The member app and public site look like one calm, finished product: one token set, one button shape (12 px corners on 674 of 784 measured buttons), clean logical CSS, and no page overflows at 360, 390, 768 or 1440 except one Admin card. What holds it back from a 9 is drift at the edges, mostly in Admin and in mixed-direction text.
1. **Admin uses its own look**: navy-filled tabs that hide 2 of 5 tabs on a phone, Tailwind's default sizes (18, 24, 30 px), red delete labels on every row, and a settings page of raw keys and JSON.
2. **Mixed Arabic and Latin text**: margins land on the wrong side of `dir="ltr"` spans ("1992-04-1134", "(0%)0"), and English titles drift to the far edge of their rows.
3. **Small leaks from the system**: 9 hard-coded reds and ambers with no token, 6 hand-made error boxes, 13 and 15 px text back in the member app, and faux-bold Hebrew headings.

## 2. Score

**7.5 / 10.** To reach 9: put Admin on the member app's components (`.seg` tabs, the 12/14/16/20/28 scale, one primary per screen), add the danger and amber tokens and one `Notice`, fix the `dir="ltr"` margin and alignment patterns in one pass, and give Hebrew a real bold face.

## 3. Findings

| ID | Severity | Verdict | Where | Evidence | Recommendation | Effort |
|---|---|---|---|---|---|---|
| UI-01 | P2 | Change | Admin tabs, all pages that use `Tabs`: `src/components/ui/index.tsx:118-131`; worst on `/ar/admin/notifications` (5 tabs) at 390 | Verified: at 390 the tab row is `overflow-x-auto`, scrollWidth 593 vs clientWidth 356; tab positions «القوالب» L-71 R11 and «سجل الإرسال» L-216 R-75, so the templates and send-log tabs cannot be seen on a phone and «إرسال واتساب» is cut (`shots/notif-390-fold.png`). The active tab is a navy fill (`bg-navy text-white`), the same look as the primary button. On the admin event page that gives three navy blocks in one screen: «تعديل الفعالية», the active tab «الحضور», «تفعيل الإرسال التلقائي» (`shots/x-adevent-att-390.png`). The member app uses `.seg` (white surface on haze); `globals.css:195` says the dark fill is kept for the one main action. | One tab look everywhere. `Tabs` renders `<nav className={clsx("seg mb-5", items.length > 3 && "max-sm:grid max-sm:grid-cols-2")}>` and each link uses `aria-current="page"` (the `.seg > [aria-current]` rule gives the white active state); drop `bg-navy text-white` and `rounded-full`. Count pill inside a tab: `badge badge-mint py-0` (12 px, not 11). With 5 tabs the phone shows 3 rows of 2, nothing hidden; from `sm` it is one row. | S |
| UI-02 | P2 | Change | Admin > Site settings `/ar/admin/settings` | Verified: 30 rows, each an uppercase key in monospace (`HERO_FACTS`, `MAX_CURRENT_INTERESTS_SELECTIONS`, `WHY_MASHBEK_SECTION`, note the misspelling), opening to JSON textareas at 12.5 px (`shots/settings-1440.png`). The only Admin screen that looks like a developer tool, in an Arabic interface. | Group and name the rows; keep the key as a small hint. Order: «نصوص الصفحة الرئيسية» (HERO_SECTION, HERO_FACTS, HOW_IT_WORKS_SECTION, JOIN_CTA_SECTION), «صفحة عن مشبك» (ABOUT_PLATFORM_SECTION, VISION_MISSION_SECTION, PRINCIPLES_SECTION, OUR_VALUES_SECTION, WHY_MASHBEK_SECTION), «التواصل» (CONTACT_INFO, WORKING_HOURS), «حدود الاختيار في الملف» (the 10 MIN_/MAX_ keys, shown as number inputs in a 2-column grid), «الحماية والمهل» (SPAM_*, CONTACT_REQUEST_COOLDOWN_DAYS, CANCELLATION_DEADLINE_HOURS, JOB_AUTO_EXPIRE_DAYS), «عام» (DEFAULT_LANGUAGE, CLIENT_REGISTRATION_OPEN as a switch). Row: `<p class="row-title">` Arabic label, `<p class="hint font-mono" dir="ltr">HERO_FACTS</p>` under it. Mockup below. Labels go through `COPY-CHANGES.md`. | M |
| UI-03 | P3 | Change | Logical margin on a `dir="ltr"` element: `admin/applications/page.tsx:90`, `admin/page.tsx:176`, `admin/messages/page.tsx:63`, `admin/dropdowns/page.tsx:48` | Verified: an applicant's age reads «1992-04-1134» (age 34 glued to the birth date) (`shots/x-applications-1440.png`); the funnel on Admin overview reads «(0%)0» (`shots/admin-1440.png`). Cause: `ms-2` on a `dir="ltr"` span resolves to margin-left, the side away from the Arabic neighbour. | Put the gap on the parent, not on the LTR child: `<span className="inline-flex items-baseline gap-2"><span>{age}</span><span dir="ltr" className="text-[12px] text-mist">{dob}</span></span>`. Same for the funnel (`inline-flex gap-1`), the phone in Messages (`gap-3` on the row) and the dropdowns badge. Rule for the codebase: no `ms-*`/`me-*` on an element that carries `dir`. | S |
| UI-04 | P3 | Change | Mixed-direction alignment: job page title `app/jobs/[id]/page.tsx:82`; Admin overview recent applications `admin/page.tsx:73-74`; Admin jobs title column | Verified: on the job page the English `h1` («Engineering Manager, Infrastructure») sits on the left while the logo, the company link and the meta line sit on the right (`shots/job-390.png`). On Admin overview the Latin names («Reem Haj», «Majd Hamdan») start about 250 px from the edge where the Arabic names start (`shots/admin-1440.png`). Cause: `dir="auto"` without the `.bidi` (match-parent) rule that `.row` already uses (`globals.css:173`). | Add `bidi` to every `dir="auto"` title or name that sits in a right-aligned block: the job `h1`, both `<p dir="auto">` in the recent-applications rows, the Admin jobs title cell. Long descriptions (`whitespace-pre-line` paragraphs) stay as they are; left-aligned English body text is right. | S |
| UI-05 | P3 | Change | Admin > Notifications > «إرسال تجربة»: `src/components/admin/TestSendForm.tsx:47` | Verified: at 390 the channel switch is wider than its card (fieldset L-10 R353, form scrollWidth 383 vs 326 at 360); «رسالة نصية» is cut off and «البريد الإلكتروني» shows as «البريد الإ...» (`notif-fieldset.png`). The only element that overflowed in the 360 and 768 sweep of 19 pages. Cause: a `<fieldset>` has `min-inline-size: min-content` by default. | `<fieldset className="min-w-0">`. Better: reuse `.seg` with `role="radiogroup"` so the switch matches every other one. | S |
| UI-06 | P3 | Add | Colour tokens: `globals.css:17-49` and 20+ components | Verified with `grep -rnoE "#[0-9a-fA-F]{6}" src/components src/app`: reds `#b3261e` (14), `#8f1e18` (17), `#9b1c13` (6), `#d64545` (nav dot), `#d93a2b` (`.dot`), `#FF6B6B`; four almost identical red surfaces `#fdeceb` `#fdecea` `#fdf3f2` `#fde7e5`; three ambers `#7a5a00` `#7a4b00` `#6b5000` beside the `sand-ink` token `#7a5600`; group post button `bg-[#fff4dc] text-[#7a4b00]` instead of `sand`; WhatsApp preview link `#027eb5`. In use: two different reds for unread markers on the same screen (bottom bar dot vs count `.dot`). | Add to `@theme`: `--color-danger: #b3261e; --color-danger-deep: #8f1e18; --color-danger-soft: #fdeceb; --color-danger-line: #f3c4bf; --color-amber-soft: #fdf6e3; --color-amber-line: #f0dca0;` and use `sand-ink` for every amber text. Replace all literals; `.dot` and the nav dots both use `bg-danger`. Remove `#fdecea`, `#fdf3f2`, `#fde7e5`, `#9b1c13`, `#d64545`, `#d93a2b`, `#FF6B6B`, `#7a5a00`, `#7a4b00`, `#6b5000`, `#fff4dc` from components. | M |
| UI-07 | P3 | Change | Error boxes: `login/page.tsx:121`, `unsubscribe/page.tsx:63`, `forms/ApplicationForm.tsx:122`, `site/sections.tsx:168`, `app/OnboardingWizard.tsx:122`, `admin/settings/page.tsx:34` | Verified by reading the code: 6 hand-made red boxes with 3 corner radii (12, 14, 14 px), 3 text colours (`#b3261e`, `#8f1e18`), 3 weights (400, 600, 700) and 2 sizes, while `Notice tone="red"` exists (`ui/index.tsx:103`). | Every error box is `<Notice tone="red">` (with `role="alert"` added inside `Notice` for the red tone). `Notice` itself uses the UI-06 tokens and `text-[14px]` (not `text-sm`), `font-bold` (600 renders as Heavy in Arabic anyway, see UI-22). | S |
| UI-08 | P3 | Change | Type scale. Member app: `ProfileCompletion` (13 px, 15 px), event cancellation note (13 px). Admin: `text-lg` (18), `text-2xl` (24), `text-3xl` (30), `text-[11px]`, `text-[15px]` | Verified (`sizes.js` over 21 screens): sizes outside 12/14/16/20/28/32 in the member app: 15/700 «إكمال الملف», 13/400 and 13/700 under it, 13/400 «يمكن إلغاء التسجيل…» on the event page. D52 brought member text onto the scale; D81 added it back. Admin: 18 px on 26 elements (section headings and event titles), 24 px date numbers and «7 من 14» figures, 30 px stat numbers, 11 px counts. | Member: profile bar title `text-[16px] font-bold`, its two lines `text-[14px] leading-6`; event note `t-small`. Admin: section `h2` = `t-h2` (20), event titles `text-[16px] font-bold`, stat numbers `text-[28px] leading-none`, date tile numbers `text-[20px]`, counts `text-[12px]`. After that Admin uses the same five sizes as the app. | S |
| UI-09 | P3 | Change | Arabic line height: Admin `text-sm`/`text-xs` (Tailwind default 1.43 and 1.33); home testimonial quotes and the closing band on public pages (20 px at 1.4) | Verified: 30+ multi-line Arabic paragraphs under 1.5 (`metrics.json` `lowlh`): Admin overview hints 12/1.33, applications 12/1.33, notifications 12/1.33 and 14/1.43; home quotes «من علاقات مشبك قدرت أوصل…» 20/1.4; «مجتمع من المهنيين والمهنيات العرب يبنون…» 20/1.4 on About, Programs, FAQ and Contact at 1440. | One change in `@theme` covers Admin: `--text-xs--line-height: 1.6; --text-sm--line-height: 1.6;`. Quotes and closing band: `leading-[1.6]`. Headings keep 1.2 to 1.4. | S |
| UI-10 | P3 | Change | Public About page headings: `/ar/about` at 1440 | Verified: `h1` «عن مشبك» 40 px, and seven `h2` at 40 px («مبادئنا», «قيمنا», …), the first `h2` at 20 px. The page title does not outrank its sections. | Public scale: page `h1` `text-[32px] md:text-[48px] leading-[1.2]`; section `h2` `text-[28px] md:text-[32px] leading-[1.3]`; the home hero keeps 40/56. Apply to About, Programs, FAQ, Contact, legal pages (same classes). | S |
| UI-11 | P3 | Change | Group page `/ar/app/groups/[slug]`: `app/groups/[slug]/page.tsx:58-87`, `shell/page.tsx:118` | Verified: 0 px between the group sections («منشورات المجموعة» and «أعضاء المجموعة» start right under the previous empty line) (`spacing.js`, `shots/group-390-fold.png`). Cause: `SectionHeader` has `first:mt-0` and is the first child of each `<section>`. Three empty treatments on one page (two `t-small` lines and one `EmptyState`), and an off-token post button. | Wrap the sections: `<div className="mx-auto max-w-3xl space-y-8">` (header keeps `mb-5`). Empty events and posts: `<p className="t-small rounded-[20px] border border-dashed border-line bg-white px-4 py-3">`. Post button: `btn btn-secondary w-full` (or `bg-sand text-sand-ink`, tokens only). | S |
| UI-12 | P3 | Remove | Badges on list rows: `v2.tsx:76`, `v2.tsx:138` | Verified on `/ar/app/asks`: «طلب مساعدة» on 4 of 4 rows (since D69 every post is a help request, so the badge says nothing). On `/ar/app/jobs`: 21 rows, up to 3 badges each; «دور إداري» (managerial) and «شريكة كو-إمباكت» (partner) use the same `badge-navy` for two unrelated meanings (`crop-jobs-390.png`). | Remove the kind badge from `AskRow` (keep `badge-gray` «مغلق» for closed only). Managerial becomes text in the meta line: «تل أبيب-يافا · دور إداري» (no badge). Badge meanings, fixed: mint = people at Mashbak or accepted, navy = Co-Impact partner, amber = waiting, gray = closed. At most 2 badges on a row. | S |
| UI-13 | P3 | Change | Admin row actions and primaries: `/ar/admin/jobs`, `/ar/admin/companies`, `/ar/admin/members` | Verified: 60 red «حذف» labels per jobs or companies page (one per row, `#b3261e`) beside «إغلاق الوظيفة» (`shots/ajobs-1440-fold.png`). Admin members at 390: 5 navy filled buttons in the first screen (four «موافقة» and «بحث») (`shots/amembers-390-fold.png`). | Row delete: icon-only `btn btn-ghost btn-icon btn-sm text-ink-2` with a `Trash2` icon and `aria-label`, red only inside the confirm dialog. Repeated row approve: `btn btn-secondary btn-sm`; reject `btn btn-outline btn-sm`. Search submit `btn btn-outline`. One navy button per screen. | S |
| UI-14 | P3 | Change | 404 page `src/app/[locale]/not-found.tsx` | Verified: on `/ar/no-such-page` the page shows three languages in one 16 px regular `h1` («لم نجد هذه الصفحة · Page not found · העמוד לא נמצא»), a Latin 56 px «404», no header or footer, one button «مشبك · Mashbak» (`shots/404-1440-fold.png`). The file comment says "localized", it is not. | Localized page inside the site shell (read the locale from the `x-locale` header or cookie the proxy already sets). Arabic: `h1 t-h1` «لم نجد هذه الصفحة», `t-body` «ربما تغيّر الرابط أو حُذفت الصفحة.», buttons `btn btn-primary` «الصفحة الرئيسية» and `btn btn-outline` «الفعاليات». en: «We could not find this page» / «The link may have changed or the page was removed.» / «Home» / «Events». he: «לא מצאנו את העמוד» / «ייתכן שהקישור השתנה או שהעמוד הוסר.» / «דף הבית» / «אירועים». «404» as `text-[14px] text-mist` above the heading. Mockup below. | S |
| UI-15 | P3 | Change | Hebrew headings: `globals.css:14-15, 95` | Verified: on `/he` only the 400 face of Varela Round is loaded (`document.fonts`), while 52 elements ask for 600 or 700; Chrome synthesizes the bold (`font-synthesis: weight`) and the strokes smear (`he-h1.png`). | Choose one, Mostafa's call: (a) add a Hebrew face with real weights for bold text only, e.g. Rubik 500 and 700 (Hebrew subset, woff2 in `/fonts/live/`), `:lang(he) :is(h1,h2,h3,b,strong,.font-bold,.btn) { font-family: "Rubik", "Varela Round", sans-serif; }`; or (b) keep Varela Round and set `:lang(he) { font-synthesis-weight: none; }` so hierarchy comes from size only. (a) is the better look. | S |
| UI-16 | P3 | Add | Loading states: no `loading.tsx` anywhere under `src/app`, no `useLinkStatus` | Verified by `find src/app -name loading.tsx` (none) and grep. A tap on a bottom-bar tab keeps the old screen until the server answers; nothing shows the tap took. Not verified: the delay on production (needs a member session there). | `src/app/[locale]/app/loading.tsx`: the page title bar plus three `.list` rows, each `<div className="row"><span className="h-11 w-11 rounded-full bg-haze animate-pulse"/><span className="h-4 w-2/3 rounded bg-haze animate-pulse"/></div>`. In `NavLinks`, `useLinkStatus()` dims the tapped tab icon (`opacity-60`) while pending. Same `loading.tsx` for `/admin`. | M |
| UI-17 | P3 | Change | Programs list on phone `/ar/our_programs` | Verified: 5,708 px tall at 390 (about 7 screens) for 10 programs; each card repeats description, «لمن هذا البرنامج؟», two ticks and «المزيد» (`crop-programs.png`). The program page already holds all of this. | Phone: one `.list` with 10 rows: station logo 44 px, `row-title` name, `row-sub` one-line summary (line-clamp-1), chevron. Desktop: keep the cards in 3 columns but cut the «لمن هذا البرنامج؟» block (it is on the program page). Mockup below. | M |
| UI-18 | P4 | Change | Section spacing outliers in the member app | Verified (`spacing.js`): declared 32 px between blocks (`globals.css:113`); measured 16 before «مرشدون ومرشدات» (Members), 16 and 20 on Jobs, 28 and 20 on a member page, 28 on Profile and Account. Card padding outliers 12/16, 14 and 8 px. | All section blocks `mt-8` via `SectionHeader` (and fix UI-11); card padding `p-4 lg:p-5` only. | S |
| UI-19 | P4 | Change | Two empty-state components: `ui/index.tsx:72` (`Empty`, 3 uses) and `shell/page.tsx:105` (`EmptyState`, 16 uses) | Verified by code: different icon (share glyph in a 48 px circle vs chat bubble in a 56 px rounded square), different gap and colour. | Keep `EmptyState`; replace the 3 `Empty` uses; delete `Empty`. | S |
| UI-20 | P4 | Change | Back and "view all" affordances | Verified in screenshots: app back is a chevron («‹ الأعضاء», `BackLink`), Admin back is an arrow («→ الفعاليات»), sign-in back is an arrow «عودة»; Admin «عرض الكل ←» has an arrow, app «كل الأعضاء» has none. | One `BackLink` (chevron, `rtl:rotate-180`) in app, Admin and sign-in. "View all" links: text only, as in the app. | S |
| UI-21 | P4 | Change | Row chevrons: `.row items-start` in `JobRow`, `PersonRow`, home "this week" rows; `Chevron` colour `text-line` (`shell/page.tsx:125`) | Verified: the chevron sits at the top of 150 px job rows, not beside the title block (`crop-jobs-390.png`), and in `#e3e9ee` it is almost invisible. | `Chevron` gets `self-center text-mist`. | S |
| UI-22 | P4 | Remove | `font-semibold` in Arabic | Verified: Ooredoo maps 551 to 1000 to the Heavy file (`globals.css:5`), so 600 renders exactly like 700; 130 text nodes use 600. | Replace `font-semibold` with `font-bold` (Arabic, Latin and Hebrew then agree); the scale has two weights, 400 and 700. | S |
| UI-23 | P4 | Change | Full event shown in two colours | Verified: app event page shows «المقاعد مكتملة، وقائمة الانتظار متاحة» in green (`aevent2-bottom.png`); the same state on Admin overview is red (`shots/admin-1440.png`, `cards.tsx:66`). | Full with waitlist: `text-sand-ink` (amber, "waiting") in both; red only for closed. | S |
| UI-24 | P4 | Change | Event date tile on the public events list (`v2.tsx:166`) | Verified: the 72 px tile puts the 12 px month in white over the event photo under a 55% navy scrim (`crop-evthumb.png`); the photo is unreadable at that size and the month is hard to read on bright photos. App home and Admin use a solid navy tile. | Same solid tile everywhere: `bg-navy text-white`, no photo; the photo stays large on the event page (D71). | S |
| UI-25 | P4 | Remove | Mashbakni header subtitle on phone | Verified: «مساعد الذكي في مشبك: أشخاص، فعا...» is cut in the header and repeated in full under the greeting (`shots/mashbakni-390.png`). | Remove the subtitle line from the chat header; keep the one under the greeting. | S |
| UI-26 | P4 | Change | Public header plus hero on desktop | Verified: first screen at 1440 has two navy join buttons (header and hero) and two sign-in buttons with two names («دخول الأعضاء» in the header, «تسجيل الدخول» in the hero) (`shots/home-1440-fold.png`). | Hero keeps «تقديم طلب انضمام» only; the header keeps «دخول الأعضاء» and «تقديم طلب انضمام». On phones the hero button stays (the header there has sign-in only). | S |
| UI-27 | P4 | Change | Members search placeholder at 390 | Verified: «بحث بالاسم، المسمى، الشركة أو الم» is cut (`shots/members-390-fold.png`). | Shorter placeholder: ar «اسم، شركة أو مجال», en «Name, company or field», he «שם, חברה או תחום» (log in `COPY-CHANGES.md`). | S |
| UI-28 | P4 | Change | Home hero photo `sizes` (`site/landing.tsx:55`) | Verified (`dpr.js`): `sizes` says 62vw on phones and 520 px on desktop, the photo is shown at 358 px (92vw) and 560 px; a 768 px tablet at 2x gets the 1040 file for a 1440 px need. | `sizes="(min-width: 1024px) 560px, calc(100vw - 32px)"`. | S |
| UI-29 | P4 | Add | Dark mode and print | Verified by grep: no `prefers-color-scheme`, no `dark:`, no `@media print`. | No dark mode now: the brand is light navy-on-white and every token would need a second value; not worth it for this audience. Add one print rule so a printed ticket or job page drops the bottom bar, the sidebar and the demo banner: `@media print { nav, header, footer, [data-print="hide"] { display: none } body { background: #fff } }`. | S |

### Mockups

Admin settings (UI-02), phone and desktop share the layout; desktop just widens the card to `max-w-3xl`:
```
+--------------------------------------------+
| إعدادات الموقع                     (t-h1)  |
|                                            |
| نصوص الصفحة الرئيسية           (list-label)|
| +----------------------------------------+ |
| | نص الواجهة الرئيسية          معدّل  ‹ | |
| | HERO_SECTION                 (hint ltr)| |
| |----------------------------------------| |
| | أرقام الواجهة                 معدّل  ‹ | |
| | HERO_FACTS                             | |
| +----------------------------------------+ |
| حدود الاختيار في الملف                     |
| +----------------------------------------+ |
| | أهداف مهنية   أدنى [1]   أقصى [3]     | |
| | اهتمامات      أدنى [1]   أقصى [5]     | |
| +----------------------------------------+ |
| الحماية والمهل ... عام ...                 |
+--------------------------------------------+
```

404 (UI-14), inside the normal site header and footer:
```
phone (390)                       desktop (1440, centred, max-w-md)
+------------------------+        +----------------------------------+
| [header]               |        | [header]                         |
|          404  (mist)   |        |               404                |
| لم نجد هذه الصفحة      |        |        لم نجد هذه الصفحة         |
| ربما تغيّر الرابط...    |        |    ربما تغيّر الرابط أو حُذفت...   |
| [ الصفحة الرئيسية ]    |        |  [ الفعاليات ]  [ الصفحة الرئيسية ] |
| [ الفعاليات       ]    |        |                                  |
| [footer]               |        | [footer]                         |
+------------------------+        +----------------------------------+
```

Programs on phone (UI-17):
```
+------------------------------+
| برامج مشبك                   |
| برامج تساعد على الترقية...    |
| +--------------------------+ |
| | [logo] Career Boost    ‹ | |
| |        تدريب مكثّف لمدراء… | |
| |--------------------------| |
| | [logo] جلسة CEO        ‹ | |
| |        لقاء مع مدراء…     | |
| |   ... 10 rows, ~720 px    | |
| +--------------------------+ |
+------------------------------+
```

## 4. Keep

| What | Why |
|---|---|
| Logical CSS discipline | Only 5 physical classes in all of `src` (`rtl:text-right` on 4 LTR inputs, one `left-0` in the cropper), all intentional; `flip-rtl` and `rtl:rotate-180` on 22 icons. RTL, LTR and Hebrew lay out without mirrored bugs. |
| No overflow | 0 px horizontal overflow on 44 screens at 390 and 1440 and on 19 screens at 360 and 768; the only overflow is UI-05. |
| The component layer in `globals.css` | `.row`/`.list`, `.seg`, `.chip`, `.badge`, `.btn` sizes give one product feel; 506 of 784 measured buttons are exactly 44 px, 674 have 12 px corners. Build new screens from these, not from utilities. |
| `.row [dir="auto"]` match-parent rule and `<bdi dir="ltr">` around times, counts and phones | English titles in Arabic rows sit next to the photo and are cut at their end; "19:00 - 22:00" reads correctly in both the public and app event pages (checked in the DOM). Extend it (UI-04), do not remove it. |
| Member app home and mobile shell (D49) | One navy "waiting for you" card, then "This week for you": the eye lands on one action. The bottom bar with the raised Mashbakni button is clear and keeps the brand. |
| Event photos shown whole (D71) | Vertical and horizontal covers keep their content with a calm side band; no more cut posters. |
| Press feedback and reduced motion | The `.btn:active` scale with the mint halo feels native, and `prefers-reduced-motion` turns all of it off (`globals.css:244`). |
| Default avatars | Illustrated, gender-aware placeholders look intended next to real photos, not like missing images. |

## 5. Not verified

| What | Step needed |
|---|---|
| Navigation delay on production (UI-16) | Sign in to production with a test member (not a real account), throttle to Fast 3G in Chrome DevTools, tap Members, time the blank interval. |
| Ticket screen and its print look | The demo member has no ticket on the two upcoming events; register a demo member for an event with free seats on local, open `/ar/app/events/<id>`, then Playwright `page.emulateMedia({ media: "print" })` and screenshot. |
| Hover and focus look on every component | Only `.btn`, `.row` and `.card-link` CSS were read; a keyboard pass at 1440 (Tab through app home, Jobs, Admin overview) with screenshots is needed. Contrast belongs to reviewer 04. |
| Company logos | Locally every logo falls back to a letter (`/api/media/logo` reaches no icon service here), so logo sharpness and cropping were not seen; check `/ar/app/jobs` on production with a member session. |
| English pages in depth | `/en` home and `/en/app` were only checked for overflow (none); a 390 and 1440 screenshot pass of Jobs and a member page in English is needed. |

## 6. Seen outside my area

- Hebrew app home: «עזר/ה לחבר/ה אחד/ת» uses slash forms, against the gender-inclusive rule (`shots/x-app-he-390.png`, reviewer 03).
- Admin event page shows «07:00 م» (12-hour) where every other screen shows 19:00 (`shots/x-adevent-att-390.png`, reviewer 06).
- Job places mix languages in one list: «تل أبيب-يافا» next to «Rehovot,ISR» and «Herzliya, Tel Aviv District» (`crop-jobs-390.png`, reviewers 03 and 06).
- The settings key `WHY_MASHBEK_SECTION` is misspelled (reviewer 11).
- The language button in the public header is a single letter («ع» / «ע») with no hint of what it does (reviewer 04).
- Admin applications show demo Hebrew-script names and an Arabic page; real applicants' names in Hebrew script will render LTR in the Arabic list, check after UI-04 (reviewer 11).
