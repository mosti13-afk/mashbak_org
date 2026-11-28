# Package A: messages and events (review 16 Nov 2026)

Builder A, worktree `agent-a3ea3aabe535a2170`. Migration number 0032. Nothing committed, deployed or migrated against a shared database.

## 1. Findings handled

| ID | Status | What was done |
|---|---|---|
| MSG-02 | Done | `reminders.ts` survey audience: when the door checked anyone in, only checked-in members (`status = 'attended'` or `checked_in_at`); without any check-in, everyone who held a seat. A member whose WhatsApp thanks (`batch event:<id>:thanks`) is pending or sent for real is not asked again (a simulated one does not count, so nobody ends with nothing before Meta access). Copy unchanged. |
| MSG-03 | Done | New `reminderRecipient()` in `reminders.ts`: for an auto-flow event's 24 h reminder, a member who gets the "tomorrow" WhatsApp for real (phone, WhatsApp on, events category on WhatsApp as the outbox checks, Meta real, step already queued or still to come) gets the in-app item only (`emailOk` and `smsOk` false). Everyone else keeps the email. |
| MSG-04 | Done | `index.ts`: the weekly email is never pushed out by the cap (its once key keeps it to one a week); `request_waiting`, `request_no_answer` and `monthly_thanks` share `CAPPED_PER_WEEK = WEEKLY_CAP - 1 = 2`. `WEEKLY_CAP` stays 3 as the total. |
| MSG-06 | Done | `inAppBody()` in `index.ts`: the in-app item drops the email's greeting paragraph (only when the first paragraph is a short line ending in `،` `,` `!`), the rest is one line (space after a sentence, ` · ` after a bare line such as «الموعد: ...»). Items stored before keep their text (seed items too, see section 4). |
| MSG-09 | Done | `event-wa.ts`: the automatic thanks and "missed" go only when check-ins are at least 40% of seats held (`AUTO_AFTER_MIN_CHECKIN_SHARE`, `enoughCheckins`). `attendanceStats` gains `fewCheckins` for the Attendance tab (UI: package C). |
| MSG-10 | Done | `bulk.ts` `digestText`: the two count lines removed; keys `digest.asks` and `digest.newMembers` removed from `notify-vars.json`; the new-members query is gone. Skip rule: no digest when nothing personal is there (waiting, jobs, fitting jobs, person, post). A count of new posts no longer makes an email on its own (it would now be empty). |
| MSG-11 | Done | Subjects under 50 characters with realistic values (unit test over every template but `broadcast`): `job_application`, `job_application_update`, `ask_reply` as the finding says (the job and post title stay in the body; ask_reply body now names the post «{title}»); `request_waiting` en "{from} is waiting for your answer". |
| MSG-12, CT-03 | Done in my files | Zero Hebrew slash forms in `templates.json` and `notify-vars.json` (unit test). The `render.ts` FOOTER still has «את/ה»: see section 4. Where MSG-12 and CT-03 differ I took CT-03 for the approval body, rejection line, `referral.declined`, `digest.jobs`, `event_waitlisted` subject; MSG-11's shorter subjects for `job_application` and `ask_reply`. |
| MSG-13, CON-01, CT-14 | Done | `connection_request`, `connection_accepted` en and he say chat / שיחה; `event_registered` en "on Mashbak", he «מחכים במשבק». en subject "Chat request from {from}" (mirrors ar and he). |
| CT-15 | Done | `job_application_update` subject is about a referral request in en and he (without {job}, MSG-11). |
| CON-02, MSG-14 | Done | CTA of `connection_request` and `job_application` to `/app/activity` (same as `request_waiting`); `job_application` en label "View request" like the others. |
| UX-01 | Done (mostly present) | `application_approved` already had the sign-in button (`/login`) and `application_received` the programs button. Aligned the received button's en and he labels with ar: "Mashbak programs" / «התוכניות של משבק». |
| MSG-15 | Done | `{name}` is the first name (`greetingName`, compound first names such as «عبد الله» and "Abed Elrahman" kept whole) for members (`recipientFromRow`, bulk `recipientOf`), applicants and contact senders; admin emails unchanged; the digest still names the suggested person in full. `event-wa.ts` uses the same helper. |
| MSG-16 | Done | `event_survey` subject «رأيك في {event}» / "Your feedback on {event}" / «מה דעתך על {event}?». |
| MSG-17 | Done | `ACK_AR.forgot` «شكرًا على صراحتك. نلتقي في الفعالية القادمة.» |
| MSG-21 | Partly | SMS row only when there is no real WhatsApp row (`index.ts`). The SMS text format (event reminder with time and place, no URL) lives in `render.ts` `shortText`, not in my files: section 4. |
| MSG-24 | Done | `eventVars(e, l, { joinLink })`: reminders and the "changed" notice to seat holders show «أونلاين، <link>». Never for the waitlist or other messages. |
| MSG-25 | Done | New `event-timing.ts`: the 2 h reminder never goes 22:00 to 08:00 (an event after 08:30 gets it at 08:00; before 08:30 it is left out); the survey goes from 10:00 on the day after the end (still within two days). |
| MSG-29 | Done | ar and he quote a member's words with « », en with “ ” (templates and the referral note in `hooks.ts`). |
| BUG-05, ADM-08 | Done (server side) | Templates `event_cancelled` and `event_changed` (category events, not optional, no WhatsApp template, so email and in-app always; SMS where chosen). New `event-change-rules.ts` (pure) and `event-changes.ts`: `saveEvent` reads a snapshot before the save and calls `onEventSaved` after it. Published to cancelled before the start: `event_cancelled`; start moved by a minute or more, or place / online flag / online link changed, while published and in the future: `event_changed` with a seat line (registered or waitlist). Once per member per new time and place (`ev:<kind>:<event>:<hash>:<member>`), deferred to the outbox cron (every minute). The form may post `notify_change=0` to skip a change notice (default: tell); a cancellation is always told. The confirm dialog and checkbox are Admin UI: section 4. |
| BUG-02 | Done | Migration `0032_reregister_resets_answer.sql`: `register_for_event` clears `checked_in_at, rsvp, rsvp_at, rsvp_via, feedback, absence_reason` on a reused cancelled row, and deletes the `ev:confirm/tomorrow/seat_offer:<registration>` once keys, so the new seat gets those steps. `attendanceStats.declined` counts only `status = 'cancelled' and rsvp = 'declined'`. |
| MSG-01 | Not mine | P1 (member campaigns skipped as "unknown template"): `outbox.ts` and `campaign.ts` are outside package A. Still present in `outbox.ts` `ineligible()` on this base. Section 4. |
| MSG-18, MSG-19, MSG-22, MSG-23, MSG-28 | Not mine | `calendar/google.ts`, the notification settings page, `render.ts`. Section 4. |
| MSG-05, MSG-07, MSG-08, MSG-20, MSG-26, MSG-27 | Skipped | Not in this round (MSG-05), outside my files (MSG-07 campaign-audience), M effort (MSG-08), decisions (MSG-20, MSG-26), needs WhatsApp Manager (MSG-27). |

## 2. COPY-CHANGES rows

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| templates.json | application_received.cta.label | en, he aligned with ar (UX-01) | برامج مشبك | Mashbak programs | התוכניות של משבק |
| templates.json | application_approved.body | he without slash forms (CT-03) | (unchanged) | (unchanged) | מזל טוב {name}! / שמחים לבשר שבקשת ההצטרפות שלך למשבק אושרה. מעכשיו יש לך מקום בקהילה של אנשי ונשות מקצוע ערבים שתומכים זה בזה. / הצעדים הבאים: כניסה למשבק עם כתובת המייל הזו, השלמת הפרופיל, ואז יצירת קשר עם חברות וחברים והרשמה לאירועים. |
| templates.json | application_rejected.body | he last line (CT-03) | (unchanged) | (unchanged) | ... נשמח לבקשה חדשה ממך בעתיד. מאחלים לך הצלחה רבה בדרך המקצועית. |
| templates.json | connection_request.subject | en, he (CT-14, MSG-13) | (unchanged) طلب دردشة من {from} | Chat request from {from} | בקשת שיחה מ{from} |
| templates.json | connection_request.body | quotes « » ar/he (MSG-29); en, he chat (CT-14) | أهلًا {name}، / وصلك طلب دردشة 20 دقيقة من {from}: / «{message}» / الموافقة أو الاعتذار من صفحة «النشاط». | Hi {name}, / {from} sent you a request for a 20-minute chat: / “{message}” / You can accept or decline it from your Activity page. | שלום {name}, / התקבלה בקשה לשיחה של 20 דקות מ{from}: / «{message}» / אישור או סירוב בעמוד «פעילות». |
| templates.json | connection_request.cta.path | /app/connections to /app/activity (CON-02) | | | |
| templates.json | connection_accepted.subject | en, he (CT-14) | (unchanged) | {from} accepted your chat request | אישור מ{from} לבקשת השיחה |
| templates.json | connection_accepted.body | en, he (CT-14) | (unchanged) | Hi {name}, / Good news: {from} accepted your chat request. How to reach {from} is now on their profile; all that is left is to agree on a time. | שלום {name}, / חדשות טובות: התקבל אישור מ{from} לבקשת השיחה. דרך יצירת הקשר מופיעה עכשיו בעמוד של {from}, ונשאר לתאם מועד. |
| templates.json | request_waiting.subject | en shorter (MSG-11) | (unchanged) | {from} is waiting for your answer | (unchanged) |
| templates.json | request_no_answer.body | he gender-inclusive last sentence | (unchanged) | (unchanged) | ... אפשר לבקש שיחה מעוד חברה או חבר במשבק בכל עת. |
| templates.json | job_application.subject | under 50 (MSG-11) | طلب توصية من {from} | {from} asks for your referral | בקשת המלצה מ{from} |
| templates.json | job_application.body | ar/he quotes « »; he without slash forms (CT-03) | ... «{message}» ... (rest unchanged) | (quote unchanged) | שלום {name}, / התקבלה בקשת המלצה מ{from} למשרה {job}, כי מקום העבודה שלך הוא החברה הזו. / «{message}» / אפשר לאשר, לסרב בנימוס או לשלוח טיפ קצר. כל תשובה עוזרת. |
| templates.json | job_application.cta | en label "Review request" to "View request"; path /app/requests to /app/activity (CON-02) | | View request | |
| templates.json | job_application_update.subject | referral, under 50 (CT-15, MSG-11) | جديد في طلب التوصية | Update on your referral request | עדכון על בקשת ההמלצה |
| templates.json | ask_reply.subject | under 50 (MSG-11) | ردّ من {from} على طلب المساعدة | {from} replied to your help request | תגובה מ{from} לבקשת העזרה שלך |
| templates.json | ask_reply.body | post title moved into the body; quotes; he without slash forms | أهلًا {name}، / وصلك ردّ من {from} على طلب المساعدة «{title}»: / «{message}» / إذا كان الرد مناسبًا، يمكنك التواصل من صفحة الرد. | Hi {name}, / {from} replied to your help request “{title}”: / “{message}” / If it is a good fit, you can get in touch from the post page. | שלום {name}, / התקבלה תגובה מ{from} לבקשת העזרה שלך «{title}»: / «{message}» / אם זה מתאים, אפשר ליצור קשר מעמוד הפוסט. |
| templates.json | event_registered.body | en, he last line (MSG-13) | (unchanged) | Your ticket and entry QR code are on Mashbak. | הכרטיס וקוד הכניסה (QR) מחכים במשבק. |
| templates.json | event_waitlisted.subject | he without slash form (CT-03) | (unchanged) | (unchanged) | ברשימת ההמתנה: {event} |
| templates.json | event_survey.subject | no verb agreeing with the title (MSG-16) | رأيك في {event} | Your feedback on {event} | מה דעתך על {event}? |
| templates.json | event_cancelled (new) | subject | أُلغيت الفعالية: {event} | Event cancelled: {event} | האירוע בוטל: {event} |
| templates.json | event_cancelled (new) | body | أهلًا {name}، / نعتذر، أُلغيت فعالية {event} التي سجّلت فيها ({when}). نبلغك بالفعاليات القادمة. | Hi {name}, / Sorry, {event} on {when}, which you registered for, has been cancelled. We will let you know about the next events. | שלום {name}, / מצטערים, האירוע {event} ({when}), שנרשמת אליו, בוטל. נעדכן על האירועים הבאים. |
| templates.json | event_cancelled (new) | cta (/app/events) | الفعاليات القادمة | Upcoming events | האירועים הבאים |
| templates.json | event_changed (new) | subject | تغيّرت تفاصيل الفعالية: {event} | Event updated: {event} | עדכון באירוע: {event} |
| templates.json | event_changed (new) | body | أهلًا {name}، / تغيّرت تفاصيل {event}. / الموعد: {when} / المكان: {where} / {seat} | Hi {name}, / The details of {event} have changed. / When: {when} / Where: {where} / {seat} | שלום {name}, / יש שינוי בפרטי האירוע {event}. / מתי: {when} / איפה: {where} / {seat} |
| templates.json | event_changed (new) | cta (/app/events/{eventId}) | تفاصيل الفعالية | Event details | פרטי האירוע |
| notify-vars.json | changed.registered (new) | seat line | مقعدك ما زال محجوزًا، ويمكنك إلغاء التسجيل من صفحة الفعالية. | Your seat is still held; you can cancel from the event page. | המקום שלך עדיין שמור, ואפשר לבטל בדף האירוע. |
| notify-vars.json | changed.waitlist (new) | seat line | ما زلت في قائمة الانتظار، ويمكنك إلغاء التسجيل من صفحة الفعالية. | You are still on the waitlist; you can cancel from the event page. | עדיין יש לך מקום ברשימת ההמתנה, ואפשר לבטל בדף האירוע. |
| notify-vars.json | referral.declined | he (CT-03) | (unchanged) | (unchanged) | לא התאפשרה המלצה הפעם. אפשר לפנות לאדם אחר מהקהילה באותה חברה. |
| notify-vars.json | digest.jobs | he (CT-03) | (unchanged) | (unchanged) | משרות חדשות בחברות שבמעקב שלך: |
| notify-vars.json | digest.person | he gender-neutral | (unchanged) | (unchanged) | אדם ששווה להכיר השבוע: {p} |
| notify-vars.json | digest.asks, digest.newMembers | removed (MSG-10) | | | |
| event-wa-rules.ts | ACK_AR.forgot | WhatsApp answer (MSG-17) | شكرًا على صراحتك. نلتقي في الفعالية القادمة. | | |
| hooks.ts | referral note quote | ar/he « » (MSG-29) | «{note}» | “{note}” | «{note}» |
| hooks.ts | online place with link (reminders, changed) | MSG-24 | أونلاين، {online_url} | Online, {online_url} | אונליין, {online_url} |

## 3. Decisions log paragraph

D87 (review 16 Nov 2026, package A, messages and events): an admin who cancels an event or moves its time or place tells every member who holds or waits for a seat once, by email and in the app (`event_cancelled`, `event_changed`, category events, never capped; no WhatsApp template yet); re-registering after a cancellation starts the registration fresh (migration 0032). The weekly email keeps its own slot under the cap (the other three optional messages share two a week). After an event, the survey goes only to who came when the door checked anyone in, never twice with the WhatsApp thanks, and at 10:00 the next day; the automatic thanks and "we missed you" need 40% of seats checked in; the 2 h reminder never goes at night; an auto-flow member gets the day-before WhatsApp instead of the 24 h email. Members are greeted by their first name; in-app items carry no greeting; SMS is not a second copy of a real WhatsApp message; the weekly email drops the two count lines; every "view request" button opens Activity; English and Hebrew say chat and referral; no Hebrew slash forms in the message texts.

## 4. Needs another package

- **Package C (Admin)**: (a) `saveEvent` now imports `eventSnapshot, onEventSaved` from `@/server/notify/event-changes` and calls them around `repo.upsertEvent` (structure unchanged). (b) ADM-08 UI: a confirm dialog when status changes to cancelled («سنبلغ n من المسجّلين بالإلغاء.» / "We will tell n registered members it is cancelled." / «נודיע ל-n נרשמים על הביטול.») and, when start or place change, a checkbox «إبلاغ المسجّلين بالتغيير» / "Tell registered members about the change" / «לעדכן את הנרשמים על השינוי» that posts `notify_change=0` when unticked (the server tells by default). (c) MSG-09: show `stats.fewCheckins` on the Attendance tab ("few check-ins: the thanks and 'we missed you' were not sent automatically"). (d) The admin template list will show the two new keys; give them labels if the list has a label map.
- **Main session (`render.ts`, no owner)**: the email FOOTER he still has «את/ה» (MSG-12): suggested «ההודעה נשלחה כי יש לך קשר עם קהילת משבק. אפשר לשנות את העדפות ההתראות בהגדרות החשבון.»; MSG-22 footer for public audience; MSG-23 preheader (can reuse `inAppBody` from `index.ts`); MSG-28 color-scheme meta; MSG-21 SMS text for event reminders without the URL.
- **Main session (`outbox.ts`, `campaign.ts`, `campaign-audience.ts`, no owner in this round)**: MSG-01 (P1) is still present: `ineligible()` lets a `wa_campaign` row through only without `member_id`, so every member-audience campaign row is skipped "unknown template". MSG-07 goes with it.
- **Seed (`src/server/seed/demo.ts`)**: demo in-app notifications are rendered from `templates.json` with the greeting; harmless, but `inAppBody` could be applied there for consistency.
- **Package D**: MSG-19 (WhatsApp chip on the "weekly email and reminders" row, example card) is on the notification settings page.
- **Calendar (`calendar/google.ts`)**: MSG-18 (`sendUpdates=none` when only the description changed).

## 5. Tests

Unit (run, all pass):
- `tests/unit/notify-events-a.test.ts` (new): first name (MSG-15), in-app body without greeting (MSG-06) including `prepareNotification`, cap split (MSG-04), SMS only without real WhatsApp (MSG-21), auto-flow reminder recipient (MSG-03), night rules for the 2 h reminder and the survey (MSG-25), 40% check-ins (MSG-09), `ACK_AR.forgot` (MSG-17), online join link (MSG-24), `eventChangeKind`, `timeOrPlaceChanged`, `changeOnceKey` (BUG-05, ADM-08).
- `tests/unit/notify-wording.test.ts` (new): every subject under 50 characters with realistic values, zero Hebrew slash forms in `templates.json` and `notify-vars.json`, request buttons to Activity, chat and referral wording, UX-01 buttons, the new templates' category and vars, MSG-16, MSG-29, MSG-10 keys gone.
- Updated as stale (behaviour changed on purpose): `notify-templates.test.ts` (24 templates, `seat` sample var), `digest.test.ts` (no count lines, he without slash forms), `notify-routing.test.ts` (a real WhatsApp row now replaces the SMS copy; added the SMS-real case without WhatsApp).

Integration (written, NOT run; the main session runs them after merging and migration 0032):
- `tests/integration/review-a-messages.test.ts` (new): BUG-02 (register, decline button, register again: answer cleared, once keys gone, in the confirm audience, not counted declined), BUG-05/ADM-08 (cancel to registered and waitlisted once; time change with seat lines and join link; `tellChange: false`; description change silent; past event silent), MSG-03 (stubs WhatsApp env and allow list), MSG-04, MSG-09 (`runEventFlow` and `fewCheckins`).
- Updated as stale: `notify.test.ts` and `notify-m3.test.ts` (Activity link, chat subject, job in body), `repo-content.test.ts` (seed title "accepted your chat request"), `bulk.test.ts` (no new-members line; he jobs line; the closed-group case now gives both members a job so each gets a digest and checks the post is not named to the outsider), `closed-groups-door.test.ts` (monthly subject with first name), `reminders.test.ts` (survey block rewritten for MSG-02 and MSG-25).

Browser: emails rendered with `renderTemplate` and shot at 390 px (ar, he, en; no overflow): `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/build/A/email-*.png`. Activity (`/ar/app/activity?tab=updates`, demo member, two in-app items written and removed afterwards) at 390 and 1440: `lang=ar dir=rtl`, no horizontal overflow, the new items read without greeting. The worktree dev server needed `--webpack` (Turbopack does not follow the symlinked node_modules) and then served the app pages without their CSS, so the Activity screenshots are unstyled; the text and layout checks above were read from the DOM. Look at Activity once on the merged checkout.
