# Package C: Admin (review of 16 Nov 2026)

Builder C, worktree `/home/claude/mashbak/.claude/worktrees/agent-a17c0819a14891a83`. No migration, no commit. Checked in the browser on a dev server at port 3103 (Arabic, 390 and 1440 px; screenshots in `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/build/C/`).

## 1. Findings handled

| ID | Status | What changed |
|---|---|---|
| UI-01 | Done | `Tabs` (`components/ui/index.tsx`) is the `.seg` switcher: white chosen tab with `aria-current="page"`, no navy fill; more than three tabs are two columns on a phone (labels may wrap to two lines), one row from `sm`; count pill `badge badge-mint py-0`. `wrap` prop kept as a no-op. Notifications (5 tabs), event page (5), applications (4), dropdowns (12) all show every tab at 390. |
| UI-02, ADM-12 | Done | Settings grouped (home, About page, contact, time limits, other), each row named in the page language with the key as a small LTR hint; the two whole-number keys are a number field; the 18 unused keys (`UNUSED_SETTING_KEYS` in `lib/schemas/settings.ts`, verified by grep) are hidden from the page, kept in the table and schema. `#KEY` anchors, `textarea[name=value]` and the HERO_FACTS form unchanged (e2e `admin.spec.ts` still applies). The error box is now `Notice tone="red"` (UI-07 for this file). |
| UI-03 | Done | No margin on `dir="ltr"` children: age line, overview device and funnel rows, contact message email and phone, dropdowns pending badge, event header counts. |
| UI-04 (Admin) | Done | `bidi` on the overview recent-application names and lines, the application list and detail name, the Admin jobs title cell, the overview event titles. (Job page `h1` is package D.) |
| UI-05 | Done | `TestSendForm` fieldset `min-w-0`; channel labels wrap instead of being cut; icons hidden below `sm`. |
| UI-13 | Done | `DeleteButton` trigger is neutral (`text-ink-2`), red only inside the dialog; new `compact` form (bin icon, label as `sr-only`) used on the jobs rows. Search and filter submits are `btn-outline` (members, jobs, companies, audit, send log); repeated row approvals are `btn-secondary` (mentor requests, dropdown suggestions), reject `btn-outline`; the calendar "connect" and overview "new event" are outline so the screen keeps one navy button. |
| ADM-01 | Done (badge only) | Nav item "WhatsApp and email" carries unread WhatsApp messages + failed sends of the last 7 days (`navBadges`). No email (as the brief says). |
| ADM-02 | Done (badge only) | Nav item "Members" carries open deletion requests, red when one is 21 days old or more. No email. |
| ADM-03 | Done | First line of the overview, only when non-zero: «رسائل لم تصل خلال 7 أيام: n», linking to `?tab=log&status=failed`. |
| ADM-04 | Done | Six counters replaced by "Needs you" (pending applications, unread WhatsApp, deletion requests, mentor requests, unanswered contact messages; each hidden at zero; the failed sends are the ADM-03 line above it, not repeated). Upcoming events are rows with registered / capacity. Active members, open jobs, accepted chats and referral requests moved into "How members use Mashbak". One query per Admin page (`lib/data/pg/admin-attention.ts`) plus the existing WhatsApp unread count. |
| ADM-05 | Done | Make admin and remove admin go through `ConfirmButton` with a title naming the member and the body from the finding (Arabic reworded without a gendered verb, D68). |
| ADM-06 | Done | «رفض» opens a dialog with the line «سنرسل الرفض الآن بالبريد وواتساب.», a note that "do not notify" sends nothing, the reason field (moved out of the main form) and «إرسال الرفض». The dialog sits inside the review form, so the note and "do not notify" still submit with it. |
| ADM-07 | Done | New events default to `draft`, with the hint under the status field on new events only. |
| ADM-10 | Done | Live search on the registrations tab (name in either spelling, email, phone typed 05x or +972, from the third digit). After a check-in the row shows the time and «تراجع» for two minutes; `undoCheckinAction` sets the ticket back to registered, audited as `event.checkin` with `undo: true`. Tried once on local data (checked in the demo member, undid it; net zero). |
| ADM-11 | Partly | The 22 missing action names (ar, en, he) are in `admin-ops.json` `auditActions`, merged into the audit page labels and filter. Not done: names instead of ids in the detail cell (M), and the `AuditAction` type in `lib/types.ts` (not my file; see section 4). |
| ADM-13 | Done | Each attendance step "Send" opens a dialog with the number of people; the seat-offer fields still submit with it. |
| ADM-14 | Done | Tabs «تأكيدات الحضور» and «عند الباب»; header link «صفحة الفعالية». New keys, the old keys are untouched. |
| ADM-19 | Done | Nav «واتساب والبريد» and «نموذج التواصل» (also the two page titles); drawer order overview, then a "daily work" group (applications, members, events, WhatsApp and email, contact form), then content, then system. |
| ADM-20 | Done | The group page takes several emails (one per line, commas or spaces, up to 50) and reports how many were added and which have no active member. The single `email` field of the action still works. "Groups" filter chip on Programs not done. |
| ADM-22 | Done | Age shows «36 سنة» (`count()`), the birth date only as a hover title. |
| CON-06 | Done | `fmtDateTime(iso, locale, dateOpts)` in `lib/format.ts` («الخميس، 19 نوفمبر · 19:00»), used for the event header; check-in times use `fmtTime`. `fmtDate` asked for an hour now defaults to `hour12: false` instead of dropping the hour, so `hooks.ts:91`, `bulk.ts:207`, `event-wa.ts:83` (package A) keep working and can switch to `fmtDateTime` when A wants. |
| CON-09 | Done | `PageHeader` renders the member app's `PageTitle` (actions wrap under the title on a phone); `Empty` deleted, its 3 uses and the 14 inline Admin empties are `EmptyState`. |
| A11Y-06 | Done | `Notice` has `role="alert"` for red, `role="status"` otherwise, and an optional `id` for `aria-describedby`; the redundant role wrappers in Admin files removed (test ids kept). Member-app wrappers are package D's. |
| A11Y-02 (Admin) | Done | Every Admin page title is «الإدارة: <page name> \| مشبك» (`lib/admin-meta.ts`, absolute titles, because a layout template does not reach the overview page in its own folder); event and group pages use the item's name. |
| SEC-05 | Done (display) | The send log shows «رسالة خاصة بين عضوين. لا يظهر نصها هنا بعد الإرسال.» instead of the preview for `connection_request`, `job_application`, `job_application_update`, `ask_reply`, `contact_reply` once the row is not pending (`lib/private-log.ts`). Clearing the stored text is package A's (section 4). |
| SEO-04 | Done | `scripts/smoke.mjs`: on host `mashbak.org`, `/ar` has no `X-Robots-Tag`, `robots.txt` has `Allow: /` and the sitemap line and no `Disallow: /`, `/ar/app` is `noindex, nofollow`, the sitemap lists `https://mashbak.org/ar`. |
| UI-08 (Admin) | Partly | Overview, event page, applications, audit, notifications inbox and log on the 12/14/16/20/28 scale (no 11, 13, 15, 18, 24, 30 px there). Other Admin pages still have `text-sm`/`text-xs`. |
| UI-20 (Admin) | Done | Admin back links use `BackLink` (chevron): event page, new event, group page, application detail on a phone. |
| Small fixes found on the way | Done | WhatsApp inbox "member" badge linked to `/<locale>/members/<id>` (a 404); now `/<locale>/app/members/<id>`. `text-ink-3` (no such token) replaced by `text-ink-2`. Nav dots use one red (`#b3261e`). |
| ADM-15, ADM-16, ADM-17, ADM-18, ADM-21 | Skipped | ADM-16, 17, 18 are M. ADM-15 needs an audience count endpoint for the broadcast dialog (more than S). ADM-21 would break the deliberate `tests/unit/gaps-admin.test.ts` checks on the Mashbakni setup hint; worth a decision first. |

## 2. New UI strings (COPY-CHANGES rows)

All new strings are in a new file `src/i18n/messages/admin-ops.json` (read through `src/i18n/admin-ops.ts`), so no existing message file was touched.

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| src/i18n/messages/admin-ops.json | titlePrefix | new | الإدارة: {page} | Admin: {page} | ניהול: {page} |
| src/i18n/messages/admin-ops.json | nav.daily | new | العمل اليومي | Daily work | עבודה יומיומית |
| src/i18n/messages/admin-ops.json | nav.notifications | new | واتساب والبريد | WhatsApp and email | וואטסאפ ומייל |
| src/i18n/messages/admin-ops.json | nav.messages | new | نموذج التواصل | Contact form | טופס יצירת קשר |
| src/i18n/messages/admin-ops.json | attention.title | new | بحاجة إليك | Needs you | ממתין לך |
| src/i18n/messages/admin-ops.json | attention.clear | new | لا شيء ينتظرك الآن. | Nothing is waiting for you now. | אין כרגע משהו שממתין לך. |
| src/i18n/messages/admin-ops.json | attention.failed | new | رسائل لم تصل خلال 7 أيام: {n} | Messages not delivered in the last 7 days: {n} | הודעות שלא נמסרו ב-7 הימים האחרונים: {n} |
| src/i18n/messages/admin-ops.json | attention.failedCta | new | عرض الرسائل | View messages | צפייה בהודעות |
| src/i18n/messages/admin-ops.json | attention.pending | new | طلبات عضوية بانتظار القرار | Applications waiting for a decision | בקשות הצטרפות שממתינות להחלטה |
| src/i18n/messages/admin-ops.json | attention.unreadWa | new | ردود واتساب لم تُقرأ | Unread WhatsApp replies | תגובות וואטסאפ שלא נקראו |
| src/i18n/messages/admin-ops.json | attention.deletion | new | طلبات حذف حساب | Account deletion requests | בקשות למחיקת חשבון |
| src/i18n/messages/admin-ops.json | attention.deletionLate | new | طلب واحد على الأقل مضى عليه 21 يومًا | At least one is 21 days old | לפחות אחת מהן בת 21 יום |
| src/i18n/messages/admin-ops.json | attention.mentors | new | طلبات إرشاد بانتظار الموافقة | Mentor requests waiting for approval | בקשות מנטורינג שממתינות לאישור |
| src/i18n/messages/admin-ops.json | attention.contact | new | رسائل تواصل بلا رد | Contact messages with no reply | הודעות יצירת קשר בלי מענה |
| src/i18n/messages/admin-ops.json | attention.usage | new | الأعداد | Numbers | מספרים |
| src/i18n/messages/admin-ops.json | attention.deletionBadge | new | طلبات حذف حساب مفتوحة: {n} | Open account deletion requests: {n} | בקשות פתוחות למחיקת חשבון: {n} |
| src/i18n/messages/admin-ops.json | attention.notifyBadge | new | ردود واتساب لم تُقرأ ورسائل لم تصل: {n} | Unread WhatsApp replies and undelivered messages: {n} | תגובות וואטסאפ שלא נקראו והודעות שלא נמסרו: {n} |
| src/i18n/messages/admin-ops.json | members.makeAdminTitle | new | منح صلاحية الإدارة: {name} | Make {name} an admin | מתן הרשאת ניהול ל{name} |
| src/i18n/messages/admin-ops.json | members.makeAdminBody | new | صلاحية الإدارة تعني الوصول إلى كل بيانات الأعضاء والطلبات والإرسال للجميع. | They will see all member and application data and can send to everyone. | הרשאת ניהול נותנת גישה לכל נתוני החברים והבקשות ולשליחה לכולם. |
| src/i18n/messages/admin-ops.json | members.removeAdminTitle | new | سحب صلاحية الإدارة: {name} | Remove admin access: {name} | הסרת הרשאת ניהול: {name} |
| src/i18n/messages/admin-ops.json | members.removeAdminBody | new | ينتهي الوصول إلى بيانات الأعضاء والطلبات والإرسال للجميع. | Access to member and application data and sending to everyone ends. | הגישה לנתוני החברים והבקשות ולשליחה לכולם תסתיים. |
| src/i18n/messages/admin-ops.json | applications.rejectTitle | new | رفض الطلب: {name} | Reject application: {name} | דחיית הבקשה: {name} |
| src/i18n/messages/admin-ops.json | applications.rejectBody | new | سنرسل الرفض الآن بالبريد وواتساب. | The rejection is sent now by email and WhatsApp. | הדחייה תישלח עכשיו במייל ובוואטסאפ. |
| src/i18n/messages/admin-ops.json | applications.rejectSilentBody | new | مع اختيار "دون إرسال إشعار" لا نرسل شيئًا. | With "Don't notify the applicant" chosen, nothing is sent. | כשנבחר "לא לשלוח הודעה", לא נשלח דבר. |
| src/i18n/messages/admin-ops.json | applications.rejectSend | new | إرسال الرفض | Send rejection | שליחת הדחייה |
| src/i18n/messages/admin-ops.json | events.draftHint | new | تبقى الفعالية مسودة حتى اختيار "منشور". | The event stays a draft until you choose Published. | האירוע נשאר טיוטה עד שבוחרים "פורסם". |
| src/i18n/messages/admin-ops.json | events.confirmTab | new | تأكيدات الحضور | Confirmations | אישורי הגעה |
| src/i18n/messages/admin-ops.json | events.doorTab | new | عند الباب | At the door | בכניסה |
| src/i18n/messages/admin-ops.json | events.eventPage | new | صفحة الفعالية | Event page | עמוד האירוע |
| src/i18n/messages/admin-ops.json | events.searchPh | new | بحث بالاسم أو الهاتف | Search by name or phone | חיפוש לפי שם או טלפון |
| src/i18n/messages/admin-ops.json | events.noMatch | new | لا أحد بهذا الاسم أو الرقم. | Nobody with this name or number. | אין אף אחד בשם או במספר הזה. |
| src/i18n/messages/admin-ops.json | events.undo | new | تراجع | Undo | ביטול |
| src/i18n/messages/admin-ops.json | events.undone | new | تم التراجع عن تسجيل الحضور. | Check-in undone. | סימון ההגעה בוטל. |
| src/i18n/messages/admin-ops.json | events.undoLate | new | مرّت دقيقتان، فلم يعد التراجع ممكنًا. | Two minutes have passed, so it can no longer be undone. | עברו שתי דקות, ולכן אי אפשר לבטל עוד. |
| src/i18n/messages/admin-ops.json | events.sendTitle | new | إرسال على واتساب: {step} | Send on WhatsApp: {step} | שליחה בוואטסאפ: {step} |
| src/i18n/messages/admin-ops.json | events.sendBody | new | عدد من تصلهم الرسالة على واتساب: {n}. | People who get this on WhatsApp: {n}. | מספר האנשים שיקבלו את ההודעה בוואטסאפ: {n}. |
| src/i18n/messages/admin-ops.json | settings.groups.home | new | الصفحة الرئيسية | Home page | עמוד הבית |
| src/i18n/messages/admin-ops.json | settings.groups.about | new | صفحة عن مشبك | About page | עמוד אודות |
| src/i18n/messages/admin-ops.json | settings.groups.contact | new | التواصل | Contact | יצירת קשר |
| src/i18n/messages/admin-ops.json | settings.groups.limits | new | المهل | Time limits | מגבלות זמן |
| src/i18n/messages/admin-ops.json | settings.groups.other | new | أخرى | Other | אחר |
| src/i18n/messages/admin-ops.json | settings.labels.HERO_FACTS | new | أرقام الصفحة الرئيسية | Home page numbers | מספרים בעמוד הבית |
| src/i18n/messages/admin-ops.json | settings.labels.HERO_SECTION | new | نص الواجهة في الصفحة الرئيسية | Home page hero text | טקסט הפתיחה בעמוד הבית |
| src/i18n/messages/admin-ops.json | settings.labels.ABOUT_PLATFORM_SECTION | new | عن المنصة | About the platform | על הפלטפורמה |
| src/i18n/messages/admin-ops.json | settings.labels.VISION_MISSION_SECTION | new | الرؤية والرسالة | Vision and mission | חזון ושליחות |
| src/i18n/messages/admin-ops.json | settings.labels.PRINCIPLES_SECTION | new | مبادئنا | Our principles | העקרונות שלנו |
| src/i18n/messages/admin-ops.json | settings.labels.OUR_VALUES_SECTION | new | قيمنا | Our values | הערכים שלנו |
| src/i18n/messages/admin-ops.json | settings.labels.WHY_MASHBEK_SECTION | new | لماذا مشبك | Why Mashbak | למה משבק |
| src/i18n/messages/admin-ops.json | settings.labels.CONTACT_INFO | new | بيانات التواصل | Contact details | פרטי התקשרות |
| src/i18n/messages/admin-ops.json | settings.labels.WORKING_HOURS | new | ساعات العمل | Working hours | שעות פעילות |
| src/i18n/messages/admin-ops.json | settings.labels.CONTACT_REQUEST_COOLDOWN_DAYS | new | أيام الانتظار قبل طلب دردشة جديد للعضو نفسه | Days to wait before a new chat request to the same member | ימי המתנה לפני בקשת שיחה חדשה לאותו חבר או חברה |
| src/i18n/messages/admin-ops.json | settings.labels.CANCELLATION_DEADLINE_HOURS | new | مهلة الإلغاء الافتراضية (ساعات) | Default cancellation deadline (hours) | מועד ביטול ברירת מחדל (שעות) |
| src/i18n/messages/admin-ops.json | settings.advanced | new | تعديل النص الكامل (JSON) | Edit the full text (JSON) | עריכת הטקסט המלא (JSON) |
| src/i18n/messages/admin-ops.json | log.private | new | رسالة خاصة بين عضوين. لا يظهر نصها هنا بعد الإرسال. | A private message between two members. Its text is not shown here after sending. | הודעה פרטית בין חברות וחברים. הטקסט שלה לא מוצג כאן אחרי השליחה. |
| src/i18n/messages/admin-ops.json | auditActions.event.save | new | حفظ فعالية | Event saved | שמירת אירוע |
| src/i18n/messages/admin-ops.json | auditActions.event.delete | new | حذف فعالية | Event deleted | מחיקת אירוע |
| src/i18n/messages/admin-ops.json | auditActions.event.checkin | new | تسجيل حضور | Check-in | סימון הגעה |
| src/i18n/messages/admin-ops.json | auditActions.event.promote | new | نقل من قائمة الانتظار | Moved up from the waitlist | העברה מרשימת ההמתנה |
| src/i18n/messages/admin-ops.json | auditActions.event.whatsapp | new | رسالة واتساب لمسجّلي فعالية | WhatsApp to an event's registrants | הודעת וואטסאפ לנרשמים לאירוע |
| src/i18n/messages/admin-ops.json | auditActions.event.autoflow | new | تشغيل أو إيقاف الإرسال التلقائي لفعالية | Event auto-send switched on or off | הפעלה או עצירה של שליחה אוטומטית לאירוע |
| src/i18n/messages/admin-ops.json | auditActions.event.answer | new | رد مسجّل على رسالة فعالية | A registrant answered an event message | תשובה של נרשמים להודעת אירוע |
| src/i18n/messages/admin-ops.json | auditActions.job.update | new | تعديل وظيفة | Job updated | עדכון משרה |
| src/i18n/messages/admin-ops.json | auditActions.job.delete | new | حذف وظيفة | Job deleted | מחיקת משרה |
| src/i18n/messages/admin-ops.json | auditActions.company.save | new | حفظ شركة | Company saved | שמירת חברה |
| src/i18n/messages/admin-ops.json | auditActions.company.delete | new | حذف شركة | Company deleted | מחיקת חברה |
| src/i18n/messages/admin-ops.json | auditActions.company.sync | new | مزامنة وظائف شركة | Company jobs synced | סנכרון משרות של חברה |
| src/i18n/messages/admin-ops.json | auditActions.member.delete | new | حذف حساب عضو | Member account deleted | מחיקת חשבון |
| src/i18n/messages/admin-ops.json | auditActions.broadcast.send | new | إرسال إعلان | Announcement sent | שליחת הודעה לכולם |
| src/i18n/messages/admin-ops.json | auditActions.members.export | new | تنزيل قائمة الأعضاء | Member list downloaded | הורדת רשימת החברים |
| src/i18n/messages/admin-ops.json | auditActions.campaign.send | new | إرسال واتساب من قالب | WhatsApp template sent | שליחת וואטסאפ מתבנית |
| src/i18n/messages/admin-ops.json | auditActions.campaign.test | new | تجربة واتساب من قالب | WhatsApp template test | בדיקת וואטסאפ מתבנית |
| src/i18n/messages/admin-ops.json | auditActions.whatsapp.reply | new | رد في محادثة واتساب | WhatsApp reply | תשובה בשיחת וואטסאפ |
| src/i18n/messages/admin-ops.json | auditActions.whatsapp.optout | new | إيقاف رسائل واتساب لعضو | WhatsApp messages stopped for a member | עצירת הודעות וואטסאפ |
| src/i18n/messages/admin-ops.json | auditActions.calendar.connect | new | ربط تقويم Google | Google Calendar connected | חיבור יומן Google |
| src/i18n/messages/admin-ops.json | auditActions.calendar.disconnect | new | فصل تقويم Google | Google Calendar disconnected | ניתוק יומן Google |
| src/i18n/messages/admin-ops.json | auditActions.phone.verify | new | تأكيد رقم هاتف | Phone number verified | אימות מספר טלפון |
| src/i18n/messages/admin-ops.json | groups.emails | new | عناوين البريد الإلكتروني، عنوان في كل سطر | Email addresses, one per line | כתובות מייל, כתובת בכל שורה |
| src/i18n/messages/admin-ops.json | groups.emailsHint | new | حتى 50 عنوانًا في المرة الواحدة. | Up to 50 at a time. | עד 50 בכל פעם. |
| src/i18n/messages/admin-ops.json | groups.added | new | أُضيفوا إلى المجموعة: {n} | Added to the group: {n} | נוספו לקבוצה: {n} |
| src/i18n/messages/admin-ops.json | groups.missing | new | لا عضو فعّال بهذه العناوين: {list} | No active member with these emails: {list} | אין חברות או חברים פעילים עם הכתובות האלה: {list} |

## 3. Decisions log (one paragraph)

Admin review of 16 Nov 2026 (package C): Admin now tells the team what waits on it. The overview opens with "Needs you" (pending applications, unread WhatsApp, account deletion requests, mentor requests, unanswered contact messages, each hidden at zero) and, above it, a red line for messages not delivered in 7 days; the nav badges count unread WhatsApp plus failed sends on "WhatsApp and email" and open deletion requests on "Members" (red from 21 days). Risky one-taps ask first: make or remove admin, reject an application (dialog with the reason and «إرسال الرفض»), each event WhatsApp step (with the count). New events start as drafts. The registrations list has a live search by name, email or phone and a two-minute undo of a check-in (audited as `event.checkin`, `undo: true`). Admin uses the member app's components: `.seg` tabs in two columns on a phone, `PageTitle`, `EmptyState`, `BackLink`, `Notice` with `role="alert"` or `"status"`; delete is neutral until its dialog. Settings are grouped and named, and the 18 keys the site never reads are hidden (kept in the table). The send log no longer shows the text of private member messages once sent. Every Admin page title reads «الإدارة: <page> | مشبك». `fmtDateTime` gives one 24-hour date and time shape. The nav calls the two inboxes "WhatsApp and email" and "Contact form". The post-deploy smoke test now fails if mashbak.org stops being indexable.

## 4. Needs another package

- **A (notify)**: SEC-05 storage part: after a final status for `connection_request`, `job_application`, `job_application_update`, `ask_reply`, `contact_reply`, clear `subject`, `body`, `html` on the `message_log` row (`server/notify/index.ts` or the outbox). `PRIVATE_TEMPLATES` in `src/lib/private-log.ts` is the list; import it so both sides agree. CON-06: switch `hooks.ts:91`, `bulk.ts:207`, `event-wa.ts:83` to `fmtDateTime` if a « · » shape is wanted in messages (they already get 24-hour times either way).
- **A (saveEvent, ADM-08)**: the cancel confirmation «سنبلغ n من المسجّلين بالإلغاء.» belongs with the cancel choice in `EventForm` (mine). I did not add it, so A's notification work and the form do not collide; tell me or the main session if A wants the dialog in the form.
- **B (wording)**: Hebrew `admin.makeAdmin` «הפוך למנהל/ת» and `admin.makeMember` «הפוך לחבר/ה» (slash forms) are now also the labels of the ADM-05 confirm buttons; `admin.applications.silent` and `notifyHint` in Hebrew use slash forms (quoted inside `rejectSilentBody`: «לא לשלוח הודעה», so rewording `silent` should keep those words or update `admin-ops.json` `applications.rejectSilentBody`). Keys no code reads any more (checked by grep, safe to delete under CT-34): `admin.json` `settings.heroFacts` and `events.attendance.tab`; `app-dictionary.json` `admin.nav.notifications`, `admin.nav.messages`, `admin.groups.people`, `admin.groups.communication`.
- **D (member app)**: UI-06 tokens: `Notice` and the overview still use the literals `#fdeceb`, `#f3c4bf`, `#8f1e18`, `#b3261e`; replace with `danger-*` once the tokens exist in `globals.css`. UI-09: Admin `text-sm` and `text-xs` line height comes from `@theme` (`--text-sm--line-height`, `--text-xs--line-height`). CON-05: D moves `ConfirmButton` to `components/ui/client.tsx` with a re-export from `components/admin/DeleteButton.tsx`; I changed `DeleteButton` in that file (neutral trigger, `compact`), so merge both: keep my `DeleteButton`, take D's `ConfirmButton` re-export. Member-app `Notice` role wrappers (`app/events/[id]/door/page.tsx`, `app/welcome/page.tsx`) are now redundant.
- **Types (`src/lib/types.ts`, owner unclear)**: add to `AuditAction` the actions the code writes: `event.whatsapp`, `event.autoflow`, `event.answer`, `campaign.send`, `campaign.test`, `whatsapp.reply`, `calendar.connect`, `calendar.disconnect` (labels already exist in `admin-ops.json` `auditActions`).
- **E (seo)**: `lib/admin-meta.ts` imports `SITE_NAME` from `lib/seo.ts`; keep that export.

## 5. Tests

- New unit test `tests/unit/admin-review-c.test.ts` (15 tests): CON-06 (`fmtDateTime`, 24-hour `fmtDate`), ADM-01 to ADM-04 (`needsYou`, `navBadges`), UI-02 and ADM-12 (`settingsLayout`, the 18 hidden keys, names in three languages), SEC-05 (`hidesLogText`), ADM-10 and ADM-20 (`matchesRegistration`, `groupEmails`), A11Y-06 and UI-01 (`Notice` roles, `Tabs` markup).
- e2e specs updated for changed behaviour (stale, not weakened; not run here): `apply.spec.ts` (reject through the dialog), `admin-events.spec.ts` (new event starts as draft, test chooses published), `d84.spec.ts` (confirm the WhatsApp step in the dialog), `door-groups.spec.ts` (emails textarea), `gaps-admin.spec.ts` (overview "Needs you" and event rows instead of the six tiles).
- Run here: `npm run typecheck` clean, `npm run lint` clean, `npm test` 79 files, 961 tests passed. Integration and e2e not run (brief).
- Local setup note: Turbopack could not resolve `next` through the `node_modules` symlink (it stops at the worktree root), so the worktree's `node_modules` is a hard-linked copy (`cp -al`) of the main one. Gitignored, nothing to commit.
