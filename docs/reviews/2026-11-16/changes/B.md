# Package B: wording in the app (review of 16 Nov 2026)

Builder B. Files changed: the wording of existing keys in 15 files of `src/i18n/messages/` (not `notify-vars.json`), `docs/DOMAIN-RULES.md`, `tests/unit/copy-rules.test.ts` (extended: it already existed for CL-16, so the per-string checks were added to it), and one stale line in `tests/e2e/smoke.spec.ts` ("Log out" to "Sign out"). JSON key order and formatting are untouched: every edit replaced the string in place (a position-keeping editor), nothing was reformatted, and only nine unused keys were removed.

Numbers: 276 strings changed or added (ar 48, en 84, he 144) on 207 keys, plus 9 unused keys deleted in all three languages. Hebrew slash forms in the app's message files: 94 before, 0 after (the last 2 are in `notify-vars.json`, package A).

## 1. Findings handled

| ID | What was done | Status |
|---|---|---|
| CT-01 | `DOMAIN-RULES.md` Copy line: the Hebrew rule now says infinitives and nouns, שלך, a noun or no gendered verb about a named member, no slash forms; it also bans a spaced hyphen used as a dash. The test enforces it. | Done |
| CON-03 | New "One word for one thing in English and Hebrew" table in `DOMAIN-RULES.md` (ar, en, he; the "Keep" words of review 06 and the glossary of review 03; American spelling). Glossary words applied where the strings are used: job not role (Admin jobs header, Close job, Job title, referral button "Ask for a referral", digest preference), seat wording (Your seat is reserved / המקום שלך שמור, Reserve your seat / שריון מקום), Waitlist, Attended / הגיעו, chat request in the privacy policy, Hebrew joining button «הגשת בקשת הצטרפות» (header, sticky button, closing CTA), «שליחת קוד כניסה», ar button «الانضمام إلى قائمة الانتظار» (06 "seen outside"). Unused `app-dictionary` keys were not touched except the deletions below. | Done |
| CT-02 | All proposed Hebrew strings (counts, helped, profile, mentoring). Also `counts member.zero` "אין עדיין חברות וחברים". | Done |
| CT-04 | All proposed Hebrew strings. `application.privacy` he is «אישור» instead of «הסכמה ל»: the form renders `{privacy} {link}` with a space, so «הסכמה ל מדיניות» would break (the old «אני מסכים/ה ל» had the same bug); «אישור מדיניות הפרטיות» reads right. en `jobTitlePh` "e.g. Product manager, software engineer". The demo button labels change in Hebrew only; Arabic «الدخول كعضو» / «الدخول كمسؤول» stay (tests and builders click them). | Done |
| CT-05 | All proposed strings, plus `asks.formTitleOffer` he «איזו עזרה אפשר להציע?», `apply.motivation` he (the Admin applications label, a slash form the review missed), ar `members.canHelp` «مجالات المساعدة», en `asks.replied` and `asks.privateReplies` without "the author". `companies.mine` he «זה מקום העבודה שלי» (a checkbox label, so a full sentence). | Done |
| CT-06 | All proposed strings, badges in ar, en and he (activity nouns). Also the Mashbakni starter questions in `guidance next.askGoal.2/.4`, `askChallenge.1`, `starterAsk` (slash forms the review did not list). | Done |
| CT-07 | All proposed Hebrew Admin strings; en "Give admin rights" / "Remove admin rights" for the same two buttons (en said "Make admin" / "Make member"). | Done |
| CT-08, CT-09, CT-10, CT-11 | As proposed. | Done |
| CT-12 | The 15 Arabic Admin strings, as proposed. | Done |
| CT-13 | ar «نشر الوظيفة» / en "Posted the job" / he «פרסום המשרה»; `profile.fallback.professional` ar «عمل مهني», he «עבודה מקצועית». en stays "Professional" (already neutral, and it is the first word of a drafted headline). | Done |
| CT-14, CT-15 | `templates.json` only: package A. | Skipped (not my file) |
| CT-16 | `member-area jobs.accepted` en "Agreed to refer", he «הסכמה להמליץ». `notify-vars referral.accepted` is package A's. | Partly (my part done) |
| CT-17 | `prefs.inapp` and `admin notifications.metaNone` en and he. `templates.json event_registered` and `notify-vars unsubscribe.body` are package A's. | Partly (my part done) |
| CT-18, CT-19 | As proposed. | Done |
| CT-20 | he `community.coimpact` (קו-אימפקט), `footer.aboutLink` and `nav.about` «על משבק». The `templates.json` line is package A's. | Partly (my part done) |
| CT-21, CT-22 | As proposed. | Done |
| CT-23 | Company names live in `src/server/seed/data/companies-seed.json` (seed data, no package owns it). | Not done: see section 4 |
| CT-24 | As proposed. | Done |
| CT-25, CT-26 | As proposed. | Done |
| CT-27 | The working hours are in the seed file and in Admin settings (database), not in the message files. The new test checks a spaced hyphen in every message string and the templates; the seed file still has "Sunday - Thursday". | Not done: see section 4 |
| CT-28, CON-18 | ar `eventSeats` «المقاعد: {n}», `groupMembers` «الأعضاء: {n}», `overbook` ar and en, `calendar.failing` en; `careers admin.imported` «الوظائف المستوردة: {n}» / "Jobs imported: {n}" / «משרות שיובאו: {n}». Passing the Admin overview and companies counters through `count()` is code (package C). | Partly (wording done) |
| CT-29, CT-30 | As proposed (CT-30 also `subsets.waitlist` en "Waitlist"). | Done |
| CT-31, CON-16 | English says "Sign in" everywhere: login title, heading and nav "Member sign-in", via email or phone, send code, verify, code sent, trouble, suspended, Google failure, phone not found, SEO title, "Sign out", the old `app-dictionary` login keys. The public header still has its own hard-coded "Member login" (`components/site/Header.tsx`, package D's file). | Partly (strings done) |
| CT-32 | American spelling: organization, Center, Color, color contrast, Personalizing, Anonymized. | Done |
| CT-33 | `requests.outcomes.hired` en and he, `pitch.fallback` en "Thank you.". The `templates.json` subject is package A's. | Partly (my part done) |
| CT-34 | Deleted after checking with grep and `npm run typecheck`: `public-site login.badge`; `app-dictionary home.pillars`, `about.values`, `apply.age`, `apply.terms`, `login.demoSub`, `app.members.connectPh`, `app.jobs.referralHint` (all in ar, en, he; hype word, masculine imperatives or slash forms). The other unused `app-dictionary` keys that break no rule stay. | Done |
| CON-04 | Activity tab `app-shell-navigation sent` «المُرسَلة» / "Sent" / «ששלחתי». The My network rows now carry the same names as the Activity tabs they open, by wording only: `member-area requests.incoming` «بانتظارك» / "Needs you" / «מחכה לך» and `requests.sent` ar «المُرسَلة» (no code change needed). Deleted the unused `app-dictionary app.connections.incoming`. NOT deleted: `app-shell-navigation acc.requests`, which the review called unused but the Account page uses (the row to Activity, Sent); it keeps «طلباتي». | Done (one review point was wrong) |
| CON-19 | `app-dictionary admin.nav.programs` «البرامج والمجموعات» / "Programs and groups" / «תוכניות וקבוצות» (Admin nav and the h1 of Admin, Programs). | Done |
| CON-14, CON-15, CON-17 | CON-14 deletes back labels only once code stops using them (code, packages C and D); CON-15's label already exists ("Add a company"); CON-17 is in `render.ts` (moving it to `notify-vars.json` is package A's). | Skipped (not wording of my files) |
| A11Y-16 | Accessibility statement: date 16 Nov 2026; the known limit now names the video on the About page (it moved there in D57); a new sentence under Contact on asking for an event accommodation (as proposed, ar, en, he). The claims "clear focus outline" and "zoom without losing content" stay, because package D fixes A11Y-01 and A11Y-03 in this round. | Done, with conditions: see section 4 |
| SEC-04 | Privacy policy, date 16 Nov 2026. Marked for Mustafa's review below. | Done, for review |

### SEC-04: the changed paragraphs, for Mustafa's review

All in `site-pages.json` `policy.sections`, in ar, en and he:
1. **Service providers** (section 3): the Twilio line no longer says "once they launch" (Twilio Verify sends production sign-in codes since 12 Nov, D48); a new line for Google Workspace (Co-Impact's account, mashbak@co-impact.org.il): calendar invitations for the events a member registers for, and what Google receives (email address and event details).
2. **Mashbakni** (section 4): one sentence added on what is sent to Anthropic: the question, the member's profile and event registrations, a short CV excerpt if a CV was uploaded (1,500 characters, `src/server/ai/prompt.ts`), and the visible profiles of members who may fit; never phone numbers or emails.
3. **Sharing** (section 2): attendees see the other attendees for 14 days after an event (D50); "connection request" now "chat request" (en) and «בקשת השיחה» (he).
4. **Retention** (section 5): a new line for the WhatsApp inbox (D83). It says what is true today: the team reads the messages to answer them; there is no automatic deletion yet ("kept with no fixed end date"); a member's messages are deleted with the account. The last part depends on SEC-03 (package E, this round). When the retention job (SEC-02, not in this round) ships, replace "no fixed end date" with its period (the review suggested 12 months).
5. **Cookies** (section 9): one sentence: the sign-in page loads Google's sign-in button, which Google provides under its own policy.

## 2. Copy changes (for `docs/COPY-CHANGES.md`)

One row per key. An empty language cell means that language did not change. "(deleted)" means the key was removed in that language (always in all three). For the appended policy sentences the cell holds the whole new paragraph.

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| counts.json | `member.zero` | CT-02 changed |  |  | אין עדיין חברות וחברים |
| counts.json | `member.one` | CT-02 changed |  |  | אדם אחד מהקהילה |
| counts.json | `member.two` | CT-02 changed |  |  | {n} חברות וחברים |
| counts.json | `member.few` | CT-02 changed |  |  | {n} חברות וחברים |
| counts.json | `member.many` | CT-02 changed |  |  | {n} חברות וחברים |
| counts.json | `member.other` | CT-02 changed |  |  | {n} חברות וחברים |
| counts.json | `helped.one` | CT-02 changed |  |  | עזרה לאדם אחד מהקהילה |
| counts.json | `helped.two` | CT-02 changed |  |  | עזרה ל-{n} חברות וחברים |
| counts.json | `helped.few` | CT-02 changed |  |  | עזרה ל-{n} חברות וחברים |
| counts.json | `helped.many` | CT-02 changed |  |  | עזרה ל-{n} חברות וחברים |
| counts.json | `helped.other` | CT-02 changed |  |  | עזרה ל-{n} חברות וחברים |
| member-area.json | `members.helped` | CT-02 changed |  |  | עזרה ל-{n} חברות וחברים |
| member-area.json | `job.helped` | CT-02 changed |  |  | עזרה ל-{n} |
| member-area.json | `profile.help` | CT-02 changed |  |  | במה אפשר להיעזר בך? |
| member-opportunities.json | `profile.help` | CT-02, CT-10 changed | مساعدتك للآخرين |  | העזרה שלך לאחרים |
| member-area.json | `profile.referrals` | CT-02 changed |  |  | אפשר לפנות אליי בבקשות המלצה בחברה שלי |
| member-area.json | `profile.chats` | CT-02 changed |  |  | אפשר לפנות אליי לשיחות קצרות |
| app-dictionary.json | `app.profile.goals` | CT-02 changed |  |  | המטרות שלך |
| app-dictionary.json | `app.profile.mentoring` | CT-02 changed |  |  | אפשר לפנות אליי לחניכה |
| guidance.json | `next.mentor.request` | CT-02 changed |  |  | בקשה לתת מנטורינג |
| guidance.json | `next.mentor.requestHint` | CT-02 changed |  |  | צוות משבק בודק את הבקשה. אחרי האישור יופיע בפרופיל שלך תג מנטורינג. |
| guidance.json | `next.mentor.pending` | CT-02 changed |  |  | הבקשה שלך לתת מנטורינג בבדיקה. |
| guidance.json | `next.mentor.approved` | CT-02 changed |  |  | מנטורינג במשבק: מאושר |
| public-site.json | `application.isManager` | CT-04 changed |  |  | התפקיד הנוכחי הוא תפקיד ניהולי? |
| public-site.json | `application.privacy` | CT-04 changed |  |  | אישור |
| public-site.json | `application.channels.consent` | CT-04 changed |  |  | הסכמה לקבלת הודעות ממשבק במייל ובוואטסאפ. |
| public-site.json | `application.errors.member` | CT-04 changed |  |  | כתובת המייל הזו כבר שייכת לחשבון במשבק. אפשר להיכנס ישירות. |
| public-site.json | `application.jobTitlePh` | CT-04 changed |  | e.g. Product manager, software engineer | לדוגמה: מנהלת מוצר, מהנדס תוכנה |
| landing-page.json | `demo.open` | CT-04 changed |  |  | המלצה זמינה |
| landing-page.json | `uses.referral.d` | CT-04 changed |  |  | בוחרים עמית או עמיתה, מצרפים קורות חיים ועוקבים אחרי הבקשה מהשליחה ועד הראיון והגיוס. |
| landing-page.json | `uses.asks.tag` | CT-04 changed |  |  | בקשה |
| landing-page.json | `uses.asks.text` | CT-04 changed |  |  | ראיון דמה לתפקיד בניתוח נתונים |
| app-dictionary.json | `login.demoMember` | CT-04 changed |  |  | כניסה לחשבון הדגמה |
| app-dictionary.json | `login.demoAdmin` | CT-04 changed |  |  | כניסה לחשבון ניהול להדגמה |
| member-area.json | `job.acceptedBy` | CT-05 changed |  |  | הסכמה מ{name} להמליץ עליך |
| member-area.json | `job.declinedBy` | CT-05 changed |  |  | הפעם זה לא הסתדר אצל {name} |
| member-opportunities.json | `chat.declined` | CT-05 changed |  |  | הפעם זה לא הסתדר אצל {name}. אפשר לבקש שוב ב-{date}. |
| member-opportunities.json | `chat.notOpen` | CT-05 changed |  |  | השיחות עם {name} לא זמינות כרגע. |
| member-area.json | `job.askAnother` | CT-05 changed |  |  | לבקש מאדם אחר |
| member-area.json | `job.insidersSub` | CT-05 changed |  |  | הסדר הוגן: שונה לכל אחת ואחד, מתחדש כל יום ומקדים פרופילים עם פחות בקשות פתוחות. |
| member-area.json | `job.signals.new` | CT-05 changed |  |  | הצטרפות חדשה לרשת |
| member-area.json | `job.signals.steady` | CT-05 changed |  |  | עזרה קבועה לחברות ולחברים |
| member-area.json | `share.note` | CT-05 changed |  |  | השם שלך מופיע כפרטי הקשר למשרה, ובקשות ההמלצה עליה מגיעות אליך. |
| member-area.json | `requests.notePh` | CT-05 changed |  |  | למשל: אפשר לשלוח לי קו"ח למייל, או: הצוות לא מגייס כרגע, אבל כדאי לנסות את קבוצה X |
| member-area.json | `jobs.following` | CT-05 changed |  |  | חברות במעקב שלי |
| member-area.json | `home.jobsFollow` | CT-05 changed |  |  | משרות בחברות שבמעקב שלך |
| member-area.json | `companies.mine` | CT-05 changed |  |  | זה מקום העבודה שלי |
| member-area.json | `asks.replied` | CT-05 changed |  | Reply sent. If it fits, the person who posted will reach out. | התגובה נשלחה. אם היא מתאימה, תגיע אליך פנייה. |
| member-area.json | `asks.privateReplies` | CT-05 changed |  | Only the person who posted sees replies. | התגובות גלויות רק למי שפרסם את הבקשה. |
| member-area.json | `asks.formTitleAsk` | CT-05 changed |  |  | איזו עזרה מבוקשת? |
| member-area.json | `asks.formTitleOffer` | CT-05 changed |  |  | איזו עזרה אפשר להציע? |
| member-area.json | `members.canHelp` | CT-05 changed | مجالات المساعدة |  | תחומי עזרה |
| member-community.json | `events.notice.waitlist` | CT-05 changed |  |  | נוספת לרשימת ההמתנה. נעדכן אותך ברגע שיתפנה מקום. |
| app-dictionary.json | `events.waitlisted` | CT-05 changed |  |  | נוספת לרשימת ההמתנה |
| member-community.json | `prefs.cats.requests.1` | CT-05 changed |  |  | בקשת המלצה או שיחה מאדם אחר בקהילה |
| app-dictionary.json | `app.connections.noPhone` | CT-05 changed |  |  | מספר הטלפון לא שותף. |
| app-dictionary.json | `app.members.mentor` | CT-05 changed |  |  | חניכה זמינה |
| app-dictionary.json | `app.members.goals` | CT-05 changed |  |  | מטרות |
| app-dictionary.json | `app.members.connect` | CT-05 changed |  |  | שאלה על התפקיד |
| app-dictionary.json | `apply.motivation` | CT-05 changed |  |  | מה המטרות, ומה אפשר להציע לחברות ולחברים אחרים? |
| onboarding.json | `goals.options.4` | CT-06 changed |  |  | מציאת מנטור או מנטורית |
| onboarding.json | `challenges.options.1` | CT-06 changed |  |  | אין לי היכרות בחברות שמעניינות אותי |
| onboarding.json | `about.ph` | CT-06 changed |  |  | לדוגמה: אני מובילה צוות דאטה בחברת פינטק ואוהבת לעזור למהנדסים לעבור לניהול. |
| guidance.json | `invite.sub` | CT-06 changed |  |  | כל הצטרפות חדשה מקרבת את הקהילה למקום עבודה נוסף. |
| guidance.json | `invite.text` | CT-06 changed |  |  | המלצה ממני: כדאי להגיש בקשה למשבק, קהילה מקצועית של אנשי ונשות מקצוע ערבים: |
| guidance.json | `stories.headlineHint` | CT-06 changed |  |  | שורה קצרה שמופיעה מודגשת מעל הציטוט בעמוד הבית. עדיף מתוך הציטוט עצמו. רשות. |
| guidance.json | `next.groups.notFound` | CT-06 changed |  |  | אין חשבון פעיל עם כתובת האימייל הזו. |
| guidance.json | `next.askGoal.2` | CT-06 changed |  |  | אני בשלב של מעבר תחום. מי כאן עשה מעבר דומה? |
| guidance.json | `next.askGoal.4` | CT-06 changed |  |  | מי כאן יכול לחנוך אותי? |
| guidance.json | `next.askChallenge.1` | CT-06 changed |  |  | מי עובד בחברות שמעניינות אותי? |
| guidance.json | `next.starterAsk` | CT-06 changed |  |  | {x}: מי יכול לעזור? |
| assistant.json | `pitch.fallback` | CT-06, CT-33 changed |  | Hi {first},<br>I'm {name}, {headline}{atCompany}. I saw the "{job}" role at {company} and I think my {years} years of experience fit it well.<br>Would you be open to referring me, or sharing a tip about the team? My CV is attached. Thank you. | שלום {first},<br>כאן {name}, {headline}{atCompany}. ראיתי את המשרה "{job}" ב-{company}, ולדעתי הניסיון שלי ({years} שנים) מתאים לה.<br>אפשר לבקש ממך המלצה, או טיפ על הצוות? צירפתי קורות חיים. תודה רבה. |
| assistant.json | `profile.fallback.goals` | CT-06 changed |  |  | המיקוד שלי כרגע: {goals}. |
| member-area.json | `badges.referrer` | CT-06 changed | توصيات | Referrals | המלצות |
| member-area.json | `badges.connector` | CT-06 changed | تشبيك | Connections | חיבורים |
| member-area.json | `badges.helper` | CT-06 changed | مساعدة | Helping | עזרה |
| member-area.json | `badges.hire` | CT-06 changed | تعيين ناجح | Hire | גיוס מוצלח |
| member-area.json | `badges.mentor` | CT-06 changed | إرشاد | Mentoring | מנטורינג |
| admin.json | `members.member` | CT-07 changed |  |  | חברות |
| admin.json | `members.admin` | CT-07 changed |  |  | ניהול |
| admin.json | `members.updated` | CT-07 changed |  |  | הפרטים עודכנו. |
| admin.json | `notifications.verifyHint` | CT-07 changed |  |  | Twilio Verify: הוסיפו TWILIO_VERIFY_SERVICE_SID. במצב סימולציה הקוד מוצג על המסך. |
| admin.json | `notifications.waLang` | CT-07 changed |  |  | שפת התבנית (ריק = השפה שנבחרה בחשבון) |
| admin.json | `audit.actions.member.update` | CT-07 changed |  |  | עדכון פרטי חשבון |
| app-dictionary.json | `admin.makeAdmin` | CT-07 changed |  | Give admin rights | מתן הרשאת ניהול |
| app-dictionary.json | `admin.makeMember` | CT-07 changed |  | Remove admin rights | הסרת הרשאת ניהול |
| app-dictionary.json | `admin.applications.mentoring` | CT-07 changed |  |  | השתתפות בתוכנית מנטורינג |
| app-dictionary.json | `admin.applications.reason` | CT-07 changed |  |  | סיבת הדחייה (נשלחת למגישי הבקשה) |
| app-dictionary.json | `admin.applications.silent` | CT-07 changed |  |  | בלי הודעה למגישי הבקשה |
| app-dictionary.json | `admin.applications.notifyHint` | CT-07 changed |  |  | באישור או בדחייה נשלחים אוטומטית מייל והודעת וואטסאפ למגישי הבקשה. |
| guidance.json | `find.helpsWith` | CT-08 changed | مجالات المساعدة: {x} |  |  |
| guidance.json | `next.insight.label` | CT-09 changed | من تجربتك: ما الذي كان من المفيد معرفته قبل دخول دورك أو مجالك؟ |  |  |
| guidance.json | `rec.why.eNeed` | CT-10 changed | قريبة من عملك الحالي |  |  |
| assistant.json | `writer.open` | CT-11 changed | اقتراح عنوان ونبذة |  |  |
| assistant.json | `writer.go` | CT-11 changed | اقتراح |  |  |
| admin.json | `notifications.campaign.intro` | CT-12 changed | اختيار قالب معتمد من Meta، ثم المستلمين: قائمة أرقام أو أعضاء مشبك. الأفضل تجربته على رقمك أولًا، ثم إرساله. |  |  |
| admin.json | `notifications.campaign.errors.template` | CT-12 changed | يُرجى اختيار قالب من القائمة، أو كتابة اسم صالح: أحرف إنجليزية صغيرة وأرقام و _ فقط. |  |  |
| admin.json | `notifications.campaign.errors.params` | CT-12 changed | يُرجى إكمال نص كل متغيّر ثابت. |  |  |
| admin.json | `notifications.campaign.errors.audience` | CT-12 changed | يُرجى اختيار المستلمين. |  |  |
| admin.json | `notifications.campaign.templatePick` | CT-12 changed | اختيار قالب |  |  |
| admin.json | `notifications.campaign.eventPick` | CT-12 changed | اختيار فعالية |  |  |
| admin.json | `notifications.campaign.groupPick` | CT-12 changed | اختيار مجموعة |  |  |
| admin.json | `notifications.campaign.pickSearch` | CT-12 changed | بحث بالاسم أو الشركة |  |  |
| admin.json | `notifications.campaign.catalogError` | CT-12 changed | تعذّرت قراءة القوالب من Meta. يمكن كتابة اسم القالب ولغته يدويًا. |  |  |
| admin.json | `notifications.campaign.catalogNone` | CT-12 changed | قائمة القوالب غير متاحة هنا. يمكن كتابة اسم القالب ولغته يدويًا. |  |  |
| admin.json | `notifications.campaign.imageNeeded` | CT-12 changed | هذا القالب يبدأ بصورة. يلزم رفع صورة JPEG أو PNG. |  |  |
| admin.json | `notifications.campaign.pickMore` | CT-12 changed | تظهر أول 50 نتيجة. الكتابة في البحث تُظهر المزيد. |  |  |
| admin.json | `notifications.inbox.pick` | CT-12 changed | اختيار محادثة من القائمة. |  |  |
| admin.json | `notifications.inbox.failed` | CT-12 changed | لم يُرسل الرد. يمكن المحاولة مرة أخرى بعد قليل. |  |  |
| admin.json | `notifications.inbox.invalid` | CT-12 changed | يُرجى كتابة نص الرد. |  |  |
| member-area.json | `job.poster` | CT-13 changed | نشر الوظيفة | Posted the job | פרסום המשרה |
| assistant.json | `profile.fallback.professional` | CT-13 changed | عمل مهني |  | עבודה מקצועית |
| member-area.json | `jobs.accepted` | CT-16 changed |  | Agreed to refer | הסכמה להמליץ |
| member-community.json | `prefs.inapp` | CT-17 changed |  | Every notification also appears in Mashbak. | כל ההתראות מופיעות תמיד גם במשבק. |
| admin.json | `notifications.metaNone` | CT-17 changed |  | No approved WhatsApp template yet. This message goes out by email and in Mashbak only. | עדיין אין תבנית וואטסאפ מאושרת. ההודעה הזאת נשלחת במייל ובמשבק בלבד. |
| assistant.json | `chat.suggestions.0` | CT-18 changed |  | Who in my field should I meet first? | את מי בתחום שלי כדאי להכיר קודם? |
| assistant.json | `chat.suggestions.2` | CT-18 changed |  | Any jobs that fit me? And how do I write a referral request? | יש משרות שמתאימות לי? ואיך כותבים בקשת המלצה? |
| member-area.json | `jobs.mine` | CT-19 changed |  | My jobs |  |
| home.json | `community.coimpact` | CT-20 changed |  |  | משבק היא קהילה של קו-אימפקט מאז {year}. |
| public-site.json | `footer.aboutLink` | CT-20 changed |  |  | על משבק |
| public-site.json | `nav.about` | CT-20 changed |  |  | על משבק |
| home.json | `community.body` | CT-21 changed |  |  | אנשי ונשות מקצוע ערבים ממגוון חברות ותחומים, שמשבק מחברת ביניהם במפגשים, בתוכניות ובקשרים מקצועיים לאורך זמן. |
| assistant.json | `chat.paused` | CT-21 changed |  |  | משבקני מושהה עד תחילת החודש הבא. כל שאר משבק פועלת כרגיל. |
| member-opportunities.json | `fit.follow` | CT-22 changed |  |  | בחברה שבמעקב שלך |
| member-opportunities.json | `fit.mgmt` | CT-22 changed |  |  | תפקיד ניהולי שמתאים למטרה שלך |
| member-opportunities.json | `fit.sector` | CT-22 changed |  |  | בתחום שלך |
| onboarding.json | `card.title` | CT-22 changed |  |  | לספר למשבקני עליך |
| member-area.json | `members.chatPh` | CT-22 changed |  |  | על מה לדבר? למשל: איך עברת לתפקיד ניהולי? |
| member-area.json | `job.messagePh` | CON-03, CT-22 changed |  | Introduce yourself briefly and why you fit the job… | היכרות קצרה, ולמה המשרה מתאימה לך… |
| member-area.json | `companies.sector` | CT-24 changed |  |  | ענף |
| member-area.json | `asks.offers` | CT-24 changed |  |  | הצעת עזרה |
| member-community.json | `events.code` | CT-24 changed |  | Ticket code | קוד הכרטיס |
| public-site.json | `programs.titleA` | CT-25 changed |  | Programs built to raise | תוכניות שמרימות את |
| public-site.json | `programs.titleB` | CT-25 changed |  | the ceiling | הרף |
| public-site.json | `cta.a` | CT-26 changed |  | Your next | הצעד המקצועי |
| public-site.json | `cta.b` | CT-26 changed |  | career step | הבא שלך |
| public-site.json | `cta.c` | CT-26 changed |  | starts here | מתחיל כאן |
| admin.json | `notifications.campaign.eventSeats` | CT-28 changed | المقاعد: {n} |  |  |
| admin.json | `notifications.campaign.groupMembers` | CT-28 changed | الأعضاء: {n} |  |  |
| admin.json | `events.attendance.overbook` | CT-28 changed | لامتلاء المقاعد ({cap}) يمكن قبول نحو {n} من التسجيلات الإضافية، بعرض مقاعد على قائمة الانتظار. | To fill the {cap} seats you could accept about {n} more registrations, by offering seats to the waitlist. |  |
| admin.json | `events.calendar.failing` | CT-28 changed |  | Events whose calendar could not be updated: {n}. It retries every minute. |  |
| careers.json | `admin.imported` | CON-18 changed | الوظائف المستوردة: {n} | Jobs imported: {n} | משרות שיובאו: {n} |
| member-area.json | `jobs.insiders` | CT-29 changed |  | Mashbak members here: {n} | חברות וחברי משבק בחברה: {n} |
| admin.json | `notifications.campaign.types.event` | CT-30 changed |  | People from an event |  |
| admin.json | `notifications.campaign.subsets.attended` | CT-30 changed |  | Attended |  |
| admin.json | `events.attendance.came` | CT-30 changed |  | Attended |  |
| admin.json | `events.attendance.autoSub` | CT-30 changed |  | When on: the confirmation request three days before, the reminder the day before (instead of the usual WhatsApp reminder), and after the event the thanks and the question to those who did not come, if attendance was taken at the door. |  |
| admin.json | `notifications.campaign.counting` | CT-30 changed |  |  | ספירה… |
| admin.json | `notifications.campaign.previewNote` | CT-30 changed |  |  | כך תיראה ההודעה, עם השם הראשון ברשימה. |
| admin.json | `notifications.inbox.emptyHint` | CT-30 changed |  |  | כשמגיעה תשובה להודעת וואטסאפ ממשבק, היא מופיעה כאן. |
| public-site.json | `login.title` | CT-31 changed |  | Sign in |  |
| public-site.json | `login.heading` | CT-31 changed |  | Member sign-in |  |
| public-site.json | `nav.login` | CON-16 changed |  | Member sign-in |  |
| public-site.json | `login.viaEmail` | CT-31 changed |  | Sign in with email |  |
| public-site.json | `login.viaPhone` | CT-31 changed |  | Sign in with phone |  |
| public-site.json | `login.sendCode` | CON-03, CT-31 changed |  | Send sign-in code | שליחת קוד כניסה |
| public-site.json | `login.verify` | CT-31 changed |  | Verify and sign in |  |
| public-site.json | `login.codeSent` | CT-31 changed |  | We sent a 6-digit sign-in code to |  |
| public-site.json | `login.codeSentPhone` | CT-31 changed |  | We sent a 6-digit sign-in code by text message to |  |
| public-site.json | `login.trouble` | CT-31 changed |  | Trouble signing in? |  |
| public-site.json | `login.suspended` | CT-31 changed |  | This membership is suspended. To sign in again, contact the Mashbak team. |  |
| public-site.json | `login.oauthFailed` | CT-31 changed |  | We couldn't sign you in with this account. You can try again or sign in with a code sent to your email. |  |
| public-site.json | `login.phoneNotFound` | CT-31 changed |  | We couldn't find a membership with this number. You can sign in with the email on your membership. |  |
| site-pages.json | `seo.login.title` | CT-31 changed |  | Sign in |  |
| app-shell-navigation.json | `acc.logout` | CT-31 changed |  | Sign out |  |
| app-dictionary.json | `common.logout` | CT-31 changed |  | Sign out |  |
| app-dictionary.json | `common.login` | CT-31 changed |  | Member sign-in |  |
| app-dictionary.json | `login.title` | CT-31 changed |  | Member sign-in |  |
| app-dictionary.json | `login.submit` | CT-31 changed |  | Sign in |  |
| app-dictionary.json | `login.magic` | CT-31 changed |  | Email me a sign-in link |  |
| app-dictionary.json | `login.magicSent` | CT-31 changed |  | Check your inbox for a sign-in link. |  |
| app-dictionary.json | `events.loginToRegister` | CT-31 changed |  | Sign in to register |  |
| public-site.json | `application.company` | CT-32 changed |  | Current company / organization |  |
| guidance.json | `next.regions.centre` | CT-32 changed |  | Center |  |
| app-dictionary.json | `admin.f.color` | CT-32 changed |  | Color |  |
| site-pages.json | `accessibility.sections.2.li.2` | CT-32 changed |  | Sufficient color contrast between text and background |  |
| site-pages.json | `policy.sections.1.li.1` | CT-32 changed |  | Personalizing your experience and suggesting relevant members, events and programs, also from your answers to the welcome questions |  |
| site-pages.json | `policy.sections.5.li.3` | CT-32 changed |  | Anonymized data may be kept for statistics |  |
| member-area.json | `requests.outcomes.hired` | CT-33 changed |  | I was hired | התקבלתי |
| app-dictionary.json | `app.jobs.newSub` | CON-03 changed |  | Jobs are published immediately, no approval needed. |  |
| app-dictionary.json | `app.jobs.fTitle` | CON-03 changed |  | Job title |  |
| app-dictionary.json | `app.jobs.closeRole` | CON-03 changed |  | Close job |  |
| app-dictionary.json | `app.jobs.requestReferral` | CON-03 changed |  | Ask for a referral |  |
| member-community.json | `prefs.cats.digest.1` | CON-03 changed |  | New jobs and members, a reminder about a request waiting for an answer, and the monthly thank-you note |  |
| app-dictionary.json | `events.registered` | CON-03 changed |  | Your seat is reserved | המקום שלך שמור |
| member-community.json | `events.notice.registered` | CON-03 changed |  | Your seat is reserved. Your ticket is below. | המקום שלך שמור. הכרטיס שלך מופיע למטה. |
| guidance.json | `hub.hints.events` | CON-03 changed |  | These are Mashbak events. Reserve your seat from the event page. | כאן האירועים של משבק. שריון מקום מתבצע מעמוד האירוע. |
| guidance.json | `hub.attendees.sub` | CON-03 changed |  |  | חברות וחברים שהגיעו לאירוע. בקשה לשיחה של 20 דקות מתחילה מעמוד הפרופיל. הרשימה נשארת שבועיים. |
| admin.json | `overview.health.attended` | CON-03 changed |  |  | הגיעו |
| admin.json | `notifications.campaign.subsets.waitlist` | CON-03 changed |  | Waitlist |  |
| app-dictionary.json | `events.joinWaitlist` | CON-03 changed | الانضمام إلى قائمة الانتظار |  | הצטרפות לרשימת ההמתנה |
| public-site.json | `apply` | CON-03 changed |  |  | הגשת בקשת הצטרפות |
| public-site.json | `cta.button` | CON-03 changed |  |  | הגשת בקשת הצטרפות |
| app-shell-navigation.json | `sent` | CON-04 changed | المُرسَلة | Sent | ששלחתי |
| member-area.json | `requests.incoming` | CON-04 changed | بانتظارك | Needs you | מחכה לך |
| member-area.json | `requests.sent` | CON-04 changed | المُرسَلة |  |  |
| app-dictionary.json | `admin.nav.programs` | CON-19 changed | البرامج والمجموعات | Programs and groups | תוכניות וקבוצות |
| site-pages.json | `policy.lastUpdated` | SEC-04 changed | 2026-11-16 | 2026-11-16 | 2026-11-16 |
| site-pages.json | `policy.sections.3.li.4` | SEC-04 changed | Twilio: الرسائل النصية القصيرة والتحقق من رقم الهاتف | Twilio: SMS and phone number verification | Twilio: הודעות SMS ואימות מספר טלפון |
| site-pages.json | `accessibility.lastUpdated` | A11Y-16 changed | 2026-11-16 | 2026-11-16 | 2026-11-16 |
| site-pages.json | `accessibility.sections.3.li.0` | A11Y-16 changed | فيديو التعريف في صفحة «عن مشبك» بلا ترجمة نصية بعد | The introduction video on the About page has no captions yet | לסרטון ההיכרות בעמוד «על משבק» עדיין אין כתוביות |
| site-pages.json | `policy.sections.2.p` | CON-03, SEC-04 changed | يرى الأعضاء المعتمدون ملفك: الاسم والصورة، المسمّى الوظيفي، الشركة، المدينة، مجال العمل، سنوات الخبرة وشهر الانضمام، ورابط LinkedIn، وما يُضاف إلى الملف اختياريًا: النبذة، الأهداف المهنية، الاهتمامات وما يمكنك المساعدة فيه. ويرون أيضًا الطلبات والعروض المنشورة باسمك. بريدك الإلكتروني وتاريخ ميلادك لا يظهران للأعضاء. لا يظهر رقم هاتفك إلا لمن قبلت طلب دردشته، ويمكنك إيقاف ذلك من إعدادات الحساب. لا يرى سيرتك الذاتية إلا الأعضاء الذين تطلب منهم توصية، وفريق مشبك. في حال عدم رفع صورة شخصية، يرى الأعضاء صورة افتراضية تطابق الجنس المذكور في طلب الانضمام. لا نبيع بياناتك ولا نشاركها لأغراض تسويقية، ولا نكشفها إلا بطلب قانوني. بعد كل فعالية، يرى الحاضرون قائمة الأعضاء الآخرين الذين حضروا لمدة 14 يومًا. | Approved members see your profile: your name and photo, job title, company, city, field, years of experience and the month you joined, your LinkedIn link, and what you add yourself: your introduction, career goals, interests and what you can help with. They also see the asks and offers you post. Your email address and date of birth are not shown to members. Your phone number is shown only to members whose chat request you accepted; you can turn this off in your account settings. Your CV is visible only to the insiders you ask for a referral and to the Mashbak admin team. If you have not uploaded a profile photo, members see a default picture that matches the gender you gave in your application. We never sell your data or share it for marketing, and we disclose it only when required by law. After an event, members who attended see the other attendees for 14 days. | חברים מאושרים רואים את הפרופיל שלכם: שם ותמונה, תפקיד, חברה, עיר, תחום, שנות ניסיון וחודש ההצטרפות, קישור ללינקדאין, ומה שהוספתם בעצמכם: היכרות קצרה, מטרות מקצועיות, תחומי עניין ובמה אפשר לקבל מכם עזרה. הם רואים גם את הבקשות וההצעות שפרסמתם. כתובת האימייל ותאריך הלידה אינם מוצגים לחברים. מספר הטלפון מוצג רק למי שאישרתם את בקשת השיחה שלו, ואפשר לכבות זאת בהגדרות החשבון. קורות החיים גלויים רק לחברים מתוך החברות שמהם ביקשתם המלצה ולצוות הניהול של משבק. אם לא העליתם תמונת פרופיל, החברים רואים תמונת ברירת מחדל התואמת את המגדר שציינתם בבקשת ההצטרפות. איננו מוכרים מידע ואיננו משתפים אותו לשיווק, ואנחנו מוסרים אותו רק לפי דרישת חוק. אחרי אירוע, מי שהגיעו אליו רואים במשך 14 יום מי עוד הגיע. |
| site-pages.json | `policy.sections.4.p` | SEC-04 changed | مشبكني يساعدك في البحث داخل المجتمع وكتابة الرسائل. لا نحفظ محادثاتك معه، ولا يرسل أي شيء باسمك، ولا يقرر في قبول الطلبات أو التوصيات. لمنع مشبكني من اقتراحك على أعضاء آخرين، يمكنك تفعيل خيار "لا تقترحني في مشبكني" في ملفك الشخصي. للإجابة، يرسل مشبكني إلى Anthropic سؤالك وملفك الشخصي وتسجيلاتك في الفعاليات، ومقتطفًا قصيرًا من سيرتك الذاتية عند رفعها، والملفات الظاهرة للأعضاء الذين قد يناسبون السؤال، دون أرقام هواتف أو عناوين بريد إلكتروني. | Mashbakni helps you search the community and write messages. We do not store your conversations with it, it never sends anything on your behalf, and it never decides on applications or referrals. If you prefer not to be suggested to other members by Mashbakni, turn on "Don't suggest me in Mashbakni" in your profile. To answer, Mashbakni sends Anthropic your question, your profile and the events you registered for, a short excerpt of your CV if you uploaded one, and the profiles members can see of people who may fit; never phone numbers or email addresses. | משבקני עוזר לחפש בקהילה ולנסח הודעות. איננו שומרים את השיחות שלכם איתו, הוא אף פעם לא שולח דבר בשמכם ואינו מחליט על בקשות או המלצות. אם אינכם רוצים שמשבקני יציע אתכם לחברים אחרים, הפעילו את האפשרות "אל תציעו אותי במשבקני" בפרופיל. כדי לענות, משבקני שולח ל-Anthropic את השאלה, את הפרופיל שלכם ואת האירועים שנרשמתם אליהם, קטע קצר מקורות החיים אם העליתם, ואת הפרופילים הגלויים של חברות וחברים שעשויים להתאים, בלי מספרי טלפון וכתובות אימייל. |
| site-pages.json | `policy.sections.9.p` | SEC-04 changed | نستخدم فقط ملفات تعريف الارتباط الضرورية: جلسة تسجيل الدخول، واللغة، وخطوة تسجيل الدخول. إحصاءات الزيارات عندنا لا تستخدم ملفات تعريف الارتباط ولا تحفظ عنوان IP. يمكنك تعطيل ملفات تعريف الارتباط من إعدادات المتصفح، لكن ذلك قد يمنع تسجيل الدخول. صفحة الدخول تعرض زر الدخول من Google، وتقدّمه Google وفق سياستها. | We use essential cookies only: your sign-in session, your language and the sign-in step. Our visit statistics use no cookies and store no IP address. You can disable cookies in your browser, but you may then be unable to sign in. The sign-in page loads Google's sign-in button, which Google provides under its own policy. | אנחנו משתמשים רק בעוגיות חיוניות: סשן הכניסה, השפה ושלב הכניסה. סטטיסטיקת הביקורים שלנו אינה משתמשת בעוגיות ואינה שומרת כתובת IP. אפשר לכבות עוגיות בדפדפן, אך אז ייתכן שלא תוכלו להיכנס. עמוד הכניסה טוען את כפתור הכניסה של Google, ש-Google מספקת לפי המדיניות שלה. |
| site-pages.json | `accessibility.sections.4.p` | A11Y-16 changed | لأي صعوبة في استخدام الموقع أو اقتراح للتحسين، يمكنك التواصل مع مسؤول إمكانية الوصول، وسنرد خلال أيام العمل. لطلب ترتيب يسهّل حضور فعالية، مثل الوصول بكرسي متحرك أو حضور مرافق، يمكن التواصل مع مسؤول إمكانية الوصول قبل الفعالية. | If something on the site is hard to use, or you have a suggestion, contact our accessibility coordinator and we will reply within a few working days. To ask for an arrangement that makes an event easier to attend, such as wheelchair access or a companion, contact the accessibility coordinator before the event. | אם משהו באתר קשה לשימוש או שיש לכם הצעה לשיפור, פנו לרכז הנגישות ונחזור אליכם תוך כמה ימי עבודה. לבקשת התאמה שתקל על ההגעה לאירוע, למשל גישה בכיסא גלגלים או מלווה, אפשר לפנות לרכז הנגישות לפני האירוע. |
| site-pages.json | `policy.sections.3.li.5` | SEC-04 added | Google Workspace (حساب كو-إمباكت): دعوات التقويم للفعاليات عند التسجيل فيها، وتصل إلى Google عناوين البريد الإلكتروني للمسجّلين وتفاصيل الفعالية | Google Workspace (Co-Impact's account): calendar invitations to the events you register for. Google receives your email address and the event details | Google Workspace (החשבון של קו-אימפקט): הזמנות ליומן לאירועים שנרשמתם אליהם. Google מקבלת את כתובת האימייל ואת פרטי האירוע |
| site-pages.json | `policy.sections.5.li.4` | SEC-04 added | رسائل الواتساب المرسلة إلى رقم مشبك يقرأها فريق مشبك للرد عليها، وتُحفظ حاليًا دون مدة محددة، وتُحذف رسائل العضو مع حذف حسابه | Messages sent to Mashbak's WhatsApp number are read by the Mashbak team to answer them. For now they are kept with no fixed end date; a member's messages are deleted with their account | הודעות וואטסאפ שנשלחות למספר של משבק נקראות על ידי צוות משבק כדי לענות עליהן. כרגע הן נשמרות בלי מועד מחיקה קבוע, והודעות של חברה או חבר נמחקות יחד עם החשבון |
| public-site.json | `login.badge` | CT-34 deleted | (deleted) | (deleted) | (deleted) |
| app-dictionary.json | `home.pillars` | CT-34 deleted | (deleted) | (deleted) | (deleted) |
| app-dictionary.json | `about.values` | CT-34 deleted | (deleted) | (deleted) | (deleted) |
| app-dictionary.json | `apply.age` | CT-34 deleted | (deleted) | (deleted) | (deleted) |
| app-dictionary.json | `apply.terms` | CT-34 deleted | (deleted) | (deleted) | (deleted) |
| app-dictionary.json | `login.demoSub` | CT-34 deleted | (deleted) | (deleted) | (deleted) |
| app-dictionary.json | `app.members.connectPh` | CT-34 deleted | (deleted) | (deleted) | (deleted) |
| app-dictionary.json | `app.jobs.referralHint` | CT-34 deleted | (deleted) | (deleted) | (deleted) |
| app-dictionary.json | `app.connections.incoming` | CON-04 deleted | (deleted) | (deleted) | (deleted) |

## 3. Decisions log paragraph

D87 (proposed) | 2026-11-16 | **Wording pass from the 16 Nov review (package B).** The Hebrew rule in `docs/DOMAIN-RULES.md` no longer prescribes את/ה: Hebrew uses חברות וחברים for members in general, infinitives and nouns for instructions, buttons and labels, שלך, and a noun or no gendered verb about a named member (הסכמה מ{name}); no slash forms. A new table gives the one word per thing in English and Hebrew next to the Arabic (chat request, referral request and "Agreed to refer", Needs you and Sent, job not role, Reserve my seat, Attended / הגיעו, ticket code, Sign in, Programs and groups), with American English spelling. Applied to the app's message files: 94 Hebrew slash forms removed (0 left outside `templates.json` and `notify-vars.json`, which package A rewrites), English sign-in wording made one ("Sign in", "Member sign-in", "Sign out"), the last gendered Arabic about members fixed («مجالات المساعدة»، «مساعدتك للآخرين»، «اقتراح»، the 15 Admin imperatives), badges named by the activity in all three languages (توصيات، تشبيك، مساعدة، تعيين ناجح، إرشاد), «المُرسَلة» for the Activity tab of sent requests so «طلباتي» names only the member's help requests, «البرامج والمجموعات» in Admin, and nine unused keys that broke the rules deleted. The privacy policy names Twilio as live, Google Workspace calendar invitations, what Mashbakni sends to Anthropic (with the CV excerpt), attendee visibility for 14 days, the WhatsApp inbox and its current retention, and Google's sign-in button; the accessibility statement points to the video on the About page and says how to ask for an event accommodation (both dated 16 Nov 2026, for Mustafa's review). `tests/unit/copy-rules.test.ts` now checks every message string and template for Hebrew slash forms, em or en dashes, a spaced hyphen used as a dash, heart emojis and משבכ (the slash check on `templates.json` and `notify-vars.json` is a todo until package A's rewrite is merged).

## 4. Needs another package (or the main session)

- **Main session, after merging A:** in `tests/unit/copy-rules.test.ts`, turn the `it.todo` "no Hebrew slash form ... in templates.json and notify-vars.json" into a normal `it` (`expect(hitsFor(HEBREW_SLASH, packageAFiles)).toEqual([])`). Today it would find 10 template strings and 2 `notify-vars` strings.
- **D** (`src/components/site/Header.tsx`): the header strings are hard-coded ("Member login", "כניסה לקהילה", «دخول الأعضاء»); read `public-site.nav.login` instead (now "Member sign-in" / «כניסת חברים» / «دخول الأعضاء»), CON-16. `tests/e2e/product-review.spec.ts:24` mentions "Member login" only in a comment.
- **D** (A11Y-16 link): add a link to the accessibility statement on the member Account page and under the sign-in card (`site-pages footer.accessibility` can be the label).
- **D**: if A11Y-01 (focus outline) or A11Y-03 (320 px header) does not ship in this round, remove the matching line from `site-pages accessibility.sections.2.li` ("A clear focus outline ...", "Zooming the page without losing content") in the three languages before deploying.
- **C** (CT-28): pass the Admin overview and companies counters through `count()` (they print «15 أعضاء», «305 وظائف»). The campaign form strings no longer need `count()`: they are "label: n".
- **A** (`templates.json`, `notify-vars.json`): CT-03, CT-14, CT-15, CT-16 (`referral.accepted`), CT-17 (`event_registered`, `unsubscribe.body`), CT-20 (`application_received`), CT-33 (`application_approved.subject`), and the two Hebrew slash forms in `notify-vars.json` (`referral.declined`, `digest.jobs`). `templates.json event_registered` en still says "You're registered" in its subject, which `tests/integration/notify-m3.test.ts:127` expects; the app now says "Your seat is reserved".
- **E** (SEC-03): the policy now says a member's WhatsApp messages are deleted with the account; that is true once SEC-03 is merged.
- **Mustafa / Co-Impact** (A11Y-16): the accessibility coordinator's direct phone and the office address (the statement shows only the general WhatsApp number); the policy paragraphs listed under SEC-04 above; a native Hebrew read of the new Hebrew lines (the Hebrew pass was on hold, D50; these are the review's proposals, applied with small grammar fixes).
- **Seed data, no owner** (CT-23, CT-27): `src/server/seed/data/companies-seed.json` stores Arab institutions with a Hebrew primary name (rename to Arabic, keep Hebrew and English in `aliases`); `site-settings-and-about-sections.json` WORKING_HOURS uses "Sunday - Thursday" and "9:00 AM - 5:00 PM" (review: «من الأحد إلى الخميس» / "Sunday to Thursday" / «ראשון עד חמישי», «من 9:00 إلى 17:00» / "9:00 to 17:00" / «9:00 עד 17:00», "Friday and Saturday" / «שישי ושבת»); the live value is changed by the team in Admin settings.
- **Left as is, on purpose:** the Hebrew nav label «חברים» (bottom bar width; «חברות וחברים» may not fit at 390 px; a decision for Mustafa), `member-engagement asks.tagsPh` in Latin letters in Arabic (tags may need to match existing English tags), Hebrew plural imperatives that are not slash forms (D50: no full Hebrew pass), and the unused `app-dictionary` keys that break no rule.

## 5. Tests

- `tests/unit/copy-rules.test.ts`: new block "copy rules per UI string (review 16 Nov 2026)": reads every message file and `templates.json`; a pattern self-check (catches את/ה and מנטור/ית, ignores Twilio/SMS and URLs; catches "Sunday - Thursday", ignores sign-in and 20-minute); for each rule (Hebrew slash form, em or en dash, spaced hyphen as a dash, heart emoji, משבכ) one test on the app's message files and one on `templates.json` + `notify-vars.json` (the Hebrew slash one is `it.todo` until package A's rewrite).
- `tests/e2e/smoke.spec.ts:94`: stale, updated on purpose ("Log out" button is now "Sign out").
- Runs in this worktree: `npm run typecheck` clean; `npm run lint` clean; `npm test` 78 files, 956 passed, 1 todo. Integration and e2e not run (shared databases, per the brief). `tests/e2e/events.spec.ts` clicks the waitlist button by the text «قائمة الانتظار», which is still contained in the new «الانضمام إلى قائمة الانتظار».
- Browser: a dev server on port 3102 (Turbopack does not follow the symlinked node_modules, so `--webpack`), Playwright at 390 and 1440 px on /he, /he/login, /he/application, /ar/accessibility, /he/app, /he/app/jobs, /ar/app/events, /ar/app/activity, /ar/app/members, /he/app/profile with the demo member: no page errors, no horizontal overflow, the new strings render (for example «חברות וחברי משבק בחברה: 3» on job rows). The stylesheet did not load in this webpack dev setup, so layout and line breaks of the longer labels (Hebrew «הגשת בקשת הצטרפות» in the header and sticky button, Arabic «الانضمام إلى قائمة الانتظار») were NOT checked visually; check them on the merged build. Screenshots: `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/build/B/`.
