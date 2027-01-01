# Copy changes

Every UI string we add to or change in our copy of `handoff/.../03-content` (in `src/i18n/messages/`), for review by Mostafa's copy reviewers (Q5) at the M2 review. The handoff files stay untouched. Voice rules: Modern Standard Arabic, gender-inclusive Arabic and Hebrew, no long dashes, no hype words, Western digits, Hebrew name משבק.

Baseline check (M1, 2026-11-08): before these changes, `landing-page.json`, `public-site.json`, `member-area.json`, `app-shell-navigation.json` and `app-dictionary.json` matched the reference TypeScript dictionaries (`06-source-code/src/i18n`) key for key and string for string.

## M1 (Phase B1)

### `public-site.json`, `application` (Q29 b)
Optional field in application step 3. The answer options come from the `REFERRAL_SOURCE` dropdown list in the database.

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `application.heardFrom` | كيف سمعت عن مشبك؟ | How did you hear about Mashbak? | איך שמעת על משבק? | Q29 b: new optional field, label |
| `application.heardFromPh` | اختر/ي إجابة | Choose an answer | בחרו תשובה | Q29 b: empty option of the list. Arabic uses the inclusive اختر/ي; the other placeholders in this form still say اختر |

### `member-area.json`, `profile` (Q22 B, Q25 B, Q31 A)

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `profile.noSuggest` | لا تقترحني في مشبكني | Don't suggest me in Mashbakni | לא להציע אותי במשבקני | Q22 B: profile toggle, label |
| `profile.noSuggestHint` | لن يظهر اسمك في اقتراحات مشبكني. | Your name will not appear in Mashbakni's suggestions. | השם שלך לא יופיע בהצעות של משבקני. | Q22 B: toggle helper text |
| `profile.cvFile` | ملف السيرة الذاتية (PDF) | CV file (PDF) | קובץ קורות חיים (PDF) | Q25 B: PDF CV upload, label (the CV link `profile.cv` stays as the alternative) |
| `profile.cvFileHint` | ملف PDF حتى 5 ميغابايت، يظهر فقط للأعضاء الذين يصلهم طلبك ولفريق الإدارة | PDF, up to 5 MB, visible only to the members you ask and to admins | קובץ PDF עד 5 MB, גלוי רק לחברות ולחברים שמקבלים את הבקשה שלך ולצוות הניהול | Q25 B: upload helper text |
| `profile.cvReplace` | استبدال الملف | Replace file | החלפת הקובץ | Q25 B: button |
| `profile.cvRemove` | إزالة الملف | Remove file | הסרת הקובץ | Q25 B: button |
| `profile.deleteAccount` | طلب حذف الحساب | Request account deletion | בקשה למחיקת החשבון | Q31 A: account deletion request row, label |
| `profile.deleteAccountHint` | نحذف حسابك خلال 30 يومًا من طلبك، وتبقى منشوراتك دون اسمك. | We delete your account within 30 days of your request. Your posts stay, without your name. | נמחק את החשבון שלך תוך 30 יום מהבקשה. הפרסומים שלך יישארו בלי השם שלך. | Q31 A: deletion within 30 days, posts anonymised |

### `app-dictionary.json`, `login.code_email` (plan decision 11)
The sign-in code email (Supabase sent it before; there was no copy for it). `{code}` is the 6-digit code.

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `login.code_email.subject` | رمز الدخول إلى مشبك | Your Mashbak sign-in code | קוד הכניסה שלך למשבק | New email, subject line |
| `login.code_email.preheader` | الرمز صالح لمدة 10 دقائق. | The code is valid for 10 minutes. | הקוד בתוקף למשך 10 דקות. | New email, inbox preview text |
| `login.code_email.body` | رمز الدخول الخاص بك هو {code}. تنتهي صلاحيته خلال 10 دقائق. إذا لم يكن الطلب منك، يمكنك تجاهل هذه الرسالة. | Your sign-in code is {code}. It expires in 10 minutes. If you did not ask for it, ignore this email. | קוד הכניסה שלך הוא {code}. הקוד יפוג בעוד 10 דקות. אם לא ביקשת אותו, אפשר להתעלם מהמייל הזה. | New email, body |

### `app-dictionary.json`, `common.demoBanner` (M1 coordinator)
The banner shown on local and staging when demo sign-in is on. The reference text told visitors to connect Supabase, which we no longer use.

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `common.demoBanner` | موقع للمراجعة ببيانات تجريبية. التغييرات هنا لا تؤثر في الموقع الرسمي. | Review site with sample data. Changes here do not affect the live site. | אתר לבדיקה עם נתוני דוגמה. שינויים כאן לא משפיעים על האתר הפעיל. | Replaces the Supabase demo-mode text (stack change, PLAN D1, D9) |

## M1 (Phase B2): seed data in `src/server/seed/data/`
Admin-editable content: these rows are inserted once per database and then edited in the admin (M2).

### `faqs.json`, "How do I apply?" answer (id 019e2d03-2cde-7fd1-a7b8-aca56c32eb21), Q29 a
Three steps, named like the form's own steps.

| ar | en | he |
|---|---|---|
| من خلال زر «قدّم طلب انضمام». النموذج قصير ومن ثلاث مراحل: المعلومات الأساسية، ثم الخلفية المهنية، ثم تفضيلات التواصل، ويستغرق بضع دقائق. | Use the “Apply to join” button. It is a short form in three steps (basic information, your professional background, then your contact preferences) that takes a few minutes. | דרך כפתור „הגישו בקשת הצטרפות”. זה טופס קצר בשלושה שלבים: פרטים בסיסיים, רקע מקצועי ואז העדפות יצירת קשר, וזה לוקח כמה דקות. |

### `site-settings-and-about-sections.json`, Q23
- `HERO_SECTION.statsNumber`: "+450" to "+500" in ar, en, he.
- `ABOUT_PLATFORM_SECTION.description`: the number only, 450 to 500 ("أكثر من 500 مهنيًا ومهنية", "more than 500 Arab professionals", "יותר מ-500 אנשי ונשות מקצוע").
- Not copy: the hero `statsAvatars` and `floatingAvatars` pointed at photos missing from the handoff; they now use the matching testimonial photos.

### `form-dropdown-options.json`, new list `REFERRAL_SOURCE`, Q29 b

| Key | ar | en | he |
|---|---|---|---|
| `member` | عضو أو عضوة في مشبك | A Mashbak member | חבר או חברה במשבק |
| `social` | وسائل التواصل الاجتماعي | Social media | רשתות חברתיות |
| `event` | فعالية أو لقاء | An event | אירוע |
| `co_impact` | كو-إمباكت | Co-Impact | קו-אימפקט |
| `other` | غير ذلك | Other | אחר |

## M1 (Phase C)

### `public-site.json`, `login` (sign-in states, docs/specs/03-auth.md)
The reference sign-in went through Supabase and showed one generic message ("Wrong email or password.", `login.error`) for every failure except "not found" and "wrong code". Our email-code sign-in has no password and adds a suspended state (spec: "Suspended: cannot sign in, contact the team"), so each state gets its own message. Arabic and Hebrew avoid gendered imperatives (يمكنك, אפשר).

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `login.badEmail` | عنوان البريد الإلكتروني غير صحيح. | This email address is not valid. | כתובת האימייל לא תקינה. | `?error=email`: the address fails validation on the server |
| `login.rate` | محاولات كثيرة جدًا. يمكنك المحاولة مجددًا بعد بضع دقائق. | Too many attempts. You can try again in a few minutes. | יותר מדי ניסיונות. אפשר לנסות שוב בעוד כמה דקות. | `?error=rate`: more than 3 codes per email in 15 minutes or 10 per IP in an hour |
| `login.sendFailed` | تعذّر إرسال الرمز. يمكنك المحاولة مجددًا بعد بضع دقائق. | We couldn't send the code. You can try again in a few minutes. | לא הצלחנו לשלוח את הקוד. אפשר לנסות שוב בעוד כמה דקות. | `?error=send`: the code could not be created (server error) |
| `login.suspended` | هذه العضوية موقوفة. للدخول مجددًا، يمكنك التواصل مع فريق مشبك. | This membership is suspended. To log in again, contact the Mashbak team. | החברות הזו מושעית. כדי להיכנס שוב, אפשר לפנות לצוות משבק. | `?error=suspended`: new state, the gate tells suspended members apart |

### `app-dictionary.json`, `admin.groups` (admin sidebar group names)
Moved, wording unchanged: the reference admin layout (`src/app/[locale]/admin/layout.tsx`) had these inline in TypeScript.

| Key | ar | en | he |
|---|---|---|---|
| `admin.groups.people` | الأعضاء | People | חברים |
| `admin.groups.content` | المحتوى | Content | תוכן |
| `admin.groups.communication` | التواصل | Communication | תקשורת |
| `admin.groups.system` | النظام | System | מערכת |

## M2 (public site, joining, admin core), 8 Nov 2026

Exact values live in the message files named in each table. "Moved" means taken word for word from the reference source into a message file.

### Public site (`src/i18n/messages/site-pages.json`)
| key | change | reason |
|---|---|---|
| `seo.{home,about,programs,events,faq,contact,policy,accessibility,application,login}.{title,description}` | new, 10 pairs per locale; home reuses the hero title and subtitle | search results and link previews |
| `footer.accessibility` | new: بيان إمكانية الوصول / Accessibility statement / הצהרת נגישות | footer link to the accessibility statement |
| `a11y.skip` | new: انتقل إلى المحتوى الرئيسي / Skip to main content / דילוג לתוכן הראשי | keyboard skip link |
| `contact.rateLimited` | new: too many messages, try again in an hour | contact form limit |
| `policy.*` | moved from the reference policy page, then updated: sharing (phone to accepted connections, CV and photo only to the insiders asked and admins), retention (12 months, 30 days, delivery logs 12 months), cookies (essential only, cookieless analytics), your rights (info@mashbak.org); new sections "Service providers" and "Mashbakni" | Q22, Q25, Q26, Q30, Q31, D13, D17. **Needs Mostafa's approval** |
| `accessibility.*` | new statement: IS 5568 (WCAG 2.1 AA), known limitations, coordinator Mustafa Bakri (m.bakri@co-impact.org.il), general contact | Q30. **Needs Mostafa's approval**, including the name spelling in Hebrew (מוסטפא בכרי) and the reply promise |

### Application and sign-in (`public-site.json`, `app-dictionary.json`)
| key | change | reason |
|---|---|---|
| `application.channels.*` | moved from `ApplicationForm.tsx` | inline copy to messages |
| `application.confirmation.*` | moved from `application/page.tsx` | inline copy to messages |
| `application.errors.{invalid,age,dup}` | copies of existing strings | grouped error keys |
| `application.errors.rate` | new: محاولات كثيرة جدًا. يمكنك المحاولة مجددًا لاحقًا. / Too many attempts. You can try again later. / יותר מדי ניסיונות. אפשר לנסות שוב מאוחר יותר. | application limit |
| `application.countryCode` | new: رمز الدولة / Country code / קידומת מדינה | accessible name of the country code list |
| `login.oauthFailed` | new: could not sign you in with this account; try again or use an email code | Google and LinkedIn failure |
| `admin.applications.*` | moved from `admin/applications/page.tsx` | inline copy to messages |

Open copy questions: the duplicate message (`?error=dup`) also appears when the email already belongs to a member but only mentions an application under review; a Google or LinkedIn email that differs from the member's email shows the general "not found" text (spec 03 suggests a hint to use the email code).

### Admin (`src/i18n/messages/admin.json`)
| key | change | reason |
|---|---|---|
| `dropdowns.types.*`, `dropdowns.{pending,pendingHint,add,addHint,value,order,active,save,inactive}` | moved from `admin/dropdowns/page.tsx` | inline copy to messages |
| `settings.{save,reset,saved,bad,custom}`, `messages.send`, `messages.ph` (en, he), `notifications.*` (overview, templates, log labels) | moved from the reference admin pages | inline copy to messages |
| `settings.intro`, `messages.ph`, `notifications.overrideHint` (ar) | gender-inclusive Arabic (عدّل/ي، اكتب/ي، اترك/ي) | CL-16 |
| `notifications.tested` | "Test sent. Check the delivery log." | the log is a separate tab |
| `notifications.{emailHint,waHint,smsHint,verifyHint,aiHint}` | new hints: email from info@mashbak.org through Microsoft 365 (simulated until the app registration); WhatsApp, SMS, phone verification and Mashbakni available in a later milestone | D17, M5 |
| `nav.audit`, `audit.*` (19 action labels) | new: سجل الإجراءات / Audit log / יומן פעולות | audit log page |
| `ui.{saved,deleted,error,deleteTitle,deleteBody,older,newest,filter,all,preview,system}` | new action messages, confirmation dialog, paging | admin actions |
| `overview.*` (14 keys) | new analytics card: visits in the last 30 days, devices, top pages, referrers, application funnel | cookieless analytics (D13) |
| `members.{searchPh,anyStatus,anyRole,member,admin,self,updated,empty}` | new filters and "You cannot change your own role or status." | admin safety |
| `content.{icon,imageUrl,iconUrl,months,urlHint,newProgram,newFaq,newReview}` | new labels (were inline English in the reference) | translation |
| `dropdowns.types.REFERRAL_SOURCE`, `dropdowns.{approve,reject,empty}` | new: "How did you hear about Mashbak?" and text button labels | Q29 |
| `settings.{invalid,heroFacts,heroFactsHint,factMembers,factCompanies,factSince}` | new hero numbers editor and validation message | Q23 |
| `messages.{lang,sentNotice,markedNotice}`, `notifications.{allowlist,allowlistHint,reset,resetDone,default,error}`, `statuses.*`, `channels.*` | new reply language, allow-list state, reset, log columns | admin flows |

### Email (`src/server/notify/render.ts`)
| key | change | reason |
|---|---|---|
| email footer | moved from the reference `lib/notify/render.ts` | unchanged |

## M3 (member area, events, admin events, jobs and companies), 8 Nov 2026

Generated from the message files: every key that is new or changed against M2. Notes for the reviewers:
- Moved verbatim from the reference (the strings were inline in its code): fit reasons `fit.*`, profile section titles `profile.basics` to `profile.save`, notification settings `prefs.*`, `activity.markAllRead`, `mashbakni.title` and `mashbakni.sub`, admin `companies.*`, and `notify-vars.json` (referral status sentences, reminder words).
- Changed for gender-inclusive copy: `member-community` `prefs.sub` (ar اختر becomes اختر/ي); `admin` `he.companies.members` (חברות וחברים) and `companies.introManual` (he).
- To confirm: `notify-vars` `referral.accepted` starts with "Great news!" (kept verbatim; may read as hype), and the Arabic referral sentences use masculine verbs (وافق, لم يتمكن), kept verbatim from the reference.
- `mashbakni.off` is the first sentence of the reference's "no key" reply; the sentence about an API key was dropped (we use Vertex AI).
- Hidden until later, so their existing strings are unused for now: `companies.addSub` and the careers field (M4 careers import), `share.sub` (M4 share from a link; the share page uses `jobs.newSub`), the Mashbakni draft button and profile writer (M5).

### member-opportunities.json (39 new or changed)

| key | ar | en | he |
|---|---|---|---|
| fit.follow | في شركة تتابعها | At a company you follow | בחברה שאתם עוקבים אחריה |
| fit.mgmt | دور إداري يلائم هدفك | A management role that matches your goal | תפקיד ניהולי שמתאים למטרה שלכם |
| fit.sector | في مجالك | In your field | בתחום שלכם |
| fit.insiders | زملاء من مشبك يعملون هناك | Mashbak colleagues work there | עמיתים ממשבק עובדים שם |
| profile.basics | الأساسيات | Basics | פרטים בסיסיים |
| profile.work | العمل | Work | עבודה |
| profile.help | كيف تساعد الآخرين | How you help others | איך את/ה עוזר/ת לאחרים |
| profile.about | عنك | About you | עליך |
| profile.contact | التواصل | Contact | יצירת קשר |
| profile.notify | الإشعارات | Notifications | התראות |
| profile.save | حفظ التغييرات | Save changes | שמירת שינויים |
| profile.showPhoneHint | مفعّل تلقائيًا. لا يرى رقمك إلا الأعضاء المتصلون بك. | On by default. Only your connections see your number. | מופעל כברירת מחדל. רק אנשי הקשר שלך רואים את המספר. |
| profile.photoChange | تغيير الصورة | Change photo | החלפת תמונה |
| profile.uploading | جارٍ الرفع… | Uploading… | מעלים… |
| profile.photoError | لم نتمكن من رفع الصورة. جرّب/ي صورة JPEG أو PNG حتى 8 ميغابايت. | We couldn't upload this photo. Try a JPEG or PNG up to 8 MB. | לא הצלחנו להעלות את התמונה. נסו JPEG או PNG עד 8 MB. |
| profile.cvUpload | رفع ملف PDF | Upload a PDF | העלאת קובץ PDF |
| profile.cvView | عرض الملف | View file | צפייה בקובץ |
| profile.cvError | لم نتمكن من رفع الملف. استخدم/ي ملف PDF حتى 5 ميغابايت. | We couldn't upload this file. Use a PDF up to 5 MB. | לא הצלחנו להעלות את הקובץ. השתמשו בקובץ PDF עד 5 MB. |
| profile.error | راجع/ي هذا الحقل: {field} | Check this field: {field} | כדאי לבדוק את השדה: {field} |
| jobs.withInsiders | أعضاء يمكنهم المساعدة | A member can help | חברות וחברים יכולים לעזור |
| jobs.shareError | راجع/ي المسمى الوظيفي (حرفان على الأقل) والوصف (10 أحرف على الأقل). | Check the job title (at least 2 characters) and the description (at least 10). | כדאי לבדוק את שם התפקיד (2 תווים לפחות) ואת התיאור (10 תווים לפחות). |
| companies.addError | اكتب/ي اسم شركة من حرفين على الأقل. | Enter a company name of at least 2 characters. | יש להזין שם חברה באורך 2 תווים לפחות. |
| referral.cvTitle | أي سيرة ذاتية ترسل مع الطلب؟ | Which CV goes with your request? | אילו קורות חיים לצרף לבקשה? |
| referral.cvFile | ملف PDF الذي رفعته | My uploaded PDF | קובץ PDF שהעליתי |
| referral.cvLink | رابط | A link | קישור |
| referral.cvNone | بدون سيرة ذاتية | No CV | בלי קורות חיים |
| referral.withdrawn | سحبت هذا الطلب. | You withdrew this request. | משכת את הבקשה. |
| referral.sentOn | أُرسل في {date} | Sent on {date} | נשלחה ב-{date} |
| referral.errDuplicate | لديك طلب مفتوح لهذه الوظيفة. | You already have an open request for this job. | כבר יש לך בקשה פתוחה למשרה הזו. |
| referral.errClosed | هذه الوظيفة لا تستقبل طلبات جديدة. | This job no longer takes new requests. | המשרה הזו כבר לא מקבלת בקשות חדשות. |
| referral.errInvalid | لم نتمكن من إرسال الطلب. تحقق/ي من رابط السيرة الذاتية ومن العضو الذي اخترته. | We couldn't send the request. Check the CV link and the member you chose. | לא הצלחנו לשלוח את הבקשה. כדאי לבדוק את הקישור לקורות החיים ואת מי שבחרת. |
| referral.errMsg | اكتب/ي رسالة من 5 أحرف على الأقل. | Write a message of at least 5 characters. | יש לכתוב הודעה של 5 תווים לפחות. |
| chat.pendingOn | أرسلت الطلب في {date}. بانتظار الرد. | Request sent on {date}. Waiting for a reply. | הבקשה נשלחה ב-{date}. ממתינים לתשובה. |
| chat.declined | {name} اعتذر/ت هذه المرة. يمكنك الطلب مجددًا في {date}. | {name} couldn't this time. You can ask again on {date}. | {name} לא יכול/ה הפעם. אפשר לבקש שוב ב-{date}. |
| chat.notOpen | {name} غير متاح/ة لدردشات حاليًا. | {name} isn't open to chats right now. | {name} לא פנוי/ה לשיחות כרגע. |
| chat.errCooldown | يمكنك الطلب مجددًا بعد 7 أيام من الاعتذار. | You can ask again 7 days after a declined request. | אפשר לבקש שוב 7 ימים אחרי שבקשה נדחתה. |
| chat.errRate | أرسلت طلبات كثيرة اليوم. حاول/ي غدًا. | You sent many requests today. Try again tomorrow. | שלחת הרבה בקשות היום. נסו שוב מחר. |
| chat.errExists | لديكما طلب مفتوح بالفعل. | You already have an open request with this member. | כבר יש ביניכם בקשה פתוחה. |
| chat.errInvalid | اكتب/ي رسالة من 5 إلى 600 حرف. | Write a message of 5 to 600 characters. | יש לכתוב הודעה של 5 עד 600 תווים. |

### member-community.json (53 new or changed)

| key | ar | en | he |
|---|---|---|---|
| events.notice.registered | تم تسجيلك. تذكرتك أدناه. | You're registered. Your ticket is below. | נרשמת. הכרטיס שלך מופיע למטה. |
| events.notice.waitlist | انضممت إلى قائمة الانتظار. سنبلغك فور توفر مقعد. | You're on the waitlist. We'll let you know as soon as a seat opens. | את/ה ברשימת ההמתנה. נעדכן אותך ברגע שיתפנה מקום. |
| events.notice.full | الفعالية مكتملة ولا توجد قائمة انتظار. | This event is full and has no waitlist. | האירוע מלא ואין רשימת המתנה. |
| events.notice.closed | التسجيل لهذه الفعالية مغلق. | Registration for this event is closed. | ההרשמה לאירוע הזה סגורה. |
| events.notice.cancelled | تم إلغاء تسجيلك. | Your registration was cancelled. | ההרשמה שלך בוטלה. |
| events.notice.deadline | انتهت مهلة إلغاء التسجيل. يمكن الإلغاء حتى {hours} ساعة قبل بدء الفعالية. | The cancellation deadline has passed. You can cancel up to {hours} hours before the event starts. | המועד לביטול ההרשמה עבר. אפשר לבטל עד {hours} שעות לפני תחילת האירוע. |
| events.deadlineHint | يمكن إلغاء التسجيل حتى {hours} ساعة قبل بدء الفعالية. | You can cancel up to {hours} hours before the event starts. | אפשר לבטל עד {hours} שעות לפני תחילת האירוע. |
| events.waitlistHint | سنبلغك فور توفر مقعد، وننقلك إلى قائمة المسجلين تلقائيًا. | We'll let you know as soon as a seat opens and register you automatically. | נעדכן אותך ברגע שיתפנה מקום ונרשום אותך אוטומטית. |
| events.code | رمز الدخول | Check-in code | קוד כניסה |
| events.qrAlt | رمز QR لتذكرة الدخول | Ticket QR code | קוד QR של הכרטיס |
| activity.markAllRead | تعليم الكل كمقروء | Mark all as read | סימון הכל כנקרא |
| activity.cooldown | يمكنك طلب دردشة جديدة ابتداءً من {date}. | You can send a new chat request from {date}. | אפשר לשלוח בקשת שיחה חדשה החל מ-{date}. |
| account.deletion.title | حذف الحساب | Delete account | מחיקת החשבון |
| account.deletion.body | نحذف حسابك وبياناتك خلال 30 يومًا من الطلب. تبقى منشوراتك دون اسمك. | We delete your account and data within 30 days of your request. Your posts stay without your name. | נמחק את החשבון והנתונים שלך תוך 30 יום מהבקשה. הפרסומים שלך יישארו ללא שמך. |
| account.deletion.request | طلب حذف الحساب | Request account deletion | בקשה למחיקת החשבון |
| account.deletion.confirmTitle | هل تريد طلب حذف حسابك؟ | Request deletion of your account? | לבקש את מחיקת החשבון? |
| account.deletion.confirmBody | سيحذف فريق مشبك حسابك خلال 30 يومًا. يمكنك إلغاء الطلب قبل ذلك من هذه الصفحة. | The Mashbak team will delete your account within 30 days. You can cancel the request from this page until then. | צוות משבק ימחק את החשבון תוך 30 יום. עד אז אפשר לבטל את הבקשה מהעמוד הזה. |
| account.deletion.keep | تراجع | Keep my account | השארת החשבון |
| account.deletion.requested | طلبت حذف حسابك في {date}. سيُحذف الحساب حتى {until}. | You asked to delete your account on {date}. It will be deleted by {until}. | ביקשת למחוק את החשבון ב-{date}. החשבון יימחק עד {until}. |
| account.deletion.cancel | إلغاء الطلب | Cancel the request | ביטול הבקשה |
| account.notices.requested | استلمنا طلب حذف حسابك. | We received your request to delete your account. | קיבלנו את הבקשה למחיקת החשבון. |
| account.notices.cancelled | ألغينا طلب حذف حسابك. | Your deletion request was cancelled. | בקשת המחיקה בוטלה. |
| prefs.title | الإشعارات | Notifications | התראות |
| prefs.sub | اختر/ي ما يصلك، وعبر أي قناة. | Choose what reaches you, and on which channel. | בחרו מה מגיע אליכם ובאיזה ערוץ. |
| prefs.phone | رقم الهاتف | Phone number | מספר טלפון |
| prefs.phoneSub | نستخدمه لرسائل واتساب والرسائل النصية فقط، ولا يظهر للأعضاء إلا بموافقتك. | Used only for WhatsApp and text messages. Members see it only if you allow it. | משמש רק להודעות וואטסאפ ומסרונים. חברים יראו אותו רק באישורכם. |
| prefs.verified | موثّق | Verified | מאומת |
| prefs.notVerified | غير موثّق | Not verified | לא מאומת |
| prefs.channels | القنوات | Channels | ערוצים |
| prefs.email | البريد الإلكتروني | Email | מייל |
| prefs.wa | واتساب | WhatsApp | וואטסאפ |
| prefs.sms | رسالة نصية | Text message | מסרון |
| prefs.waSub | طلبات التوصية والردود والتذكيرات | Referral requests, replies and reminders | בקשות המלצה, תגובות ותזכורות |
| prefs.waNeeds | أضف رقم هاتف في ملفك لتفعيل واتساب | Add a phone number to your profile to turn on WhatsApp | הוסיפו מספר טלפון בפרופיל כדי להפעיל וואטסאפ |
| prefs.smsSub | تذكيرات قصيرة لمن لا يستخدم واتساب | Short reminders if you don't use WhatsApp | תזכורות קצרות למי שלא משתמש בוואטסאפ |
| prefs.smsNeeds | وثّق رقم هاتفك لتفعيل الرسائل النصية | Verify your phone number to turn on text messages | אמתו את מספר הטלפון כדי להפעיל מסרונים |
| prefs.what | ماذا يصلك | What reaches you | מה מגיע אליכם |
| prefs.inapp | كل الإشعارات تظهر دائمًا داخل التطبيق أيضًا. | Every notification also appears in the app. | כל ההתראות מופיעות תמיד גם באפליקציה. |
| prefs.save | حفظ التفضيلات | Save preferences | שמירת העדפות |
| prefs.saved | تم حفظ تفضيلاتك. | Your preferences were saved. | ההעדפות נשמרו. |
| prefs.cats.requests | طلبات موجّهة إليك / طلب توصية أو محادثة من عضو آخر | Requests for you / A referral or chat request from another member | בקשות אליכם / בקשת המלצה או שיחה מחבר/ה אחר/ת |
| prefs.cats.updates | تحديثات طلباتك / قبول طلبك أو رفضه، ردود على ما نشرته | Updates on your requests / Accepted or declined requests, replies to your posts | עדכונים על הבקשות שלכם / אישור או דחייה, תגובות למה שפרסמתם |
| prefs.cats.events | الفعاليات / تأكيد التسجيل، قائمة الانتظار وتذكير قبل الموعد | Events / Registration confirmations, waitlist and reminders | אירועים / אישור הרשמה, רשימת המתנה ותזכורת לפני המועד |
| prefs.cats.digest | الملخص الأسبوعي / وظائف جديدة في شركات تتابعها وأعضاء جدد | Weekly digest / New roles at companies you follow, and new members | סיכום שבועי / משרות חדשות בחברות שאתם עוקבים אחריהן וחברים חדשים |
| prefs.cats.news | أخبار المجتمع / إعلانات من فريق مشبك | Community news / Announcements from the Mashbak team | חדשות הקהילה / הודעות מצוות משבק |
| prefs.ch.email | البريد | Email | מייל |
| prefs.ch.whatsapp | واتساب | WhatsApp | וואטסאפ |
| prefs.ch.sms | SMS | SMS | SMS |
| prefs.preview | مثال على رسالة واتساب | Example WhatsApp message | דוגמה להודעת וואטסאפ |
| prefs.previewMsg | مشبك: مجد وافق على طلب التوصية لوظيفة مديرة منتج. تابع الطلب من هنا: | Mashbak: Majd accepted your referral request for the Product Manager role. Follow it here: | משבק: מג'ד אישר את בקשת ההמלצה לתפקיד מנהלת מוצר. אפשר לעקוב כאן: |
| mashbakni.title | مشبكني | Mashbakni | משבקני |
| mashbakni.sub | مساعدك الذكي في مشبك: أشخاص، فعاليات، وظائف ونصائح مهنية | Your Mashbak assistant: people, events, jobs and career advice | העוזר החכם שלך במשבק: אנשים, אירועים, משרות וייעוץ קריירה |
| mashbakni.off | مشبكني غير مفعّل بعد. | Mashbakni isn't switched on yet. | משבקני עדיין לא מופעל. |

### notify-vars.json (5 new or changed)

| key | ar | en | he |
|---|---|---|---|
| referral.accepted | خبر رائع! وافق على تقديم توصية لك وسيتواصل معك قريبًا. | Great news! They agreed to refer you and will be in touch soon. | חדשות מעולות! הסכימו להמליץ עליך ויצרו קשר בקרוב. |
| referral.declined | لم يتمكن من تقديم توصية هذه المرة. يمكنك طلبها من عضو آخر في نفس الشركة. | They couldn't refer you this time. You can ask another member at the same company. | לא יכלו להמליץ הפעם. אפשר לבקש מחבר/ה אחר/ת באותה חברה. |
| soon.h24 | غدًا | tomorrow | מחר |
| soon.h2 | بعد ساعتين | in 2 hours | בעוד שעתיים |
| online | أونلاين | Online | אונליין |

### admin.json (79 new or changed)

| key | ar | en | he |
|---|---|---|---|
| uploads.uploading | جارٍ الرفع | Uploading | בהעלאה |
| uploads.cover | صورة الغلاف | Cover image | תמונת שער |
| uploads.coverUpload | رفع صورة غلاف | Upload a cover image | העלאת תמונת שער |
| uploads.coverHint | تُقصّ الصورة تلقائيًا إلى 1600 x 900. | Cropped automatically to 1600 x 900. | התמונה נחתכת אוטומטית לגודל 1600 x 900. |
| uploads.coverError | تعذّر رفع الصورة. اختر/ي صورة بحجم 8 ميغابايت على الأكثر. | We couldn't upload the image. Choose an image up to 8 MB. | לא הצלחנו להעלות את התמונה. יש לבחור תמונה עד 8 MB. |
| uploads.coverAfterSave | يمكن رفع صورة الغلاف بعد حفظ الفعالية. | You can upload a cover image after saving the event. | אפשר להעלות תמונת שער אחרי שמירת האירוע. |
| events.details | التفاصيل | Details | פרטים |
| events.registrations | التسجيلات | Registrations | הרשמות |
| events.regEnds | آخر موعد للتسجيل | Registration closes | סגירת ההרשמה |
| events.regEndsHint | اتركه فارغًا لإبقاء التسجيل مفتوحًا حتى بداية الفعالية. | Leave empty to keep registration open until the event starts. | אפשר להשאיר ריק כדי שההרשמה תישאר פתוחה עד תחילת האירוע. |
| events.deadline | مهلة الإلغاء (ساعات قبل البداية) | Cancellation deadline (hours before the start) | מועד אחרון לביטול (שעות לפני ההתחלה) |
| events.waitlist | قائمة انتظار عند اكتمال المقاعد | Waitlist when seats run out | רשימת המתנה כשהמקומות נגמרים |
| events.remind24 | تذكير قبل 24 ساعة | Reminder 24 hours before | תזכורת 24 שעות לפני |
| events.remind2 | تذكير قبل ساعتين | Reminder 2 hours before | תזכורת שעתיים לפני |
| events.program | البرنامج | Program | תוכנית |
| events.noProgram | بدون برنامج | No program | ללא תוכנית |
| events.taken | المقاعد المحجوزة: {n} | Seats taken: {n} | מקומות תפוסים: {n} |
| events.waiting | في قائمة الانتظار: {n} | On the waitlist: {n} | ברשימת ההמתנה: {n} |
| events.promote | ترقية من قائمة الانتظار | Promote from the waitlist | קידום מרשימת ההמתנה |
| events.promoteHint | بعد رفع السعة يحصل أول المنتظرين على المقاعد الشاغرة ويصلهم إشعار. | After you raise the capacity, the first people on the waitlist get the free seats and a notification. | אחרי הגדלת הקיבולת, הראשונים ברשימת ההמתנה מקבלים את המקומות הפנויים והודעה. |
| events.promoted | عدد من انتقلوا من قائمة الانتظار: {n} | Promoted from the waitlist: {n} | קודמו מרשימת ההמתנה: {n} |
| events.csv | تنزيل CSV | Download CSV | הורדת CSV |
| events.noRegistrations | لا توجد تسجيلات بعد. | No registrations yet. | אין עדיין הרשמות. |
| events.checkedInAt | وقت الحضور | Checked in at | שעת ההגעה |
| events.confirmCheckin | تأكيد الحضور | Confirm check-in | אישור הגעה |
| events.scanHint | امسح/ي رمز QR في التذكرة بكاميرا الهاتف، فتفتح هذه الصفحة والرمز معبّأ. | Scan the ticket's QR code with the phone camera: this page opens with the code filled in. | יש לסרוק את קוד QR שבכרטיס במצלמת הטלפון, והדף ייפתח עם הקוד. |
| events.manual | إدخال الرمز يدويًا | Enter the code by hand | הזנת הקוד ידנית |
| events.deleteTitle | حذف الفعالية | Delete event | מחיקת האירוע |
| events.deleteBody | ستُحذف الفعالية وكل التسجيلات فيها. لا يمكن التراجع عن ذلك. | This deletes the event and all its registrations. This cannot be undone. | האירוע וכל ההרשמות אליו יימחקו. אי אפשר לבטל את הפעולה. |
| events.errBeforeStart | وقت الانتهاء قبل وقت البداية. | The end time is before the start time. | שעת הסיום מוקדמת משעת ההתחלה. |
| events.errAfterStart | آخر موعد للتسجيل بعد بداية الفعالية. | Registration closes after the event starts. | סגירת ההרשמה מאוחרת מתחילת האירוע. |
| events.errOnline | الفعالية أونلاين وتحتاج رابطًا يبدأ بـ https:// | An online event needs a link that starts with https:// | אירוע מקוון צריך קישור שמתחיל ב-https:// |
| events.drafts | المسودات تظهر هنا فقط ولا يراها الأعضاء. | Drafts show only here; members don't see them. | טיוטות מופיעות רק כאן, וחברות וחברים לא רואים אותן. |
| jobs.source | المصدر | Source | מקור |
| jobs.anySource | كل المصادر | All sources | כל המקורות |
| jobs.sources.member | من الأعضاء | Shared by members | שיתוף של חברי הקהילה |
| jobs.sources.link | من رابط | From a link | מקישור |
| jobs.sources.careers | من صفحة الوظائف | Careers page | מעמוד המשרות |
| jobs.anyState | كل الحالات | Any state | כל המצבים |
| jobs.open | مفتوحة | Open | פתוחה |
| jobs.noPoster | بدون اسم | No name | ללא שם |
| jobs.deleteTitle | حذف الوظيفة | Delete role | מחיקת המשרה |
| jobs.deleteBody | ستُحذف الوظيفة وطلبات التوصية المرتبطة بها. لا يمكن التراجع عن ذلك. | This deletes the role and its referral requests. This cannot be undone. | המשרה ובקשות ההמלצה שלה יימחקו. אי אפשר לבטל את הפעולה. |
| jobs.empty | لا توجد وظائف بهذه الفلاتر. | No roles match these filters. | אין משרות שמתאימות לסינון. |
| companies.intro | الشركات تربط الأعضاء العاملين فيها بالوظائف المفتوحة. أضف رابط صفحة الوظائف (Workday, Greenhouse, Lever, SmartRecruiters, Ashby, Comeet أو أي صفحة تنشر بيانات الوظائف) واضغط «مزامنة الآن». المزامنة التلقائية تعمل يوميًا. | Companies connect the members who work there with open jobs. Add the careers page link (Workday, Greenhouse, Lever, SmartRecruiters, Ashby, Comeet or any page that publishes job data) and press Sync now. Automatic sync runs daily. | החברות מחברות בין החברים שעובדים בהן לבין משרות פתוחות. הוסיפו קישור לעמוד המשרות (Workday, Greenhouse, Lever, SmartRecruiters, Ashby, Comeet או כל עמוד שמפרסם נתוני משרות) ולחצו "סנכרון עכשיו". סנכרון אוטומטי רץ פעם ביום. |
| companies.introManual | الشركات تربط الأعضاء العاملين فيها بالوظائف المفتوحة. | Companies connect the members who work there with open jobs. | החברות מחברות בין חברות וחברי הקהילה שעובדים בהן לבין משרות פתוחות. |
| companies.name | الاسم | Name | שם |
| companies.nameAr | الاسم بالعربية | Arabic name | שם בערבית |
| companies.nameHe | الاسم بالعبرية | Hebrew name | שם בעברית |
| companies.aliases | أسماء أخرى (مفصولة بفواصل) | Other spellings (comma separated) | איותים נוספים (מופרדים בפסיקים) |
| companies.website | الموقع | Website | אתר |
| companies.careers | رابط صفحة الوظائف | Careers page link | קישור לעמוד המשרות |
| companies.logo | رابط الشعار (اختياري) | Logo URL (optional) | קישור ללוגו (אופציונלי) |
| companies.sector | القطاع | Sector | תחום |
| companies.filter | الوظائف المستوردة | Imported jobs | משרות מיובאות |
| companies.israel | في إسرائيل فقط | Israel only | בישראל בלבד |
| companies.all | كل المواقع | All locations | כל המיקומים |
| companies.sync | مزامنة تلقائية | Automatic sync | סנכרון אוטומטי |
| companies.syncNow | مزامنة الآن | Sync now | סנכרון עכשיו |
| companies.save | حفظ | Save | שמירה |
| companies.add | إضافة شركة | Add company | הוספת חברה |
| companies.members | أعضاء | members | חברות וחברים |
| companies.jobs | وظائف | jobs | משרות |
| companies.never | لم تتم مزامنة بعد | Not synced yet | טרם סונכרן |
| companies.synced | تمت مزامنة {c}: {n} وظيفة ({new} جديدة). | Synced {c}: {n} jobs ({new} new). | סונכרן {c}: {n} משרות ({new} חדשות). |
| companies.failed | فشلت المزامنة: {e} | Sync failed: {e} | הסנכרון נכשל: {e} |
| companies.saved | تم الحفظ. | Saved. | נשמר. |
| companies.slugHint | يُنشأ من الاسم إذا تُرك فارغًا. | Made from the name when left empty. | נוצר מהשם אם נשאר ריק. |
| companies.deleteTitle | حذف الشركة | Delete company | מחיקת החברה |
| companies.deleteBody | ستُحذف الشركة. لا يمكن التراجع عن ذلك. | This deletes the company. This cannot be undone. | החברה תימחק. אי אפשר לבטל את הפעולה. |
| companies.deleteJobs | ستُحذف معها الوظائف المرتبطة بها: {n}. | Its roles are deleted with it: {n}. | גם המשרות שלה יימחקו: {n}. |
| companies.empty | لا توجد شركات بعد. | No companies yet. | אין עדיין חברות. |
| deletion.filter | طلبات حذف الحساب | Deletion requested | בקשות למחיקת חשבון |
| deletion.daysLeft | طلب حذف، الأيام المتبقية: {n} | Deletion requested, days left: {n} | בקשת מחיקה, ימים שנותרו: {n} |
| deletion.overdue | مرّ على طلب الحذف أكثر من 30 يومًا | Deletion request is over 30 days old | עברו יותר מ-30 ימים מבקשת המחיקה |
| deletion.delete | حذف الحساب | Delete account | מחיקת החשבון |
| deletion.title | حذف حساب: {name} | Delete account: {name} | מחיקת החשבון: {name} |
| deletion.body | سيُحذف الحساب والملف الشخصي والصور والسير الذاتية والطلبات والتسجيلات. تبقى الوظائف والمنشورات بدون اسم. لا يمكن التراجع عن ذلك. | This deletes the account, profile, photos, CVs, requests and registrations. Roles and posts stay, without the name. This cannot be undone. | החשבון, הפרופיל, התמונות, קובצי קורות החיים, הבקשות וההרשמות יימחקו. משרות ופרסומים יישארו ללא שם. אי אפשר לבטל את הפעולה. |
| deletion.deleted | تم حذف الحساب. | The account was deleted. | החשבון נמחק. |

## M3 review fixes, 9 Nov 2026

| key | ar | en | he | reason |
|---|---|---|---|---|
| member-community `prefs.notSaved` | لم يتم الحفظ. حاول/ي مرة أخرى. | Nothing was saved. Try again. | לא נשמר. נסו שוב. | Notification settings refused an invalid submit |
| member-community `events.eventCancelled` | أُلغيت هذه الفعالية، ولم تعد تذكرتك صالحة. | This event was cancelled, so your ticket is no longer valid. | האירוע הזה בוטל, ולכן הכרטיס כבר לא בתוקף. | Registered members now see a cancelled event instead of a missing page |
| member-opportunities `jobs.closedByAdmin` | أغلق فريق مشبك هذه الوظيفة، لذا لا يمكن إعادة فتحها من هنا. تواصل/ي معنا لإعادة فتحها. | The Mashbak team closed this job, so it can't be reopened here. Contact us to reopen it. | צוות משבק סגר את המשרה הזו, ולכן אי אפשר לפתוח אותה מחדש מכאן. לפתיחה מחדש אפשר לפנות אלינו. | A poster can no longer reopen a job an admin closed |
| admin `ui.errDupPending` | لم يتم الحفظ: لدى الشخص نفسه طلب آخر بانتظار المراجعة. | Not saved: the same person already has another application waiting for review. | לא נשמר: לאותו אדם כבר יש בקשה אחרת שממתינה לבדיקה. | Moving an old application back to pending |
| admin `events.checkinWaitlist` | في قائمة الانتظار، لم يُسجَّل الحضور | On the waitlist, not checked in | ברשימת ההמתנה, הכניסה לא נרשמה | Check-in refuses waitlisted tickets |

## M4 (asks and offers, careers import, share from a link, digest, broadcast), 9 Nov 2026

Generated from the message files: every key new or changed against `main` after M3. Notes for the reviewers:
- `member-area` `asks.sub`: the second sentence ("For the things that get lost in the WhatsApp group.", in all three languages) was removed because it compares Mashbak to WhatsApp groups. The Hebrew first sentence still uses the masculine plural (שאתם יכולים); to confirm.
- Moved verbatim from the reference: the broadcast form labels in `admin.json` (`notifications.broadcast`, `bTitle`, `bMsg`, `bLink`, `audience`, `inapp`, `alsoEmail`, `alsoWa`, `sendB`), the digest lines in `notify-vars.json` (`digest.waiting`, `jobs`, `asks`, `event`), `asks.tagsPh`.
- Changed for gender-inclusive copy: `admin` `notifications.sent` (ar عضو/ة, he חברות וחברים), he `notifications.all` and `notifications.mentors`. The Arabic `all` and `mentors` stay verbatim (masculine plural); to confirm.
- New and to confirm: `digest.newMembers` (spec 7.12 new members line), the unsubscribe page texts (`unsubscribe.*`), and the careers sync and share-from-a-link messages (`careers.json`).

### member-engagement.json (12 new or changed)

| key | ar | en | he |
|---|---|---|---|
| asks.noName | بدون اسم | No name | ללא שם |
| asks.posted | نُشر منشورك. | Your post is published. | הפוסט שלך פורסם. |
| asks.tagsHint | حتى 6 وسوم. | Up to 6 tags. | עד 6 תגיות. |
| asks.tagsPh | Product, Finance, CV | Product, Finance, CV | Product, Finance, CV |
| asks.error.title | اكتب/ي عنوانًا من 5 إلى 140 حرفًا. | Write a title of 5 to 140 characters. | יש לכתוב כותרת של 5 עד 140 תווים. |
| asks.error.rate | نشرت منشورات كثيرة اليوم. حاول/ي غدًا. | You published many posts today. Try again tomorrow. | פרסמת הרבה פוסטים היום. נסו שוב מחר. |
| asks.error.invalid | لم نتمكن من نشر المنشور. تحقق/ي من العنوان والتفاصيل والوسوم (حتى 6 وسوم، كل منها حتى 40 حرفًا). | We couldn't publish the post. Check the title, the details and the tags (up to 6, each up to 40 characters). | לא הצלחנו לפרסם את הפוסט. כדאי לבדוק את הכותרת, הפרטים והתגיות (עד 6, כל אחת עד 40 תווים). |
| asks.error.replyRate | أرسلت ردودًا كثيرة اليوم. حاول/ي غدًا. | You sent many replies today. Try again tomorrow. | שלחת הרבה תגובות היום. נסו שוב מחר. |
| asks.error.replyInvalid | اكتب/ي ردًا من 2 إلى 1500 حرف. | Write a reply of 2 to 1500 characters. | יש לכתוב תגובה של 2 עד 1500 תווים. |
| asks.error.duplicate | رددت على هذا المنشور من قبل. | You already replied to this post. | כבר הגבת לפוסט הזה. |
| asks.error.closed | هذا المنشور مغلق ولا يستقبل ردودًا. | This post is closed and no longer takes replies. | הפוסט הזה סגור ולא מקבל תגובות. |
| asks.error.own | لا يمكنك الرد على منشورك. | You can't reply to your own post. | אי אפשר להגיב לפוסט שלך. |

### careers.json (14 new or changed)

| key | ar | en | he |
|---|---|---|---|
| share.exists | هذه الوظيفة منشورة في مشبك. هذه صفحتها. | This job is already on Mashbak. Here is its page. | המשרה הזו כבר נמצאת במשבק. זה העמוד שלה. |
| share.url | الصق رابطًا كاملًا يبدأ بـ https:// | Paste a full link that starts with https:// | הדביקו קישור מלא שמתחיל ב-https:// |
| share.rate | جلبت روابط كثيرة خلال الساعة الأخيرة. حاول لاحقًا أو اكتب التفاصيل بنفسك. | You fetched many links in the last hour. Try again later or write the details yourself. | משכתם הרבה קישורים בשעה האחרונה. נסו שוב מאוחר יותר או כתבו את הפרטים בעצמכם. |
| companies.careersHint | رابط يبدأ بـ https://، مثل صفحة الشركة على Workday أو Greenhouse أو Lever. | A link that starts with https://, like the company's Workday, Greenhouse or Lever page. | קישור שמתחיל ב-https://, כמו עמוד החברה ב-Workday, Greenhouse או Lever. |
| companies.careersError | أدخل رابط صفحة وظائف يبدأ بـ https:// | Enter a careers page link that starts with https:// | הזינו קישור לעמוד משרות שמתחיל ב-https:// |
| companies.rate | أضفت اليوم 3 شركات مع رابط صفحة وظائف. حاول مجددًا غدًا. | You added 3 companies with a careers page link today. Try again tomorrow. | הוספתם היום 3 חברות עם קישור לעמוד משרות. אפשר לנסות שוב מחר. |
| admin.syncing | نزامن… | Syncing… | מסנכרנים… |
| admin.lastSync | آخر مزامنة {date} | Last sync {date} | סנכרון אחרון {date} |
| admin.imported | {n} وظائف مستوردة | {n} jobs imported | {n} משרות יובאו |
| admin.status | الحالة | Status | סטטוס |
| admin.ok | تعمل ({platform}) | Working ({platform}) | פועל ({platform}) |
| admin.error | فشلت آخر مزامنة | Last sync failed | הסנכרון האחרון נכשל |
| admin.details | التفاصيل | Details | פרטים |
| admin.off | المزامنة التلقائية متوقفة | Automatic sync is off | הסנכרון האוטומטי כבוי |

### notify-vars.json (15 new or changed)

| key | ar | en | he |
|---|---|---|---|
| digest.waiting | طلبات بانتظار ردك: {n} | Requests waiting for your reply: {n} | בקשות שמחכות לתשובה שלך: {n} |
| digest.jobs | وظائف جديدة في شركات تتابعها: | New jobs at companies you follow: | משרות חדשות בחברות שאת/ה עוקב/ת: |
| digest.asks | منشورات جديدة في «بدّي / بقدر»: {n} | New posts on Asks & offers: {n} | פוסטים חדשים בבקשות והצעות: {n} |
| digest.event | الفعالية القادمة: {e} | Next event: {e} | האירוע הבא: {e} |
| digest.newMembers | عضوات وأعضاء جدد هذا الأسبوع: {n} | New members this week: {n} | חברות וחברים חדשים השבוע: {n} |
| unsubscribe.footer | إيقاف هذه الرسائل | Stop these emails | הפסקת המיילים האלה |
| unsubscribe.title | إيقاف الرسائل | Stop emails | הפסקת מיילים |
| unsubscribe.body | إيقاف استلام {category} عبر البريد الإلكتروني؟ تبقى الإشعارات داخل المنصة كما هي، ويمكن إعادة تفعيل البريد من إعدادات الإشعارات. | Stop receiving {category} by email? Notifications in the app stay on, and you can turn email back on in your notification settings. | להפסיק לקבל את {category} במייל? ההתראות באפליקציה נשארות, ואפשר להפעיל שוב את המייל בהגדרות ההתראות. |
| unsubscribe.confirm | إيقاف هذه الرسائل | Stop these emails | הפסקת המיילים האלה |
| unsubscribe.done | تم. لن نرسل {category} عبر البريد الإلكتروني بعد الآن. | Done. We will no longer send {category} by email. | בוצע. לא נשלח יותר את {category} במייל. |
| unsubscribe.settings | إعدادات الإشعارات | Notification settings | הגדרות התראות |
| unsubscribe.invalid | هذا الرابط لم يعد صالحًا. يمكن تغيير الرسائل التي تصلك من إعدادات الإشعارات. | This link is no longer valid. You can choose which emails you receive in your notification settings. | הקישור הזה כבר לא בתוקף. אפשר לבחור אילו מיילים לקבל בהגדרות ההתראות. |
| unsubscribe.error | لم نتمكن من حفظ التغيير. حاول/ي مرة أخرى. | We could not save the change. Please try again. | לא הצלחנו לשמור את השינוי. נסו שוב. |
| unsubscribe.categories.digest | الملخص الأسبوعي | the weekly digest | הסיכום השבועי |
| unsubscribe.categories.news | أخبار المجتمع وإعلاناته | community news and announcements | החדשות וההודעות של הקהילה |

### admin.json (29 new or changed)

| key | ar | en | he |
|---|---|---|---|
| notifications.broadcast | رسالة جماعية للأعضاء | Broadcast to members | הודעה לכל החברים |
| notifications.bTitle | العنوان | Title | כותרת |
| notifications.bMsg | نص الرسالة | Message | תוכן |
| notifications.bLink | رابط داخلي (اختياري) | Internal link (optional) | קישור פנימי (אופציונלי) |
| notifications.audience | الجمهور | Audience | קהל |
| notifications.all | كل الأعضاء الفعّالين | All active members | כל החברות והחברים הפעילים |
| notifications.mentors | المستعدون للإرشاد | Open to mentoring | פתוחות ופתוחים למנטורינג |
| notifications.inapp | تصل دائمًا كإشعار داخل المنصة. | Always delivered as an in-app notification. | תמיד נשלח גם כהתראה במערכת. |
| notifications.alsoEmail | أرسل بالبريد أيضًا | Also send by email | לשלוח גם במייל |
| notifications.alsoWa | أرسل بواتساب أيضًا | Also send on WhatsApp | לשלוח גם בוואטסאפ |
| notifications.sendB | إرسال | Send | שליחה |
| notifications.sent | تم الإرسال إلى {n} عضو/ة. | Sent to {n} members. | נשלח ל-{n} חברות וחברים. |
| notifications.sectorOpt | القطاع: {name} | Sector: {name} | תחום: {name} |
| notifications.confirmTitle | إرسال هذه الرسالة الجماعية؟ | Send this broadcast? | לשלוח את ההודעה? |
| notifications.confirmBody | ستصل إلى: {audience}. تصل داخل المنصة وعلى القنوات التي اخترتها. | It goes to: {audience}. Members get it in-app and on the channels you ticked. | ההודעה תישלח אל: {audience}. היא תגיע במערכת ובערוצים שסימנת. |
| notifications.errorBroadcast | لم نتمكن من إرسال الرسالة. تحقق/ي من العنوان (2 إلى 140 حرفًا) والنص (2 إلى 3000 حرف) والرابط (يبدأ بـ /app). | We couldn't send the broadcast. Check the title (2 to 140 characters), the message (2 to 3000 characters) and the link (starts with /app). | לא הצלחנו לשלוח את ההודעה. כדאי לבדוק את הכותרת (2 עד 140 תווים), את התוכן (2 עד 3000 תווים) ואת הקישור (מתחיל ב-/app). |
| notifications.history | الرسائل الجماعية السابقة | Past broadcasts | הודעות קודמות |
| notifications.historyEmpty | لا رسائل جماعية بعد. | No broadcasts yet. | עדיין לא נשלחו הודעות. |
| notifications.hChannels | القنوات | Channels | ערוצים |
| notifications.hRecipients | عدد المستلمين | Recipients | מספר נמענים |
| notifications.hBy | أرسلها | Sent by | נשלח על ידי |
| notifications.hDate | التاريخ | Date | תאריך |
| notifications.inappShort | داخل المنصة | In-app | במערכת |
| notifications.bStatuses.queued | قيد التحضير | Preparing | בהכנה |
| notifications.bStatuses.enqueued | أُرسلت | Sent | נשלחה |
| notifications.emailProgress | البريد: أُرسل {sent} من {n} | Email: {sent} of {n} sent | מייל: נשלחו {sent} מתוך {n} |
| notifications.emailFailed | فشل {n} | {n} failed | {n} נכשלו |
| notifications.lastDigest | آخر ملخص أسبوعي: {date}، {n} رسالة بريد | Last weekly digest: {date}, {n} emails | הסיכום השבועי האחרון: {date}, {n} מיילים |
| notifications.noDigest | لم يُرسل ملخص أسبوعي بعد | No digest sent yet | עוד לא נשלח סיכום שבועי |

### member-area.json (1 new or changed)

| key | ar | en | he |
|---|---|---|---|
| asks.sub (changed) | اطلب مساعدة محددة أو اعرض ما يمكنك تقديمه. | Ask for specific help or offer what you can give. | בקשו עזרה ספציפית או הציעו מה שאתם יכולים לתת. |

## M4 review fixes, 9 Nov 2026

### member-area.json (1 changed)

| key | ar | en | he |
|---|---|---|---|
| companies.addSub (changed) | لم تجد شركتك؟ أضفها، وإذا أضفت رابط صفحة الوظائف يراجعه فريقنا ثم نستورد وظائفها تلقائيًا. | Can't find your company? Add it. Add a careers page link and, once our team reviews it, we import its jobs automatically. | לא מצאתם את החברה שלכם? הוסיפו אותה. אחרי שהצוות שלנו יבדוק את הקישור לעמוד המשרות, נייבא את המשרות אוטומטית. |

Notes for the reviewers:
- `companies.addSub`: careers links added by members are now imported only after an admin turns sync on (review default, to confirm), so the line mentions the review.
- `member-engagement` `asks.error.invalid` (unchanged) still mentions "up to 6 tags, each up to 40 characters"; tags are now trimmed automatically, so this part can be dropped if you prefer.

## M5 (channels, phone verification, Mashbakni, PWA), Phase A, 9 Nov 2026

Phase A seeds the three new M5 message files so the workstreams code against fixed keys. "Verbatim" rows move strings the reference kept inline in its source (`06-source-code`) into our message files unchanged (decision 19); "New" rows are new copy. The workstreams (A1 `assistant.json`, A2 `channels.json`, `pwa.json`, `admin.json`) may still add or change keys; those changes come in their own tables in Phase F.

### channels.json (17 new)

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `send` | أرسل رمز التحقق | Send verification code | שליחת קוד אימות | verbatim from the reference notifications page T.send |
| `via` | إرسال الرمز عبر | Send the code via | שליחת הקוד דרך | verbatim from the reference T.via |
| `code` | رمز التحقق | Verification code | קוד אימות | verbatim from the reference T.code |
| `codeSent` | أرسلنا رمزًا مكوّنًا من 6 أرقام إلى | We sent a 6-digit code to | שלחנו קוד בן 6 ספרות אל | verbatim from the reference T.codeSent; the phone follows in dir=ltr |
| `confirm` | تأكيد الرقم | Confirm number | אישור המספר | verbatim from the reference T.confirm |
| `cancel` | إلغاء | Cancel | ביטול | verbatim from the reference T.cancel |
| `sim` | وضع تجريبي: خدمة الرسائل غير مربوطة بعد، لذلك يظهر الرمز هنا: | Test mode: the messaging service isn't connected yet, so the code is shown here: | מצב בדיקה: שירות ההודעות עוד לא מחובר, לכן הקוד מוצג כאן: | verbatim from the reference T.sim; simulated verification (decision 9) |
| `change` | تغيير الرقم | Change number | שינוי מספר | verbatim from the reference T.change |
| `status.invalid` | رقم الهاتف غير صالح. | That phone number isn't valid. | מספר הטלפון לא תקין. | verbatim from the reference T.status.invalid |
| `status.bad` | الرمز غير صحيح أو انتهت صلاحيته. | The code is wrong or has expired. | הקוד שגוי או שפג תוקפו. | verbatim from the reference T.status.bad |
| `status.expired` | انتهت صلاحية الطلب، أرسل رمزًا جديدًا. | The request expired. Send a new code. | תוקף הבקשה פג. שלחו קוד חדש. | verbatim from the reference T.status.expired (Arabic imperative is masculine, kept verbatim) |
| `status.done` | تم توثيق رقم هاتفك. | Your phone number is verified. | מספר הטלפון אומת. | verbatim from the reference T.status.done |
| `status.rate` | تم إرسال عدد كبير من الرموز. يمكن طلب رمز جديد لاحقًا. | Too many codes were sent. You can ask for a new code later. | נשלחו יותר מדי קודים. אפשר לבקש קוד חדש מאוחר יותר. | New (decision 9): 3 starts per member per hour, 5 per phone per day |
| `status.locked` | تم تجاوز عدد المحاولات لهذا الرمز. يمكن طلب رمز جديد. | Too many wrong tries for this code. You can ask for a new code. | יותר מדי ניסיונות שגויים לקוד הזה. אפשר לבקש קוד חדש. | New (decision 9): 5 wrong codes lock the request |
| `status.failed` | تعذّر إرسال الرمز الآن. يمكن المحاولة مرة أخرى بعد قليل. | We couldn't send the code right now. Please try again shortly. | לא הצלחנו לשלוח את הקוד כרגע. אפשר לנסות שוב בעוד כמה דקות. | New (decision 9): the provider did not send the code |
| `reverify` | توثيق الرقم من جديد | Verify again | אימות מחדש | New (decision 9): numbers verified in test mode verify again once Twilio is live |
| `verifyFirst` | يجب توثيق رقم الهاتف أولًا. | Verify your phone number first. | יש לאמת את מספר הטלפון קודם. | New (decision 9): shown where a verified phone is required |

### assistant.json (37 new)

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `chat.placeholder` | اسأل مشبكني أي شيء عن مسيرتك… | Ask Mashbakni anything about your career… | שאלו את משבקני כל דבר על הקריירה… | verbatim from the reference Mashbakni page COPY.placeholder (Arabic imperative masculine, kept verbatim) |
| `chat.send` | إرسال | Send | שליחה | verbatim from the reference COPY.send |
| `chat.stop` | إيقاف | Stop | עצירה | verbatim from the reference COPY.stop |
| `chat.reset` | محادثة جديدة | New chat | שיחה חדשה | verbatim from the reference COPY.reset |
| `chat.hello` | أهلًا {name}، كيف أقدر أساعدك اليوم؟ | Hi {name}, how can I help today? | שלום {name}, איך אפשר לעזור היום? | verbatim from the reference COPY.hello |
| `chat.disclaimer` | مشبكني يعتمد على الذكاء الاصطناعي وقد يخطئ. تحقق من التفاصيل المهمة. | Mashbakni uses AI and can make mistakes. Double-check important details. | משבקני מבוסס בינה מלאכותית ועלול לטעות. כדאי לבדוק פרטים חשובים. | verbatim from the reference COPY.disclaimer |
| `chat.suggestions` | مع مين يستحق أتواصل في المجتمع حسب مجالي؟ / أي فعالية قادمة تناسب أهدافي؟ / في وظائف مناسبة لي؟ ساعدني أكتب طلب توصية / كيف أتحضّر لمقابلة لوظيفة إدارية؟ | Who in the community should I connect with? / Which upcoming event fits my goals? / Any jobs that fit me? Help me write a referral request / How do I prepare for a management interview? | עם מי בקהילה כדאי לי ליצור קשר? / איזה אירוע קרוב מתאים למטרות שלי? / יש משרות שמתאימות לי? עזרו לי לכתוב בקשת המלצה / איך להתכונן לראיון לתפקיד ניהולי? | verbatim from the reference COPY.suggestions (4; Arabic is colloquial in the reference, kept verbatim) |
| `chat.connection` | مشكلة في الاتصال، حاول مرة أخرى. | Connection problem, please try again. | בעיית חיבור, נסו שוב. | verbatim from the reference Mashbakni.tsx inline error |
| `chat.error` | حدث خطأ مؤقت. حاول مرة أخرى. | A temporary error happened. Please try again. | אירעה שגיאה זמנית. נסו שוב. | verbatim from the reference api/mashbakni/route.ts inline stream error |
| `chat.daily` | وصلت إلى حد الرسائل لهذا اليوم. يمكن متابعة المحادثة غدًا. | You've reached today's message limit. You can continue tomorrow. | הגעת למגבלת ההודעות להיום. אפשר להמשיך מחר. | New (decision 11, Q21): 30 messages per member per day |
| `chat.paused` | مشبكني متوقف مؤقتًا حتى بداية الشهر القادم. يمكن متابعة استخدام بقية مشبك كالمعتاد. | Mashbakni is paused until the start of next month. The rest of Mashbak works as usual. | משבקני מושהה עד תחילת החודש הבא. כל שאר משבק פועל כרגיל. | New (decision 11, Q21): the monthly budget is used up |
| `chat.refused` | لا يستطيع مشبكني المساعدة في هذا الطلب. يمكن طرح سؤال آخر. | Mashbakni can't help with this request. You can ask something else. | משבקני לא יכול לעזור בבקשה הזו. אפשר לשאול משהו אחר. | New (decision 10): the model declined (stop_reason refusal) |
| `chat.unavailable` | مشبكني غير متاح الآن. يمكن المحاولة مرة أخرى بعد قليل. | Mashbakni isn't available right now. Please try again shortly. | משבקני לא זמין כרגע. אפשר לנסות שוב בעוד כמה דקות. | New (decision 10): Vertex error or timeout |
| `states.idle` | مشبكني | Mashbakni | משבקני | MashbakniButton LABELS.idle: Arabic verbatim, en and he new |
| `states.listening` | مشبكني يستمع | Mashbakni is listening | משבקני מקשיב | MashbakniButton LABELS.listening: Arabic verbatim, en and he new |
| `states.thinking` | مشبكني يفكّر | Mashbakni is thinking | משבקני חושב | MashbakniButton LABELS.thinking: Arabic verbatim, en and he new |
| `states.answered` | مشبكني أجاب | Mashbakni answered | משבקני ענה | MashbakniButton LABELS.answered: Arabic verbatim, en and he new |
| `states.notify` | مشبكني: عندك اقتراح جديد | Mashbakni: you have a new suggestion | משבקני: יש לך הצעה חדשה | MashbakniButton LABELS.notify: Arabic verbatim (colloquial), en and he new |
| `pitch.fallback` | مرحبًا {first}،<br>أنا {name}، {headline}{atCompany}. رأيت وظيفة "{job}" في {company} وأظن أن خبرتي ({years} سنوات) تناسبها.<br>هل تستطيع توصيتي أو مشاركتي بنصيحة عن الفريق؟ أرفقت سيرتي الذاتية. شكرًا جزيلًا! | Hi {first},<br>I'm {name}, {headline}{atCompany}. I saw the "{job}" role at {company} and I think my {years} years of experience fit it well.<br>Would you be open to referring me, or sharing a tip about the team? My CV is attached. Thank you! | שלום {first},<br>אני {name}, {headline}{atCompany}. ראיתי את המשרה "{job}" ב-{company} ואני חושב/ת שהניסיון שלי ({years} שנים) מתאים לה.<br>תוכל/י להמליץ עליי או לשתף טיפ על הצוות? צירפתי קורות חיים. תודה רבה! | verbatim from the reference api/mashbakni/pitch fallback; {atCompany} is pitch.atCompany or empty (Arabic addresses the insider in the masculine, kept verbatim) |
| `pitch.atCompany` |  في {company} |  at {company} |  ב-{company} | verbatim from the reference pitch fallback conditional phrase (leading space) |
| `pitch.use` | استخدم هذه المسودة | Use this draft | שימוש בטיוטה | New (decision 16): fills the message box |
| `pitch.again` | مسودة أخرى | Try again | טיוטה נוספת | New (decision 16): asks for another draft |
| `profile.fallback.at` | في {company} | at {company} | ב-{company} | verbatim from the reference api/mashbakni/profile fallback: headline and bio piece |
| `profile.fallback.professional` | مهني | Professional | איש/אשת מקצוע | verbatim from the reference profile fallback when there is no headline (Arabic masculine, kept verbatim) |
| `profile.fallback.years` | بخبرة {years} سنوات | with {years} years of experience | עם {years} שנות ניסיון | verbatim from the reference profile fallback piece |
| `profile.fallback.sector` | في مجال {sector} | in {sector} | בתחום {sector} | verbatim from the reference profile fallback piece |
| `profile.fallback.goals` | أعمل حاليًا على: {goals}. | Currently focused on: {goals}. | כרגע מתמקד/ת ב: {goals}. | verbatim from the reference profile fallback piece |
| `profile.fallback.closing` | يسعدني التواصل مع الأعضاء لتبادل الخبرات والمساعدة في التوصيات. | Happy to connect with members, share experience and help with referrals. | אשמח ליצור קשר עם חברים, לשתף ניסיון ולעזור בהמלצות. | verbatim from the reference profile fallback closing sentence. Pieces are joined with single spaces: bio = [headline or professional, at, years, sector].join + "." + goals + closing |
| `writer.open` | اقترح لي عنوانًا ونبذة | Suggest a headline and bio | הצעה לכותרת ולתיאור | verbatim from the reference ProfileWriter T.open |
| `writer.notes` | أضف ما تريد إبرازه (اختياري): مسؤولياتك، إنجازاتك، أو ملخص سيرتك الذاتية | What would you like to highlight? (optional) Responsibilities, achievements or a CV summary | מה תרצו להדגיש? (אופציונלי) תחומי אחריות, הישגים או תקציר קורות חיים | verbatim from the reference T.notes |
| `writer.go` | اقترح | Suggest | הצעה | verbatim from the reference T.go |
| `writer.use` | استخدم الاقتراح | Use this suggestion | שימוש בהצעה | verbatim from the reference T.use |
| `writer.again` | اقتراح آخر | Try again | הצעה נוספת | verbatim from the reference T.again |
| `writer.hint` | اقتراح فقط: راجعه وعدّله قبل الحفظ. | A suggestion only: review and edit it before saving. | הצעה בלבד: עברו עליה וערכו לפני השמירה. | verbatim from the reference T.hint |
| `writer.headline` | العنوان المهني | Headline | כותרת מקצועית | verbatim from the reference T.headline |
| `writer.bio` | النبذة | Bio | תיאור | verbatim from the reference T.bio |
| `writer.failed` | تعذّر إعداد اقتراح الآن. يمكن المحاولة مرة أخرى بعد قليل. | We couldn't prepare a suggestion right now. Please try again shortly. | לא הצלחנו להכין הצעה כרגע. אפשר לנסות שוב בעוד כמה דקות. | New (decision 16): the writer request failed |

### pwa.json (12 new)

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `manifest.name` | مشبك \| Mashbak | مشبك \| Mashbak | مشبك \| Mashbak | verbatim from the reference manifest.ts name (bilingual in every locale; the manifest is served once) |
| `manifest.shortName` | مشبك | مشبك | مشبك | verbatim from the reference manifest.ts short_name |
| `manifest.description` | شبكتك المهنية، بجيبتك. Your professional network, in your pocket. | شبكتك المهنية، بجيبتك. Your professional network, in your pocket. | شبكتك المهنية، بجيبتك. Your professional network, in your pocket. | verbatim from the reference manifest.ts description |
| `manifest.jobs` | الوظائف · Jobs | الوظائف · Jobs | الوظائف · Jobs | verbatim from the reference manifest.ts shortcut name |
| `manifest.jobsShort` | الوظائف | الوظائف | الوظائف | verbatim from the reference manifest.ts shortcut short_name |
| `manifest.events` | الفعاليات · Events | الفعاليات · Events | الفعاليات · Events | verbatim from the reference manifest.ts shortcut name |
| `manifest.eventsShort` | الفعاليات | الفعاليات | الفعاليات | verbatim from the reference manifest.ts shortcut short_name |
| `manifest.members` | الأعضاء · Members | الأعضاء · Members | الأعضاء · Members | verbatim from the reference manifest.ts shortcut name |
| `manifest.membersShort` | الأعضاء | الأعضاء | الأعضاء | verbatim from the reference manifest.ts shortcut short_name |
| `offline.title` | لا يوجد اتصال بالإنترنت | You're offline. | אין חיבור לאינטרנט. | Reference offline.html: Arabic heading verbatim; en and he are the reference's one-line texts split |
| `offline.body` | تحقّق من الاتصال وحاول مرة أخرى. | Check your connection and try again. | נסו שוב. | verbatim from the reference offline.html body lines |
| `offline.retry` | حاول مجددًا | Retry | ניסיון חוזר | Reference button "حاول مجددًا · Retry" split per language; Hebrew label is new |

## M5 (workstreams A1 and A2), 9 Nov 2026

Notes for the reviewers:
- `assistant` `pitch.draft` and `pitch.drafting` are verbatim copies of `member-area` `job.draft` and `job.drafting` (the referral box needs them in its own file). The Hebrew `pitch.drafting` (כותב) is masculine, kept verbatim; to confirm.
- `admin` notifications: the AI states (`fake`, `paused`), the usage card, test send on every channel and the delivery log are new. Phrasings to confirm: ar `aiFlagged` (حالات مُعلَّمة) and the Hebrew `pausedHint`.

### assistant.json (2 new)

| key | ar | en | he |
|---|---|---|---|
| pitch.draft | اكتب لي مسودة مع مشبكني | Draft it with Mashbakni | טיוטה עם משבקני |
| pitch.drafting | يكتب… | Writing… | כותב… |

### admin.json (29 new or changed)

| key | ar | en | he |
|---|---|---|---|
| notifications.waHint (changed) | Meta Cloud API: أضف/ي WHATSAPP_TOKEN و WHATSAPP_PHONE_NUMBER_ID. تُرسل الرسائل عبر قوالب mashbak_ المعتمدة. | Meta Cloud API: add WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID. Messages use the approved mashbak_ templates. | Meta Cloud API: הוסיפו WHATSAPP_TOKEN ו-WHATSAPP_PHONE_NUMBER_ID. ההודעות נשלחות בתבניות mashbak_ המאושרות. |
| notifications.smsHint (changed) | Twilio: أضف/ي TWILIO_ACCOUNT_SID و TWILIO_AUTH_TOKEN و TWILIO_MESSAGING_SERVICE_SID (أو TWILIO_SMS_FROM). | Twilio: add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_MESSAGING_SERVICE_SID (or TWILIO_SMS_FROM). | Twilio: הוסיפו TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN ו-TWILIO_MESSAGING_SERVICE_SID (או TWILIO_SMS_FROM). |
| notifications.verifyHint (changed) | Twilio Verify: أضف/ي TWILIO_VERIFY_SERVICE_SID. في وضع المحاكاة يظهر الرمز للعضو على الشاشة. | Twilio Verify: add TWILIO_VERIFY_SERVICE_SID. In simulated mode the code is shown to the member on screen. | Twilio Verify: הוסיפו TWILIO_VERIFY_SERVICE_SID. במצב סימולציה הקוד מוצג לחבר/ה על המסך. |
| notifications.aiHint (changed) | Vertex AI: عيّن/ي GOOGLE_CLOUD_PROJECT وامنح/ي حساب خدمة Cloud Run دور Vertex AI User. | Vertex AI: set GOOGLE_CLOUD_PROJECT and give the Cloud Run service account the Vertex AI User role. | Vertex AI: הגדירו GOOGLE_CLOUD_PROJECT ותנו לחשבון השירות של Cloud Run את התפקיד Vertex AI User. |
| notifications.fake | إجابات تجريبية | Test answers | תשובות לדוגמה |
| notifications.fakeHint | وضع الاختبار: يجيب مشبكني بنص تجريبي ثابت دون استدعاء أي نموذج. | Test mode: Mashbakni answers with fixed sample text and no model is called. | מצב בדיקה: משבקני עונה בטקסט קבוע לדוגמה, בלי לפנות למודל. |
| notifications.paused | متوقف مؤقتًا | Paused | מושהה |
| notifications.pausedHint | استُهلكت الميزانية الشهرية. يتوقف مشبكني حتى أول الشهر القادم، وتُستخدم القوالب الجاهزة للمسودات ولمساعد الملف الشخصي. | The monthly budget is used up. Mashbakni pauses until the 1st of next month; drafts and the profile writer use their templates. | התקציב החודשי נוצל. משבקני מושהה עד ה-1 בחודש הבא; טיוטות וכתיבת הפרופיל משתמשות בתבניות. |
| notifications.aiUsage | مشبكني هذا الشهر | Mashbakni this month | משבקני החודש |
| notifications.aiCost | التكلفة حتى الآن | Cost so far | עלות עד כה |
| notifications.aiCostOf | {cost} من {cap} | {cost} of {cap} | {cost} מתוך {cap} |
| notifications.aiToday | رسائل اليوم | Messages today | הודעות היום |
| notifications.aiCalls | طلبات هذا الشهر | Requests this month | בקשות החודש |
| notifications.aiMembers | عضوات وأعضاء استخدموه | Members who used it | חברות וחברים שהשתמשו |
| notifications.aiUnavailable | أرقام الاستخدام غير متاحة الآن. | Usage figures are not available right now. | נתוני השימוש לא זמינים כרגע. |
| notifications.testPhone | إلى رقم | To phone | למספר |
| notifications.testPhoneHint | يُرسل واتساب قالب الرسالة الجماعية، والرسالة النصية النص القصير. بصيغة دولية، مثلًا +972 50 000 0009. | WhatsApp sends the broadcast template, SMS the short text. International format, for example +972 50 000 0009. | בוואטסאפ נשלחת תבנית ההודעה לכולם, במסרון הטקסט הקצר. בפורמט בינלאומי, למשל +972 50 000 0009. |
| notifications.testErrors.invalid | تحقّق/ي من العنوان أو من رقم الهاتف. | Check the address or the phone number. | בדקו את הכתובת או את מספר הטלפון. |
| notifications.testErrors.rate | أُرسلت تجارب كثيرة خلال الساعة الأخيرة. يمكن المحاولة لاحقًا. | Too many tests in the last hour. Try again later. | נשלחו יותר מדי בדיקות בשעה האחרונה. אפשר לנסות שוב מאוחר יותר. |
| notifications.testErrors.failed | لم تُرسل التجربة. التفاصيل في سجل الإرسال. | The test was not sent. The delivery log has the details. | הבדיקה לא נשלחה. הפרטים ביומן השליחה. |
| notifications.delivery | التسليم | Delivery | מסירה |
| notifications.deliveryStatuses.sent | أُرسلت | Sent | נשלחה |
| notifications.deliveryStatuses.delivered | وصلت | Delivered | נמסרה |
| notifications.deliveryStatuses.read | قُرئت | Read | נקראה |
| notifications.deliveryStatuses.failed | لم تصل | Not delivered | לא נמסרה |
| notifications.params | متغيرات القالب | Template parameters | פרמטרים של התבנית |
| notifications.metaApproved | قالب واتساب المعتمد: {name} | Approved WhatsApp template: {name} | תבנית וואטסאפ מאושרת: {name} |
| notifications.metaNone | لا يوجد قالب واتساب معتمد بعد. تُرسل هذه الرسالة بالبريد وداخل التطبيق فقط. | No approved WhatsApp template yet. This message goes out by email and in the app only. | עדיין אין תבנית וואטסאפ מאושרת. ההודעה הזאת נשלחת במייל ובאפליקציה בלבד. |
| notifications.aiFlagged | حالات مُعلَّمة هذا الشهر: {refused} مرفوضة، {failed} فاشلة | Flagged this month: {refused} refused, {failed} failed | סומנו החודש: {refused} סורבו, {failed} נכשלו |

## Copy review: gender-neutral Arabic (Mostafa, 9 Nov)

Decision (Mostafa, 9 Nov): Arabic copy uses neutral wording instead of the masculine imperative or slash forms. Buttons, titles and placeholders become verbal nouns (تقديم الطلب، إرسال، بحث عن أعضاء); sentences use يمكنك or يمكن or يُرجى; no second-person verbs that mark gender (تريد، تتابع، تستهدف); a member named in a message gets a construction with no gendered verb (اعتذار من {name}، تمت الموافقة من {name}). Hebrew keeps the existing convention (plural imperative or את/ה); three masculine leftovers were fixed. English is unchanged.

Not changed here, for Mostafa or Mohammad to decide: the badges in `member-area` `badges.*` (موصٍ، مرشد، صانع روابط) and `assistant` `profile.fallback.professional` (مهني) are masculine nouns about a member and would read best from the member's gender; the 84 `app-dictionary` keys the code no longer uses were left as they are; the WhatsApp template wording lives in the handoff (`H/06-source-code/WHATSAPP_TEMPLATES.md`) and should get the same pass before the 12 templates go to Meta.

| File | Lang | Key | Before | After |
|---|---|---|---|---|
| `landing-page.json` | ar | `hero.sub` | مشبك يجمع مهنيين ومهنيات عربًا يعملون في الشركات الرائدة. اعثر على زملاء في الشركة التي تستهدفها، اطلب توصية مدروسة، وتقدّم بثقة نحو الإدارة والقيادة. | مشبك يجمع مهنيين ومهنيات عربًا يعملون في الشركات الرائدة: زملاء في الشركة المستهدفة، توصيات مدروسة، وخطوات واثقة نحو الإدارة والقيادة. |
| `landing-page.json` | ar | `hero.apply` | قدّم طلب انضمام | تقديم طلب انضمام |
| `landing-page.json` | ar | `demo.ask` | اطلب توصية من مجد | طلب توصية من مجد |
| `landing-page.json` | ar | `uses.title` | كل ما تحتاجه لخطوتك المهنية التالية | كل ما يلزم لخطوتك المهنية التالية |
| `landing-page.json` | ar | `uses.referral.d` | اختر زميلًا، أرفق سيرتك الذاتية، وتابع حالة الطلب من الإرسال حتى المقابلة والتعيين. | اختيار زميل أو زميلة، إرفاق سيرتك الذاتية، ومتابعة حالة الطلب من الإرسال حتى المقابلة والتعيين. |
| `landing-page.json` | ar | `uses.asks.d` | اطلب مقابلة تجريبية أو مراجعة لسيرتك الذاتية، أو اعرض خبرتك على من يحتاجها من الأعضاء. | طلب مقابلة تجريبية أو مراجعة لسيرتك الذاتية، أو عرض خبرتك على من يحتاجها من الأعضاء. |
| `landing-page.json` | ar | `uses.notify.t` | إشعارات عبر القناة التي تختارها | إشعارات عبر القناة المفضّلة لديك |
| `landing-page.json` | ar | `mbk.sub` | مساعد مبني على بيانات المجتمع الحيّة: الأعضاء والشركات والوظائف والفعاليات. اسأله بالعربية أو العبرية أو الإنجليزية، ويقترح عليك الخطوة التالية. | مساعد مبني على بيانات المجتمع الحيّة: الأعضاء والشركات والوظائف والفعاليات. يمكن سؤاله بالعربية أو العبرية أو الإنجليزية، ويقترح عليك الخطوة التالية. |
| `landing-page.json` | ar | `mbk.can.0` | يقترح عليك الأعضاء الأنسب للتواصل في الشركة التي تستهدفها | يقترح عليك الأعضاء الأنسب للتواصل في الشركة المستهدفة |
| `landing-page.json` | ar | `mbk.a` | ابدأ بثلاث تجارب قيادية من عملك الحالي، ثم تحدّث مع سناء: انتقلت إلى الإدارة في الشركة نفسها قبل عامين. | البداية بثلاث تجارب قيادية من عملك الحالي، ثم حديث مع سناء: انتقلت إلى الإدارة في الشركة نفسها قبل عامين. |
| `landing-page.json` | ar | `how.steps.0.t` | قدّم طلبك | تقديم الطلب |
| `landing-page.json` | ar | `how.steps.0.d` | نموذج قصير يستغرق دقيقتين: خبرتك ومجالك والقنوات التي تفضّل أن نتواصل معك عبرها. | نموذج قصير يستغرق دقيقتين: خبرتك ومجالك وقنوات التواصل المفضّلة لديك. |
| `landing-page.json` | ar | `how.steps.2.t` | ابدأ رحلتك | بداية الرحلة |
| `landing-page.json` | ar | `how.steps.2.d` | أكمل ملفك، اربطه بشركتك، وابدأ بالتواصل مع الأعضاء والمشاركة في الفعاليات. | إكمال الملف، ربطه بشركتك، ثم التواصل مع الأعضاء والمشاركة في الفعاليات. |
| `landing-page.json` | ar | `cta.title` | انضم إلى مجتمع يدفعك إلى الأمام | مجتمع يدفعك إلى الأمام |
| `landing-page.json` | ar | `cta.apply` | قدّم طلب انضمام | تقديم طلب انضمام |
| `public-site.json` | ar | `nav.contact` | تواصل معنا | للتواصل |
| `public-site.json` | ar | `nav.register` | سجل الآن | التسجيل |
| `public-site.json` | ar | `apply` | قدّم طلب انضمام | تقديم طلب انضمام |
| `public-site.json` | ar | `about.titleA` | مشبك: حوّل علاقاتك | مشبك: تحويل العلاقات |
| `public-site.json` | ar | `join.cta` | ابدأ عملية التقديم | بدء التقديم |
| `public-site.json` | ar | `programs.all` | تصفح جميع البرامج | جميع البرامج |
| `public-site.json` | ar | `programs.join` | انضم إلى مشبك | الانضمام إلى مشبك |
| `public-site.json` | ar | `programs.interested` | مهتم بأحد برامجنا؟ | هل يهمّك أحد برامجنا؟ |
| `public-site.json` | ar | `programs.more` | اقرأ المزيد | المزيد |
| `public-site.json` | ar | `reviews.body` | استمع إلى تجارب الأعضاء الذين بنوا علاقات مهنية ذات معنى، طوّروا مهاراتهم، ووجدوا فرصاً جديدة عبر مشبك. | تجارب أعضاء بنوا علاقات مهنية ذات معنى، وطوّروا مهاراتهم، ووجدوا فرصًا جديدة عبر مشبك. |
| `public-site.json` | ar | `reviews.more` | اقرأ المزيد | المزيد |
| `public-site.json` | ar | `contact.badge` | تواصل معنا | للتواصل |
| `public-site.json` | ar | `contact.titleA` | ابق على | على |
| `public-site.json` | ar | `contact.titleC` | مع فريقنا | دائم مع فريقنا |
| `public-site.json` | ar | `contact.pageTitleA` | تواصل | للتواصل |
| `public-site.json` | ar | `contact.sendUs` | أرسل لنا رسالة | إرسال رسالة |
| `public-site.json` | ar | `contact.namePh` | أدخل اسمك | اسمك |
| `public-site.json` | ar | `contact.emailPh` | أدخل بريدك الإلكتروني | بريدك الإلكتروني |
| `public-site.json` | ar | `contact.messagePh` | اكتب رسالتك هنا | نص رسالتك |
| `public-site.json` | ar | `contact.follow` | تواصل معنا على: | مشبك على: |
| `public-site.json` | ar | `cta.q` | هل أنت مستعد للانضمام؟ | هل حان وقت الانضمام؟ |
| `public-site.json` | ar | `cta.a` | ابدأ | انطلاقة |
| `public-site.json` | ar | `cta.body` | انضم إلى مجتمع من المهنيين والمهنيات العرب يبنون علاقات حقيقية تحقق نتائج ملموسة. | مجتمع من المهنيين والمهنيات العرب يبنون علاقات حقيقية تحقق نتائج ملموسة. |
| `public-site.json` | ar | `cta.button` | قدّم طلب الانضمام | تقديم طلب الانضمام |
| `public-site.json` | ar | `application.fullNamePh` | أدخل اسمك | اسمك الكامل |
| `public-site.json` | ar | `application.emailPh` | أدخل بريدك الإلكتروني | بريدك الإلكتروني |
| `public-site.json` | ar | `application.phonePh` | أدخل رقم هاتفك | رقم هاتفك |
| `public-site.json` | ar | `application.cityPh` | اختر مدينتك | مدينتك |
| `public-site.json` | ar | `application.yearsPh` | اختر سنوات خبرتك | سنوات خبرتك |
| `public-site.json` | ar | `application.sectorPh` | اختر مجال عملك | مجال عملك |
| `public-site.json` | ar | `application.isManager` | هل تشغل/ين منصبًا إداريًا؟ | هل منصبك الحالي إداري؟ |
| `public-site.json` | ar | `application.motivation` | ماذا تتوقع من مشبك؟ | ما توقعاتك من مشبك؟ |
| `public-site.json` | ar | `application.motivationPh` | بضع جمل عن أهدافك المهنية وما يمكنك أن تضيفه للمجتمع | بضع جمل عن أهدافك المهنية وما يمكنك إضافته للمجتمع |
| `public-site.json` | ar | `application.heardFromPh` | اختر/ي إجابة | اختيار إجابة |
| `public-site.json` | ar | `application.search` | ابحث... | بحث... |
| `public-site.json` | ar | `application.channels.title` | كيف تفضّل أن نتواصل معك؟ | ما طريقة التواصل المفضّلة لديك؟ |
| `public-site.json` | ar | `application.channels.sub` | سنبلغك بقرار طلبك عبر القنوات التي تختارها، ويمكنك تغييرها لاحقًا من إعدادات حسابك. | سنبلغك بقرار طلبك عبر القنوات المختارة، ويمكنك تغييرها لاحقًا من إعدادات حسابك. |
| `public-site.json` | ar | `login.emailPh` | أدخل بريدك الإلكتروني | بريدك الإلكتروني |
| `public-site.json` | ar | `login.sendCode` | أرسل رمز الدخول | إرسال رمز الدخول |
| `public-site.json` | ar | `login.verify` | تحقق وادخل | التحقق والدخول |
| `public-site.json` | ar | `login.trouble` | هل تواجه مشكلة في الدخول؟ | مشكلة في الدخول؟ |
| `public-site.json` | ar | `login.support` | تواصل مع الدعم | التواصل مع الدعم |
| `public-site.json` | ar | `login.notMember` | لست عضوًا في الشبكة بعد؟ | ليست لديك عضوية بعد؟ |
| `public-site.json` | ar | `login.notFound` | لم نجد عضوية بهذا البريد. إذا قدّمت طلبًا، انتظر رسالة القبول. | لم نجد عضوية بهذا البريد. إذا سبق أن قدّمت طلبًا، فستصلك رسالة عند قبوله. |
| `site-pages.json` | ar | `seo.home.description` | مشبك يجمع مهنيين ومهنيات عربًا يعملون في الشركات الرائدة. اعثر على زملاء في الشركة التي تستهدفها، اطلب توصية مدروسة، وتقدّم بثقة نحو الإدارة والقيادة. | مشبك يجمع مهنيين ومهنيات عربًا يعملون في الشركات الرائدة: زملاء في الشركة المستهدفة، توصيات مدروسة، وخطوات واثقة نحو الإدارة والقيادة. |
| `site-pages.json` | ar | `seo.about.description` | تعرّف على مشبك: مجتمع مهني يجمع مهنيين ومهنيات عربًا منذ 2017، من كو-إمباكت. | عن مشبك: مجتمع مهني يجمع مهنيين ومهنيات عربًا منذ 2017، من كو-إمباكت. |
| `site-pages.json` | ar | `seo.contact.title` | تواصل معنا | للتواصل |
| `site-pages.json` | ar | `seo.contact.description` | تواصل مع فريق مشبك بخصوص البرامج والفعاليات والعضوية. | للتواصل مع فريق مشبك بخصوص البرامج والفعاليات والعضوية. |
| `site-pages.json` | ar | `seo.application.description` | قدّم طلب انضمام إلى مشبك في ثلاث خطوات قصيرة. | طلب انضمام إلى مشبك في ثلاث خطوات قصيرة. |
| `site-pages.json` | ar | `a11y.skip` | انتقل إلى المحتوى الرئيسي | الانتقال إلى المحتوى الرئيسي |
| `site-pages.json` | ar | `contact.rateLimited` | وصلتنا رسائل كثيرة منك خلال وقت قصير. حاول/ي مرة أخرى بعد ساعة. | وصلتنا رسائل كثيرة منك خلال وقت قصير. يمكن المحاولة مرة أخرى بعد ساعة. |
| `site-pages.json` | ar | `policy.sections.4.p` | مشبكني يساعدك في البحث داخل المجتمع وكتابة الرسائل. لا نحفظ محادثاتك معه، ولا يرسل أي شيء باسمك، ولا يقرر في قبول الطلبات أو التوصيات. إذا لم ترغب/ي في أن يقترحك مشبكني على أعضاء آخرين، فعّل/ي خيار "لا تقترحني في مشبكني" في ملفك الشخصي. | مشبكني يساعدك في البحث داخل المجتمع وكتابة الرسائل. لا نحفظ محادثاتك معه، ولا يرسل أي شيء باسمك، ولا يقرر في قبول الطلبات أو التوصيات. لمنع مشبكني من اقتراحك على أعضاء آخرين، يمكنك تفعيل خيار "لا تقترحني في مشبكني" في ملفك الشخصي. |
| `site-pages.json` | ar | `accessibility.sections.4.h` | تواصل معنا | للتواصل |
| `site-pages.json` | ar | `accessibility.sections.4.p` | إذا واجهت/ي صعوبة في استخدام الموقع أو لديك اقتراح للتحسين، تواصل/ي مع مسؤول إمكانية الوصول وسنرد خلال أيام العمل. | لأي صعوبة في استخدام الموقع أو اقتراح للتحسين، يمكنك التواصل مع مسؤول إمكانية الوصول، وسنرد خلال أيام العمل. |
| `site-pages.json` | ar | `accessibility.generalContact` | تواصل عام | التواصل العام |
| `pwa.json` | ar | `offline.body` | تحقّق من الاتصال وحاول مرة أخرى. | يُرجى التحقق من الاتصال والمحاولة مرة أخرى. |
| `pwa.json` | ar | `offline.retry` | حاول مجددًا | إعادة المحاولة |
| `channels.json` | ar | `send` | أرسل رمز التحقق | إرسال رمز التحقق |
| `channels.json` | ar | `status.expired` | انتهت صلاحية الطلب، أرسل رمزًا جديدًا. | انتهت صلاحية الطلب. يمكن طلب رمز جديد. |
| `careers.json` | ar | `share.url` | الصق رابطًا كاملًا يبدأ بـ https:// | يجب أن يكون الرابط كاملًا ويبدأ بـ https:// |
| `careers.json` | ar | `share.rate` | جلبت روابط كثيرة خلال الساعة الأخيرة. حاول لاحقًا أو اكتب التفاصيل بنفسك. | جلبت روابط كثيرة خلال الساعة الأخيرة. يمكن المحاولة لاحقًا أو كتابة التفاصيل يدويًا. |
| `careers.json` | ar | `companies.careersError` | أدخل رابط صفحة وظائف يبدأ بـ https:// | يجب أن يبدأ رابط صفحة الوظائف بـ https:// |
| `careers.json` | ar | `companies.rate` | أضفت اليوم 3 شركات مع رابط صفحة وظائف. حاول مجددًا غدًا. | أضفت اليوم 3 شركات مع رابط صفحة وظائف. يمكن المحاولة مجددًا غدًا. |
| `app-dictionary.json` | ar | `common.apply` | قدّم طلبك | تقديم الطلب |
| `app-dictionary.json` | ar | `common.learnMore` | اعرف أكثر | المزيد |
| `app-dictionary.json` | ar | `common.install` | ثبّت التطبيق | تثبيت التطبيق |
| `app-dictionary.json` | ar | `common.installHint` | اضغط زر المشاركة ثم "إضافة إلى الشاشة الرئيسية". | عبر زر المشاركة ثم "إضافة إلى الشاشة الرئيسية". |
| `app-dictionary.json` | ar | `nav.contact` | تواصل معنا | للتواصل |
| `app-dictionary.json` | ar | `home.steps.0.title` | قدّم طلبك | تقديم الطلب |
| `app-dictionary.json` | ar | `home.steps.0.body` | أخبرنا عن مسارك وما تطمح إليه. خمس دقائق. | نبذة عن مسارك وطموحك. خمس دقائق. |
| `app-dictionary.json` | ar | `home.steps.3.title` | ابدأ رحلتك | بداية الرحلة |
| `app-dictionary.json` | ar | `programs.cta` | قدّم طلبك | تقديم الطلب |
| `app-dictionary.json` | ar | `events.full` | مكتمل، انضم لقائمة الانتظار | مكتمل، قائمة الانتظار متاحة |
| `app-dictionary.json` | ar | `events.registered` | أنت مسجّل | تم تسجيلك |
| `app-dictionary.json` | ar | `events.ticketHint` | اعرض رمز QR هذا عند الدخول. | يُعرض رمز QR هذا عند الدخول. |
| `app-dictionary.json` | ar | `events.loginToRegister` | سجّل الدخول للتسجيل | تسجيل الدخول مطلوب للتسجيل |
| `app-dictionary.json` | ar | `faq.sub` | لم تجد إجابتك؟ راسلنا. | إجابتك غير موجودة؟ يسعدنا تلقي رسالتك. |
| `app-dictionary.json` | ar | `contact.title` | تواصل مع الفريق | التواصل مع الفريق |
| `app-dictionary.json` | ar | `apply.title` | قدّم طلبك لشبكة مشبك | طلب الانضمام إلى مشبك |
| `app-dictionary.json` | ar | `apply.motivation` | ماذا تبحث عنه، وماذا يمكنك أن تقدّم للأعضاء؟ | ما أهدافك، وما الذي يمكنك تقديمه للأعضاء؟ |
| `app-dictionary.json` | ar | `apply.submit` | أرسل الطلب | إرسال الطلب |
| `app-dictionary.json` | ar | `login.notMember` | لست عضوًا بعد؟ | ليست لديك عضوية بعد؟ |
| `app-dictionary.json` | ar | `app.members.sub` | ابحث عن أشخاص حسب المسمّى، الشركة أو القطاع. | البحث عن أشخاص حسب المسمّى، الشركة أو القطاع. |
| `app-dictionary.json` | ar | `app.members.searchPh` | ابحث بالاسم، المسمّى، الشركة… | بحث بالاسم، المسمّى، الشركة… |
| `app-dictionary.json` | ar | `app.members.mentor` | متاح للإرشاد | إرشاد متاح |
| `app-dictionary.json` | ar | `app.members.connect` | اسأل عن وظيفته | سؤال عن الوظيفة |
| `app-dictionary.json` | ar | `app.members.goals` | يبحث عن | أهداف |
| `app-dictionary.json` | ar | `app.members.connectHint` | عرّف بنفسك واكتب ماذا تريد أن تسأل. إذا وافق، تكمّلون على واتساب. | تعريف قصير بنفسك وبسؤالك. بعد الموافقة، يكمل الحديث على واتساب. |
| `app-dictionary.json` | ar | `app.members.send` | أرسل الطلب | إرسال الطلب |
| `app-dictionary.json` | ar | `app.connections.noPhone` | لم يشارك هذا العضو رقم هاتف. | رقم الهاتف غير متاح. |
| `app-dictionary.json` | ar | `app.connections.whatsapp` | كمّل على واتساب | المتابعة على واتساب |
| `app-dictionary.json` | ar | `app.jobs.sub` | وظائف يشاركها الأعضاء. اطلب توصية من ناشر الوظيفة. | وظائف يشاركها الأعضاء، مع إمكانية طلب توصية ممّن نشرها. |
| `app-dictionary.json` | ar | `app.jobs.post` | انشر وظيفة | نشر وظيفة |
| `app-dictionary.json` | ar | `app.jobs.postedBy` | نشرها | منشورة بواسطة |
| `app-dictionary.json` | ar | `app.jobs.requestReferral` | اطلب توصية | طلب توصية |
| `app-dictionary.json` | ar | `app.jobs.publish` | انشر الوظيفة | نشر الوظيفة |
| `app-dictionary.json` | ar | `app.profile.goals` | ماذا تبحث عنه | أهدافك |
| `app-dictionary.json` | ar | `app.profile.goalsHint` | افصل بفواصل، مثلًا: ترقية، دور إداري، شركاء | مفصولة بفواصل، مثلًا: ترقية، دور إداري، شركاء |
| `app-dictionary.json` | ar | `app.profile.showPhone` | شارك رقمي مع من قبلت تواصلهم (لواتساب) | مشاركة رقمي مع من قبلتُ تواصلهم (لواتساب) |
| `app-dictionary.json` | ar | `app.profile.mentoring` | أنا متاح للإرشاد | أرحّب بتقديم الإرشاد |
| `app-dictionary.json` | ar | `admin.seedBody` | البرامج والأسئلة الشائعة وآراء الأعضاء فارغة. حمّل محتوى مشبك الافتراضي للبدء، يمكنك تعديل كل شيء لاحقًا. | البرامج والأسئلة الشائعة وآراء الأعضاء فارغة. يمكن تحميل محتوى مشبك الافتراضي للبدء، ثم تعديل كل شيء لاحقًا. |
| `app-dictionary.json` | ar | `admin.checkinPh` | امسح أو الصق رمز التذكرة | مسح رمز التذكرة أو لصقه |
| `app-dictionary.json` | ar | `admin.settings.floatingNote` | الوجوه الستة حول واجهة الصفحة الرئيسية. الصق روابط الصور (الصور المربعة أفضل). | الوجوه الستة حول واجهة الصفحة الرئيسية: روابط الصور (الصور المربعة أفضل). |
| `app-dictionary.json` | ar | `admin.applications.silent` | لا ترسل إشعارًا للمتقدم | دون إرسال إشعار |
| `app-dictionary.json` | he | `home.steps.3.title` | התחל את המסע | מתחילים את המסע |
| `app-dictionary.json` | he | `nav.contact` | צור קשר | יצירת קשר |
| `app-dictionary.json` | he | `admin.messages.markReplied` | סמן כנענה | סימון כנענה |
| `app-shell-navigation.json` | ar | `acc.install` | ثبّت التطبيق على هاتفك | تثبيت التطبيق على هاتفك |
| `member-area.json` | ar | `home.setup` | ساعد الأعضاء في إيجادك | ليسهل على الأعضاء إيجادك |
| `member-area.json` | ar | `home.stepCompany` | اربط ملفك بشركتك | ربط ملفك بشركتك |
| `member-area.json` | ar | `home.stepHelp` | اكتب بماذا يمكنك المساعدة | مجالات يمكنك المساعدة فيها |
| `member-area.json` | ar | `home.stepCv` | أضف رابط سيرتك الذاتية | إضافة رابط سيرتك الذاتية |
| `member-area.json` | ar | `home.jobsFollow` | وظائف في شركات تتابعها | وظائف في الشركات المتابَعة |
| `member-area.json` | ar | `home.noFollow` | تابع شركات لتصلك وظائفها هنا. | عند متابعة شركات، تصلك وظائفها هنا. |
| `member-area.json` | ar | `home.meet` | أشخاص يستحق أن تتعرف عليهم | أشخاص يستحق التعرّف عليهم |
| `member-area.json` | ar | `home.members` | عضو | عضوًا وعضوة |
| `member-area.json` | ar | `jobs.search` | ابحث عن وظيفة، شركة أو مدينة | بحث عن وظيفة، شركة أو مدينة |
| `member-area.json` | ar | `jobs.share` | شارك وظيفة | مشاركة وظيفة |
| `member-area.json` | ar | `jobs.postedBy` | نشرها {name} | منشورة بواسطة {name} |
| `member-area.json` | ar | `job.ask` | اطلب توصية | طلب توصية |
| `member-area.json` | ar | `job.choose` | اختر لمن ترسل الطلب | اختيار من يصله الطلب |
| `member-area.json` | ar | `job.messagePh` | عرّف بنفسك باختصار ولماذا تناسب الوظيفة… | تعريف قصير بك، وسبب ملاءمتك للوظيفة… |
| `member-area.json` | ar | `job.draft` | اكتب لي مسودة مع مشبكني | مسودة مع مشبكني |
| `member-area.json` | ar | `job.acceptedBy` | {name} وافق على توصيتك | تمت الموافقة على توصيتك من {name} |
| `member-area.json` | ar | `job.declinedBy` | {name} اعتذر هذه المرة | اعتذار من {name} هذه المرة |
| `member-area.json` | ar | `job.askAnother` | اطلب من عضو آخر | الطلب من شخص آخر |
| `member-area.json` | ar | `job.noneSub` | اسأل المجتمع، أحدهم يعرف شخصًا هناك. | يمكن سؤال المجتمع، فقد يعرف أحدهم شخصًا هناك. |
| `member-area.json` | ar | `job.askCommunity` | اسأل المجتمع | سؤال المجتمع |
| `member-area.json` | ar | `job.signals.new` | عضو جديد في الشبكة | انضمام حديث للشبكة |
| `member-area.json` | ar | `job.signals.responsive` | عادة يرد بسرعة | ردود سريعة عادةً |
| `member-area.json` | ar | `job.signals.busy` | عنده طلبات كثيرة حاليًا | طلبات كثيرة حاليًا |
| `member-area.json` | ar | `job.signals.steady` | يساعد أعضاء | مساعدة مستمرة للأعضاء |
| `member-area.json` | ar | `job.helped` | ساعد {n} | مساعدة {n} |
| `member-area.json` | ar | `share.title` | شارك وظيفة | مشاركة وظيفة |
| `member-area.json` | ar | `share.sub` | الصق رابط الوظيفة من موقع الشركة وسنعبّئ التفاصيل تلقائيًا، أو اكتبها بنفسك. | يمكنك لصق رابط الوظيفة من موقع الشركة وسنعبّئ التفاصيل تلقائيًا، أو كتابتها بنفسك. |
| `member-area.json` | ar | `share.fetch` | اجلب التفاصيل | جلب التفاصيل |
| `member-area.json` | ar | `share.failed` | لم نستطع قراءة الصفحة. أكمل التفاصيل يدويًا. | لم نستطع قراءة الصفحة. يمكن إكمال التفاصيل يدويًا. |
| `member-area.json` | ar | `share.manual` | أو اكتب التفاصيل | أو كتابة التفاصيل يدويًا |
| `member-area.json` | ar | `share.note` | أنت تظهر كجهة اتصال لهذه الوظيفة، وتصلك طلبات التوصية عليها. | اسمك يظهر كجهة اتصال لهذه الوظيفة، وتصلك طلبات التوصية عليها. |
| `member-area.json` | ar | `companies.sub` | اعرف أين يعمل أعضاء مشبك، وتابع الشركات لتصلك وظائفها. | أين يعمل أعضاء مشبك، مع متابعة الشركات لتصلك وظائفها. |
| `member-area.json` | ar | `companies.search` | ابحث عن شركة | بحث عن شركة |
| `member-area.json` | ar | `companies.add` | أضف شركة | إضافة شركة |
| `member-area.json` | ar | `companies.addSub` | لم تجد شركتك؟ أضفها، وإذا أضفت رابط صفحة الوظائف يراجعه فريقنا ثم نستورد وظائفها تلقائيًا. | شركتك غير موجودة؟ يمكنك إضافتها، وإذا أضفت رابط صفحة الوظائف يراجعه فريقنا ثم نستورد وظائفها تلقائيًا. |
| `member-area.json` | ar | `requests.notePh` | مثلًا: أرسل لي سيرتك على البريد، أو: الفريق لا يوظف حاليًا لكن جرّب قسم X | مثلًا: يمكنك إرسال سيرتك إلى بريدي، أو: الفريق لا يوظف حاليًا، لكن قسم X يستحق المحاولة |
| `member-area.json` | ar | `requests.whatsapp` | تواصل عبر واتساب | التواصل عبر واتساب |
| `member-area.json` | ar | `asks.sub` | اطلب مساعدة محددة أو اعرض ما يمكنك تقديمه. | طلب مساعدة محددة أو عرض ما يمكنك تقديمه. |
| `member-area.json` | ar | `asks.replyPh` | اكتب كيف تقدر تساعد أو لماذا أنت مهتم… | كيف يمكنك المساعدة، أو سبب اهتمامك… |
| `member-area.json` | ar | `asks.replied` | وصل ردك. سيتواصل معك صاحب المنشور. | وصل ردك، والخطوة التالية بيد من نشر المنشور. |
| `member-area.json` | ar | `asks.privateReplies` | الردود يراها صاحب المنشور فقط. | الردود تظهر لمن نشر المنشور فقط. |
| `member-area.json` | ar | `asks.formTitleAsk` | بماذا تحتاج المساعدة؟ | ما نوع المساعدة المطلوبة؟ |
| `member-area.json` | ar | `asks.formTitleOffer` | ماذا يمكنك أن تقدّم؟ | ما الذي يمكنك تقديمه؟ |
| `member-area.json` | ar | `asks.connect` | تواصل | التواصل |
| `member-area.json` | ar | `members.sub` | مهنيون عرب قريبون ومستعدون للمساعدة. | مهنيون ومهنيات عرب، قريبون ومستعدون للمساعدة. |
| `member-area.json` | ar | `members.search` | ابحث بالاسم، المسمى، الشركة أو المهارة | بحث بالاسم، المسمى، الشركة أو المهارة |
| `member-area.json` | ar | `members.chats` | متاحون لدردشة | دردشات متاحة |
| `member-area.json` | ar | `members.mentors` | مرشدون | الإرشاد |
| `member-area.json` | ar | `members.helped` | ساعد {n} أعضاء | مساعدة {n} أعضاء |
| `member-area.json` | ar | `members.requestChat` | اطلب دردشة 20 دقيقة | طلب دردشة 20 دقيقة |
| `member-area.json` | ar | `members.chatPh` | عن ماذا تودّ أن تتحدثا؟ مثلًا: كيف انتقلت إلى دور إداري؟ | موضوع الدردشة، مثلًا: كيف انتقلت إلى دور إداري؟ |
| `member-area.json` | ar | `profile.help` | بماذا يمكنك أن تساعد؟ | في أي مجالات يمكنك المساعدة؟ |
| `member-area.json` | ar | `profile.referrals` | أنا مستعد لتلقي طلبات توصية في شركتي | أرحّب بطلبات التوصية في شركتي |
| `member-area.json` | ar | `profile.chats` | أنا متاح لدردشات قصيرة مع أعضاء | أرحّب بدردشات قصيرة مع الأعضاء |
| `member-area.json` | ar | `profile.companyHint` | اختر من القائمة لتظهر كعضو في صفحة الشركة. | عند الاختيار من القائمة، يظهر اسمك في صفحة الشركة. |
| `member-community.json` | ar | `account.deletion.confirmTitle` | هل تريد طلب حذف حسابك؟ | هل نؤكد طلب حذف حسابك؟ |
| `member-community.json` | ar | `prefs.sub` | اختر/ي ما يصلك، وعبر أي قناة. | ما الذي يصلك، وعبر أي قناة. |
| `member-community.json` | ar | `prefs.notSaved` | لم يتم الحفظ. حاول/ي مرة أخرى. | لم يتم الحفظ. يمكن المحاولة مرة أخرى. |
| `member-community.json` | ar | `prefs.waNeeds` | أضف رقم هاتف في ملفك لتفعيل واتساب | تفعيل واتساب يتطلب رقم هاتف في ملفك |
| `member-community.json` | ar | `prefs.smsNeeds` | وثّق رقم هاتفك لتفعيل الرسائل النصية | تفعيل الرسائل النصية يتطلب توثيق رقم هاتفك |
| `member-community.json` | ar | `prefs.cats.digest.1` | وظائف جديدة في شركات تتابعها وأعضاء جدد | وظائف جديدة في الشركات المتابَعة وأعضاء جدد |
| `member-community.json` | ar | `prefs.previewMsg` | مشبك: مجد وافق على طلب التوصية لوظيفة مديرة منتج. تابع الطلب من هنا: | مشبك: مجد وافق على طلب التوصية لوظيفة مديرة منتج. تفاصيل الطلب هنا: |
| `member-engagement.json` | ar | `asks.error.title` | اكتب/ي عنوانًا من 5 إلى 140 حرفًا. | يجب أن يكون العنوان من 5 إلى 140 حرفًا. |
| `member-engagement.json` | ar | `asks.error.rate` | نشرت منشورات كثيرة اليوم. حاول/ي غدًا. | نشرت منشورات كثيرة اليوم. يمكن المحاولة غدًا. |
| `member-engagement.json` | ar | `asks.error.invalid` | لم نتمكن من نشر المنشور. تحقق/ي من العنوان والتفاصيل والوسوم (حتى 6 وسوم، كل منها حتى 40 حرفًا). | لم نتمكن من نشر المنشور. يُرجى التحقق من العنوان والتفاصيل والوسوم (حتى 6 وسوم، كل منها حتى 40 حرفًا). |
| `member-engagement.json` | ar | `asks.error.replyRate` | أرسلت ردودًا كثيرة اليوم. حاول/ي غدًا. | أرسلت ردودًا كثيرة اليوم. يمكن المحاولة غدًا. |
| `member-engagement.json` | ar | `asks.error.replyInvalid` | اكتب/ي ردًا من 2 إلى 1500 حرف. | يجب أن يكون الرد من 2 إلى 1500 حرف. |
| `member-opportunities.json` | ar | `fit.follow` | في شركة تتابعها | في شركة متابَعة |
| `member-opportunities.json` | ar | `profile.photoError` | لم نتمكن من رفع الصورة. جرّب/ي صورة JPEG أو PNG حتى 8 ميغابايت. | لم نتمكن من رفع الصورة. يمكن تجربة صورة JPEG أو PNG حتى 8 ميغابايت. |
| `member-opportunities.json` | ar | `profile.cvError` | لم نتمكن من رفع الملف. استخدم/ي ملف PDF حتى 5 ميغابايت. | لم نتمكن من رفع الملف. يُرجى استخدام ملف PDF حتى 5 ميغابايت. |
| `member-opportunities.json` | ar | `profile.error` | راجع/ي هذا الحقل: {field} | يُرجى مراجعة هذا الحقل: {field} |
| `member-opportunities.json` | ar | `jobs.shareError` | راجع/ي المسمى الوظيفي (حرفان على الأقل) والوصف (10 أحرف على الأقل). | يُرجى مراجعة المسمى الوظيفي (حرفان على الأقل) والوصف (10 أحرف على الأقل). |
| `member-opportunities.json` | ar | `jobs.closedByAdmin` | أغلق فريق مشبك هذه الوظيفة، لذا لا يمكن إعادة فتحها من هنا. تواصل/ي معنا لإعادة فتحها. | أغلق فريق مشبك هذه الوظيفة، لذا لا يمكن إعادة فتحها من هنا. لإعادة فتحها، يمكنك التواصل معنا. |
| `member-opportunities.json` | ar | `companies.addError` | اكتب/ي اسم شركة من حرفين على الأقل. | يجب أن يتكون اسم الشركة من حرفين على الأقل. |
| `member-opportunities.json` | ar | `referral.cvTitle` | أي سيرة ذاتية ترسل مع الطلب؟ | أي سيرة ذاتية تُرفق مع الطلب؟ |
| `member-opportunities.json` | ar | `referral.errInvalid` | لم نتمكن من إرسال الطلب. تحقق/ي من رابط السيرة الذاتية ومن العضو الذي اخترته. | لم نتمكن من إرسال الطلب. يُرجى التحقق من رابط السيرة الذاتية ومن الشخص المختار. |
| `member-opportunities.json` | ar | `referral.errMsg` | اكتب/ي رسالة من 5 أحرف على الأقل. | يجب أن تكون الرسالة من 5 أحرف على الأقل. |
| `member-opportunities.json` | ar | `chat.declined` | {name} اعتذر/ت هذه المرة. يمكنك الطلب مجددًا في {date}. | اعتذار من {name} هذه المرة. يمكنك الطلب مجددًا في {date}. |
| `member-opportunities.json` | ar | `chat.notOpen` | {name} غير متاح/ة لدردشات حاليًا. | الدردشات مع {name} غير متاحة حاليًا. |
| `member-opportunities.json` | ar | `chat.errRate` | أرسلت طلبات كثيرة اليوم. حاول/ي غدًا. | أرسلت طلبات كثيرة اليوم. يمكن المحاولة غدًا. |
| `member-opportunities.json` | ar | `chat.errInvalid` | اكتب/ي رسالة من 5 إلى 600 حرف. | يجب أن تكون الرسالة من 5 إلى 600 حرف. |
| `assistant.json` | ar | `chat.placeholder` | اسأل مشبكني أي شيء عن مسيرتك… | سؤالك لمشبكني عن مسيرتك… |
| `assistant.json` | ar | `chat.disclaimer` | مشبكني يعتمد على الذكاء الاصطناعي وقد يخطئ. تحقق من التفاصيل المهمة. | مشبكني يعتمد على الذكاء الاصطناعي وقد يخطئ. يُرجى التحقق من التفاصيل المهمة. |
| `assistant.json` | ar | `chat.connection` | مشكلة في الاتصال، حاول مرة أخرى. | مشكلة في الاتصال. يمكن المحاولة مرة أخرى. |
| `assistant.json` | ar | `chat.error` | حدث خطأ مؤقت. حاول مرة أخرى. | حدث خطأ مؤقت. يمكن المحاولة مرة أخرى. |
| `assistant.json` | ar | `pitch.use` | استخدم هذه المسودة | استخدام هذه المسودة |
| `assistant.json` | ar | `pitch.draft` | اكتب لي مسودة مع مشبكني | مسودة مع مشبكني |
| `assistant.json` | ar | `writer.notes` | أضف ما تريد إبرازه (اختياري): مسؤولياتك، إنجازاتك، أو ملخص سيرتك الذاتية | أبرز ما في مسيرتك (اختياري): مسؤولياتك، إنجازاتك، أو ملخص سيرتك الذاتية |
| `assistant.json` | ar | `writer.use` | استخدم الاقتراح | استخدام الاقتراح |
| `assistant.json` | ar | `writer.hint` | اقتراح فقط: راجعه وعدّله قبل الحفظ. | اقتراح فقط، يُرجى مراجعته وتعديله قبل الحفظ. |
| `notify-vars.json` | ar | `referral.accepted` | خبر رائع! وافق على تقديم توصية لك وسيتواصل معك قريبًا. | تمت الموافقة على طلب التوصية، وسيتم التواصل معك قريبًا. |
| `notify-vars.json` | ar | `referral.declined` | لم يتمكن من تقديم توصية هذه المرة. يمكنك طلبها من عضو آخر في نفس الشركة. | تعذّرت التوصية هذه المرة. يمكنك طلبها من شخص آخر في الشركة نفسها. |
| `notify-vars.json` | ar | `digest.jobs` | وظائف جديدة في شركات تتابعها: | وظائف جديدة في الشركات المتابَعة: |
| `notify-vars.json` | ar | `unsubscribe.error` | لم نتمكن من حفظ التغيير. حاول/ي مرة أخرى. | لم نتمكن من حفظ التغيير. يمكن المحاولة مرة أخرى. |
| `admin.json` | ar | `ui.error` | لم يتم الحفظ. راجع/ي الحقول وحاول/ي مرة أخرى. | لم يتم الحفظ. يُرجى مراجعة الحقول والمحاولة مرة أخرى. |
| `admin.json` | ar | `settings.intro` | كل نصوص الموقع وإعداداته مخزّنة هنا بثلاث لغات (ar / en / he). عدّل/ي القيمة ثم احفظ/ي. تظهر التغييرات فورًا في الموقع. | كل نصوص الموقع وإعداداته مخزّنة هنا بثلاث لغات (ar / en / he). يمكن تعديل القيمة ثم حفظها، وتظهر التغييرات فورًا في الموقع. |
| `admin.json` | ar | `messages.ph` | اكتب/ي ردًا يصل إلى بريد المرسل من info@mashbak.org | ردّ يصل إلى بريد المرسل من info@mashbak.org |
| `admin.json` | ar | `notifications.waHint` | Meta Cloud API: أضف/ي WHATSAPP_TOKEN و WHATSAPP_PHONE_NUMBER_ID. تُرسل الرسائل عبر قوالب mashbak_ المعتمدة. | Meta Cloud API: يلزم إضافة WHATSAPP_TOKEN و WHATSAPP_PHONE_NUMBER_ID. تُرسل الرسائل عبر قوالب mashbak_ المعتمدة. |
| `admin.json` | ar | `notifications.smsHint` | Twilio: أضف/ي TWILIO_ACCOUNT_SID و TWILIO_AUTH_TOKEN و TWILIO_MESSAGING_SERVICE_SID (أو TWILIO_SMS_FROM). | Twilio: يلزم إضافة TWILIO_ACCOUNT_SID و TWILIO_AUTH_TOKEN و TWILIO_MESSAGING_SERVICE_SID (أو TWILIO_SMS_FROM). |
| `admin.json` | ar | `notifications.verifyHint` | Twilio Verify: أضف/ي TWILIO_VERIFY_SERVICE_SID. في وضع المحاكاة يظهر الرمز للعضو على الشاشة. | Twilio Verify: يلزم إضافة TWILIO_VERIFY_SERVICE_SID. في وضع المحاكاة يظهر الرمز للعضو على الشاشة. |
| `admin.json` | ar | `notifications.aiHint` | Vertex AI: عيّن/ي GOOGLE_CLOUD_PROJECT وامنح/ي حساب خدمة Cloud Run دور Vertex AI User. | Vertex AI: يلزم تعيين GOOGLE_CLOUD_PROJECT ومنح حساب خدمة Cloud Run دور Vertex AI User. |
| `admin.json` | ar | `notifications.tested` | تم إرسال التجربة. راجع/ي سجل الإرسال. | تم إرسال التجربة. التفاصيل في سجل الإرسال. |
| `admin.json` | ar | `notifications.waLang` | لغة القالب (اتركه فارغًا للغة العضو) | لغة القالب (الحقل الفارغ يعني لغة العضو) |
| `admin.json` | ar | `notifications.overrideHint` | اترك/ي الحقل فارغًا لاستخدام النص الافتراضي. | الحقل الفارغ يعني استخدام النص الافتراضي. |
| `admin.json` | ar | `notifications.alsoEmail` | أرسل بالبريد أيضًا | الإرسال بالبريد أيضًا |
| `admin.json` | ar | `notifications.alsoWa` | أرسل بواتساب أيضًا | الإرسال بواتساب أيضًا |
| `admin.json` | ar | `notifications.errorBroadcast` | لم نتمكن من إرسال الرسالة. تحقق/ي من العنوان (2 إلى 140 حرفًا) والنص (2 إلى 3000 حرف) والرابط (يبدأ بـ /app). | لم نتمكن من إرسال الرسالة. يُرجى التحقق من العنوان (2 إلى 140 حرفًا) والنص (2 إلى 3000 حرف) والرابط (يبدأ بـ /app). |
| `admin.json` | ar | `notifications.testErrors.invalid` | تحقّق/ي من العنوان أو من رقم الهاتف. | يُرجى التحقق من العنوان أو من رقم الهاتف. |
| `admin.json` | ar | `uploads.coverError` | تعذّر رفع الصورة. اختر/ي صورة بحجم 8 ميغابايت على الأكثر. | تعذّر رفع الصورة. الحد الأقصى للحجم 8 ميغابايت. |
| `admin.json` | ar | `events.regEndsHint` | اتركه فارغًا لإبقاء التسجيل مفتوحًا حتى بداية الفعالية. | الحقل الفارغ يُبقي التسجيل مفتوحًا حتى بداية الفعالية. |
| `admin.json` | ar | `events.scanHint` | امسح/ي رمز QR في التذكرة بكاميرا الهاتف، فتفتح هذه الصفحة والرمز معبّأ. | مسح رمز QR في التذكرة بكاميرا الهاتف يفتح هذه الصفحة والرمز معبّأ. |
| `admin.json` | ar | `companies.intro` | الشركات تربط الأعضاء العاملين فيها بالوظائف المفتوحة. أضف رابط صفحة الوظائف (Workday, Greenhouse, Lever, SmartRecruiters, Ashby, Comeet أو أي صفحة تنشر بيانات الوظائف) واضغط «مزامنة الآن». المزامنة التلقائية تعمل يوميًا. | الشركات تربط الأعضاء العاملين فيها بالوظائف المفتوحة. يمكن إضافة رابط صفحة الوظائف (Workday, Greenhouse, Lever, SmartRecruiters, Ashby, Comeet أو أي صفحة تنشر بيانات الوظائف) ثم الضغط على «مزامنة الآن». المزامنة التلقائية تعمل يوميًا. |
| `public-site.json` | he | `nav.contact` | צור קשר | יצירת קשר |
| `public-site.json` | he | `contact.badge` | צור קשר | יצירת קשר |
| `assistant.json` | ar | `pitch.fallback` | هل تستطيع توصيتي… | هل يمكنك توصيتي… |
| `templates.json` | ar | `application_approved.body` | مبروك {name}!<br><br>يسعدنا إبلاغك بأن طلب انضمامك إلى مشبك قد تمّت الموافقة عليه. أصبحت الآن جزءًا من مجتمع مهنيين عرب يدعمون بعضهم البعض.<br><br>ادخل إلى المنصة باستخدام هذا البريد الإلكتروني، أكمل ملفك الشخصي، وابدأ بالتواصل مع الأعضاء والتسجيل للفعاليات. | مبروك {name}!<br><br>يسعدنا إبلاغك بأن طلب انضمامك إلى مشبك قد تمّت الموافقة عليه. أصبحت الآن جزءًا من مجتمع مهنيين ومهنيات عرب يدعمون بعضهم البعض.<br><br>الخطوات التالية: الدخول إلى المنصة باستخدام هذا البريد الإلكتروني، إكمال ملفك الشخصي، ثم التواصل مع الأعضاء والتسجيل للفعاليات. |
| `templates.json` | ar | `connection_request.subject` | {from} يريد التواصل معك على مشبك | طلب تواصل من {from} على مشبك |
| `templates.json` | ar | `connection_request.body` | أهلًا {name}،<br><br>أرسل لك {from} طلب تواصل:<br><br>“{message}”<br><br>يمكنك قبول الطلب أو رفضه من صفحة التواصل. | أهلًا {name}،<br><br>وصلك طلب تواصل من {from}:<br><br>“{message}”<br><br>يمكنك قبول الطلب أو رفضه من صفحة التواصل. |
| `templates.json` | ar | `connection_accepted.subject` | {from} قبل طلب التواصل | تمت الموافقة على طلب التواصل مع {from} |
| `templates.json` | ar | `connection_accepted.body` | أهلًا {name}،<br><br>خبر جيد: {from} قبل طلب التواصل. يمكنك الآن رؤية تفاصيل التواصل والبدء بالحديث. | أهلًا {name}،<br><br>خبر جيد: تمت الموافقة على طلب تواصلك مع {from}. يمكنك الآن رؤية تفاصيل التواصل والبدء بالحديث. |
| `templates.json` | ar | `job_application.subject` | {from} يطلب توصيتك: {job} | طلب توصية من {from}: {job} |
| `templates.json` | ar | `job_application.body` | أهلًا {name}،<br><br>يطلب {from} توصيتك لوظيفة {job}، لأنك تعمل هناك.<br><br>“{message}”<br><br>يمكنك القبول، أو الاعتذار بلطف، أو إرسال نصيحة قصيرة. كل رد يساعد. | أهلًا {name}،<br><br>وصلك طلب توصية من {from} لوظيفة {job}، بما أنك في الشركة نفسها.<br><br>“{message}”<br><br>يمكنك القبول، أو الاعتذار بلطف، أو إرسال نصيحة قصيرة. كل رد يساعد. |
| `templates.json` | ar | `ask_reply.subject` | {from} ردّ على: {title} | ردّ جديد من {from} على: {title} |
| `templates.json` | ar | `ask_reply.body` | أهلًا {name}،<br><br>ردّ {from} على ما نشرته في «بدّي / بقدر»:<br><br>“{message}”<br><br>إذا كان الرد مناسبًا، تواصل معه من صفحة الرد. | أهلًا {name}،<br><br>وصلك ردّ من {from} على ما نشرته في «بدّي / بقدر»:<br><br>“{message}”<br><br>إذا كان الرد مناسبًا، يمكنك التواصل من صفحة الرد. |
| `templates.json` | ar | `event_promoted.subject` | تحرر مكان! أنت مسجل الآن: {event} | تحرر مكان! تم تسجيلك الآن: {event} |

## Product changes, 10 Nov 2026 (branch `product/mashbakni-v2-home`, asked for by Mostafa)

### `assistant.json`, `states` (Mashbakni button v2.0 adds two expressions)
The Arabic strings come from the design package (`Mashbakni-v2/react/MashbakniButton.tsx`, LABELS).

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `states.rest` | مشبكني | Mashbakni | משבקני | Accessible name of the resting expression |
| `states.oops` | مشبكني: صار خطأ، جرّب مرة ثانية | Mashbakni: something went wrong, try again | משבקני: משהו השתבש, נסו שוב | Accessible name of the error expression, shown for 2.5 s after a failed answer |

### `app-shell-navigation.json`, `acc`

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `acc.more` | إعدادات إضافية | More settings | הגדרות נוספות | New row on the account hub and a folded section in the profile form: notifications, privacy and the deletion request now sit one step down |

The one-letter language switch in the public header shows ع, A or ע; its accessible names are the existing language names.

### `public-site.json`, `reviews` (success stories rail)

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `reviews.prev` | السابق | Previous | הקודם | Accessible name of the arrow that shows the previous stories |
| `reviews.next` | التالي | Next | הבא | Accessible name of the arrow that shows the next stories |

### `public-site.json`, `application.channels.consent` (application form in two steps)
The channels step is gone, so the consent line names the default channels instead of "the channels I selected".

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `application.channels.consent` | أوافق على تلقي رسائل من مشبك عبر البريد الإلكتروني وواتساب. | I agree to receive messages from Mashbak by email and WhatsApp. | אני מסכים/ה לקבל הודעות ממשבק במייל ובוואטסאפ. | Was: "... on the channels I selected" |

No longer shown (keys kept): `application.heardFrom`, `application.heardFromPh`, `application.motivation`, `application.motivationPh`, `application.channels.title`, `sub`, `step3`, `email`, `wa`, `sms` and their hints.

### New file `onboarding.json` (onboarding page `/app/welcome` and its card on the member home, 11 Nov 2026)
All strings are new, written for this page in the three languages (not from `H/03-content`): the title and intro, the card (`card.title`, `card.sub`, `card.cta`), three questions with their options (`goals` with an optional line in the member's own words, `challenges`, `help`), `pick`, `save`, `skip`, `saved`, `error`. Please review the whole file: the chosen option labels are stored on the profile in the member's language and read by Mashbakni.

## UI review, 11 Nov 2026

No new UI strings. The mobile menu's close button now uses the existing `common.close` (it said "close" in English in every language, for screen readers only).

Two corrections to seeded About page content (`src/server/seed/data/site-settings-and-about-sections.json`). Databases seeded earlier get them from `db/migrations/0006_content_fixes.sql`, only where the value is still the seeded one:

| Key | Before | After | Reason |
|---|---|---|---|
| `OUR_VALUES_SECTION` `primaryColorTitle.ar` + `secondaryColorTitle.ar` | قيم + نا | قيمنا + (empty) | The word was stored in two parts for the old two-colour title and the page showed "قيم نا". |
| `WHY_MASHBEK_SECTION` `primaryColorTitle2.he` | ؟ | ? | The Hebrew title ended with the Arabic question mark. |

For the reviewers, not changed:
- The English About heading reads "Vision & Mission Mashbak" (`VISION_MISSION_SECTION`).
- In Arabic the join button is "قدّم طلب انضمام" (`apply`) in the header and "قدّم طلب الانضمام" (`cta.button`) on the dark panel of the inner pages. English and Hebrew use one wording for both.

### New file `home.json` (community-first home page, 11 Nov 2026)
New strings in the three languages, written for the reordered home page (not from `H/03-content`): `heroAlt` (alt text of the hero photo), `community.title`, `community.body`, `community.coimpact` ("Mashbak is a Co-Impact community, since {year}", the year comes from HERO_FACTS), `community.about`, `community.alt1` (now the alt text of the photo on the About page), `platform.title`, `platform.sub`. The events block reuses `events.title`, `events.sub` and `events.all`; the platform block reuses the existing use-case and Mashbakni titles and descriptions. No longer shown on the home page (keys kept): `uses.title`, `uses.sub`, the notifications use case, the Mashbakni sample exchange and its "can" and "limits" lists.

### `site-pages.json`, `policy` (privacy policy, updated 11 Nov 2026, approved in principle by Mostafa; please review the wording)
Same four edits in ar, en and he; `lastUpdated` is now 2026-11-11.

| Section | Change (English) |
|---|---|
| Information we collect | Added: "Gender and date of birth (from your application)" and "Your answers to the welcome questions (what you are looking for, your challenges, how you can help)" |
| How we use it | "Personalising your experience and suggesting relevant members, events and programs, also from your answers to the welcome questions" (was: "... suggesting relevant events and programs") |
| Sharing | Added: "If you have not uploaded a profile photo, members see a default picture that matches the gender you gave in your application." |
| Service providers | "Meta (WhatsApp Cloud API): WhatsApp messages. You agree to email and WhatsApp messages when you apply, and you can turn either off in your notification settings" (was: "... for members who choose them") |

The same list said Mashbakni runs "through Vertex AI"; corrected later the same day (see "Privacy policy, service providers" below).

## Product review fixes, 11 Nov 2026 (branch `product/review-fixes`, asked for by Mostafa after the product review)

Decisions by Mostafa on 11 Nov: review time "5 to 7 working days"; application with work details first, no Mentoring question, LinkedIn required. New Arabic strings use neutral forms (verbal nouns, "يمكن"), in line with the gender-neutral work in PR #1. Please review all three languages.

### Changed strings

| File, key | ar | en | he | Reason |
|---|---|---|---|---|
| `landing-page.json` `how.steps[0].d` | نموذج قصير من خطوتين يستغرق بضع دقائق: عملك وخبرتك، ثم بياناتك الأساسية. | A short two-step form that takes a few minutes: your work and experience, then your basic details. | טופס קצר בשני שלבים שלוקח כמה דקות: העבודה והניסיון, ואחר כך הפרטים הבסיסיים. | It still said the form asks for preferred channels (removed on 10 Nov) and "two minutes" while the form says "a few minutes". |
| `landing-page.json` `how.steps[1].d` | يراجع فريق مشبك كل طلب حفاظًا على جودة المجتمع، ويبلغك بالنتيجة خلال 5 إلى 7 أيام عمل عبر البريد الإلكتروني وواتساب. | The Mashbak team reviews every application to keep the community strong, and lets you know within 5 to 7 working days by email and WhatsApp. | צוות משבק בודק כל בקשה כדי לשמור על איכות הקהילה, ומעדכן אתכם בתוך 5 עד 7 ימי עבודה במייל ובוואטסאפ. | States the review time. |
| `public-site.json` `application.successBody` | شكرًا لك. أرسلنا تأكيدًا إلى بريدك الإلكتروني. يراجع فريق مشبك كل طلب، وسنعلمك بالنتيجة خلال 5 إلى 7 أيام عمل عبر البريد. | Thank you. We've emailed you a confirmation. The Mashbak team reviews every application and will email you the result within 5 to 7 working days. | תודה. שלחנו אישור למייל. צוות משבק בודק כל בקשה ויעדכן אתכם במייל בתוך 5 עד 7 ימי עבודה. | Was "reviews applications weekly". |
| `public-site.json` `application.confirmation.steps[1]` | يراجع فريق مشبك الطلب خلال 5 إلى 7 أيام عمل | The Mashbak team reviews it within 5 to 7 working days | צוות משבק בודק אותה בתוך 5 עד 7 ימי עבודה | Was "in the coming working days". |
| `templates.json` `application_received` body (email) | ... وسيقوم فريقنا بمراجعته خلال 5 إلى 7 أيام عمل. | ... our team will review it within 5 to 7 working days. | ... והצוות שלנו יבחן אותה בתוך 5 עד 7 ימי עבודה. | Was "in the coming days". The WhatsApp template (approved by Meta) is not changed. |
| `templates.json` `connection_request` body (email) | ... من صفحة «النشاط». | ... from your Activity page. | ... בעמוד «פעילות». | The page is called Activity in the app; the email said "connections page". |
| `public-site.json` `nav.about` (ar only) | عن مشبك | (About) | (אודות) | The header said "عن المنصة" while the footer and the page say "عن مشبك". |
| `site-pages.json` accessibility, known limitations | فيديو التعريف في الصفحة الرئيسية بلا ترجمة نصية بعد | The introduction video on the home page has no captions yet | לסרטון ההיכרות בעמוד הבית עדיין אין כתוביות | The video moved from About to the home page on 11 Nov. |

### New strings in existing files

| File, key | ar | en | he | Where |
|---|---|---|---|---|
| `public-site.json` `application.reviewNote` | نراجع كل طلب ونرد خلال 5 إلى 7 أيام عمل. | We review every application and reply within 5 to 7 working days. | אנחנו בודקים כל בקשה ועונים בתוך 5 עד 7 ימי עבודה. | Above the submit button of the application |
| `public-site.json` `application.linkedinHint` | رابط ملفك الشخصي على لينكدإن، ليتعرّف الفريق على خلفيتك المهنية. | A link to your LinkedIn profile, so the team can see your professional background. | קישור לפרופיל הלינקדאין שלך, כדי שהצוות יכיר את הרקע המקצועי שלך. | Under the LinkedIn field (now required) |
| `app-dictionary.json` `admin.applications.doneApproved` | تم قبول الطلب. | Application approved. | הבקשה אושרה. | Admin, after approving |
| `app-dictionary.json` `admin.applications.doneRejected` | تم رفض الطلب. | Application rejected. | הבקשה נדחתה. | Admin, after rejecting |

No longer shown (keys kept): `application.mentoring`, `application.optional` beside LinkedIn, `hero.login` on phones (it stays from 640 px and in the menu), the three number tiles of the community section (the hero keeps its two), the descriptions of the three platform benefits on the home page (`uses.*.d`, `mbk.sub`), the program summaries on the home page (they stay on the programs page).

### New file `counts.json` (a number with its noun in the right form)
Replaces "{n} أعضاء", "{n} وظائف", "{n} ردود", "ساعد {n} أعضاء", "{n} سنوات" and "{n} مقاعد متبقية" wherever a number is shown (the old keys stay in their files). Arabic uses all six forms, Hebrew and English two or three.

| Noun | ar: 0 / 1 / 2 / 3 to 10 / 11 to 99 / 100 | en | he |
|---|---|---|---|
| `member` | لا أعضاء بعد / عضو واحد / عضوان / 4 أعضاء / 13 عضوًا / 100 عضو | No members yet / 1 member / 4 members | אין חברים עדיין / חבר/ה אחד/ת / 4 חברים |
| `job` | لا وظائف مفتوحة / وظيفة واحدة / وظيفتان / 3 وظائف / 13 وظيفة / 100 وظيفة | No open jobs / 1 job / 3 jobs | אין משרות פתוחות / משרה אחת / 3 משרות |
| `reply` | لا ردود بعد / رد واحد / ردّان / 3 ردود / 13 ردًّا / 100 رد | No replies yet / 1 reply / 3 replies | אין תגובות עדיין / תגובה אחת / 3 תגובות |
| `seat` | (full) / مقعد واحد متبقٍ / مقعدان متبقيان / 3 مقاعد متبقية / 13 مقعدًا متبقيًا / 100 مقعد متبقٍ | 1 seat left / 3 seats left | מקום פנוי אחד / 3 מקומות פנויים |
| `year` | أقل من سنة / سنة واحدة / سنتان / 9 سنوات / 13 سنة / 100 سنة | Under a year / 1 yr / 9 yrs | פחות משנה / שנה אחת / שנתיים / 9 שנים |
| `helped` | مساعدة عضو واحد / مساعدة عضوين / مساعدة 4 أعضاء / مساعدة 13 عضوًا / مساعدة 100 عضو | Helped 1 member / Helped 4 members | עזר/ה לחבר/ה אחד/ת / עזר/ה ל-4 חברים |

### New file `guidance.json` (next steps for members)
All strings are new, in the three languages (not from `H/03-content`).

| Key | ar | en | Where |
|---|---|---|---|
| `home.search` | بحث عن شركة أو شخص في مشبك | Search Mashbak for a company or a person | Search box at the top of the member home |
| `home.firstTitle` | خطوتك الأولى: طلب واحد | Your first step: one request | Card on the member home until the member has sent a request |
| `home.firstSub` | اختيار شخص يعمل في شركة تهمّك، ثم طلب توصية أو دردشة 20 دقيقة. | Pick someone who works at a company you care about, then ask for a referral or a 20-minute chat. | Same card |
| `companies.showAll` | عرض كل الشركات ({n}) | Show all companies ({n}) | Under the companies list, which now shows only companies with members or jobs |
| `companies.showActive` | عرض الشركات التي فيها أعضاء أو وظائف فقط | Show only companies with members or jobs | Same link, when all are shown |
| `invite.title` | دعوة زميل أو زميلة | Invite a colleague | Account page |
| `invite.sub` | كل عضو جديد يقرّب المجتمع من شركة أخرى. | Every new member brings the community closer to one more company. | Account page |
| `invite.text` | أنصحك بالتقديم إلى مشبك، مجتمع مهني يجمع مهنيين ومهنيات عربًا: | I recommend applying to Mashbak, a professional community of Arab professionals: | The text shared with the application link |
| `invite.copied` | تم نسخ الرابط | Link copied | After copying |
| `empty.members` | يمكن تجربة اسم شركة أو مجال آخر، أو سؤال مشبكني عن أشخاص مناسبين. | Try another company name or field, or ask Mashbakni to suggest people. | Members search with no result |
| `empty.askMashbakni` | سؤال مشبكني | Ask Mashbakni | Button there |
| `empty.companies` | لم نجد شركة بهذا الاسم. يمكن إضافتها بالزر أعلى الصفحة. | We could not find a company with this name. You can add it with the button at the top of the page. | Companies search with no result |
| `empty.companyMembers` | يمكن سؤال المجتمع، فقد يعرف أحدهم شخصًا هناك، أو دعوة زميل أو زميلة من هذه الشركة. | Ask the community, someone may know a person there, or invite a colleague from this company. | Company page with no members |
| `empty.askCommunity` | سؤال المجتمع | Ask the community | Button there |
| `empty.events` | سنبلغك عند إعلان فعالية جديدة. | We will let you know when a new event is announced. | Member events page with no upcoming event |
| `empty.eventsPast` | الفعاليات السابقة | Past events | Button there |
| `empty.noPastEvents` | لا توجد فعاليات سابقة بعد. | No past events yet. | Past tab of the events pages (it said "no events scheduled") |
| `empty.requests` | عند إرسال طلب توصية أو دردشة يظهر هنا. | A referral or chat request you send will show here. | Activity, "My requests", when empty |
| `empty.findPeople` | أين يعمل الأعضاء؟ | Where do members work? | Button there |
| `mashbakni.send` | إرسال إلى {name} | Send to {name} | Under a Mashbakni answer that contains a drafted message |
| `mashbakni.sendHint` | تفتح صفحة {name} والرسالة جاهزة. يمكن تعديلها قبل الإرسال. | Opens {name}'s page with the message ready. You can edit it before sending. | Tooltip of that button |
| `mashbakni.copy` / `copied` | نسخ الرسالة / تم النسخ | Copy message / Copied | Same place |
| `mashbakni.drafted` | رسالة مقترحة من مشبكني. يمكن تعديلها قبل الإرسال. | A message suggested by Mashbakni. You can edit it before sending. | Above the chat request field when it opens with a draft |

Hebrew for each key is in the file.

### Mashbakni instructions (`src/server/ai/prompt.ts`, not UI copy)
Mashbakni now names the app's pages as the member sees them (it called the asks board "Asks & offers" in an Arabic answer), and writes a drafted message inside « » opening with the recipient's first name, so the chat can offer "Send to <name>".

For the reviewers, not changed here:
- Gender forms across the existing strings ("قدّم", "انضم", "تعرّف/ي") are handled by PR #1.
- Home page numbers ("+500", "+300") are site settings, edited in the admin under site settings.

### Success story headlines (11 Nov 2026, asked for by Mostafa)
New optional field `headline` on each story (`member_reviews.headline`, migration `0008_review_headlines.sql`; admin: Member voices). It shows in bold above the quote on the home page. Every headline is taken from the member's own quote, not written for them; please confirm each with the member.

| Member | ar | en | he |
|---|---|---|---|
| Rula Abu Zalam | نجاح كل شخص يصير دعم ودَفعة لغيره | Each person's success becomes a push for others | ההצלחה של כל אחד הופכת לדחיפה עבור אחרים |
| Jad Majadlih | بمجتمعنا في ناس مستعدة تفتح أبواب | There are people in our society ready to open doors | בחברה שלנו יש אנשים שמוכנים לפתוח דלתות |
| Essam Yacoubi | من علاقات مشبك قدرت أوصل للعالمية مع مشروعي | Through Mashbak I took my own project global | דרך הקשרים של משבק הבאתי את המיזם שלי לרמה בינלאומית |
| Sahar Fares | علاقات تحوّلت لصداقات حقيقية وفرص ومبادرات | Relationships that turned into real friendships, opportunities and initiatives | קשרים שהפכו לחברויות אמיתיות, להזדמנויות וליוזמות |
| Mahmoud Arabi | مساحة بتوسّع الأفق وبتفتح أبواب | A space that broadens your horizons and opens doors | מרחב שמרחיב אופקים ופותח דלתות |
| Manar Sarhan | اكتسبت مهارات جديدة واكتشفت قدرات ما كنت أعرفها | I gained new skills and discovered abilities I didn't know I had | רכשתי מיומנויות חדשות וגיליתי יכולות שלא הכרתי |

New admin labels in `guidance.json` `stories.*`: "العنوان (عربي / إنجليزي / عبري)" and the hint "سطر قصير يظهر بخط عريض فوق الاقتباس في الصفحة الرئيسية. الأفضل أن يكون من كلام العضو نفسه. اختياري." (en and he in the file).

## Gender-neutral Arabic, strings added after 9 Nov (11 Nov 2026, same decision as the 9 Nov copy review)

The strings added by the product changes of 10 and 11 Nov now follow the same rule (no slash forms, no gendered imperatives). Where this branch and the review fixes touched the same line, the neutral wording was kept with the new content.

| File | Key | Before | After |
|---|---|---|---|
| `home.json` | `community.about` | تعرّف/ي على مشبك | المزيد عن مشبك |
| `onboarding.json` | `title`, `card.title` | عرّف مشبكني عليك | ليتعرّف مشبكني عليك |
| `onboarding.json` | `card.cta` | ابدأ | البدء |
| `onboarding.json` | `goals.t` | ما الذي تبحث/ين عنه الآن؟ | ما هدفك المهني الحالي؟ (Mostafa, 11 Nov) |
| `onboarding.json` | `goals.options.4` | إيجاد مرشد/ة | إيجاد مرشد أو مرشدة |
| `onboarding.json` | `challenges.otherPh` | اكتب/ي بجملة واحدة | بجملة واحدة |
| `onboarding.json` | `error` | تعذّر الحفظ. حاول/ي مرة أخرى. | تعذّر الحفظ. يمكن المحاولة مرة أخرى. |
| `assistant.json` | `states.oops` | مشبكني: صار خطأ، جرّب مرة ثانية | مشبكني: صار خطأ، يمكن المحاولة مرة ثانية |
| `site-pages.json` | policy, information we collect | ... (ما تبحث/ين عنه، تحدّياتك ...) | ... (هدفك الحالي، تحدّياتك ...) |
| `site-pages.json` | policy, sharing | إذا لم ترفع/ي صورة شخصية ... الجنس الذي ذكرته ... | في حال عدم رفع صورة شخصية ... الجنس المذكور ... |
| `site-pages.json` | policy, service providers | توافق/ين على رسائل ... عند تقديم الطلب | الموافقة على رسائل ... تتم عند تقديم الطلب |
| `landing-page.json` | `how.steps.0` | قدّم طلبك / ... | تقديم الطلب / نموذج قصير من خطوتين يستغرق بضع دقائق: عملك وخبرتك، ثم بياناتك الأساسية. |
| `public-site.json` | `nav.about`, `nav.contact` | عن المنصة / تواصل معنا | عن مشبك / للتواصل |
| `templates.json` | `connection_request` body | أرسل لك {from} طلب تواصل ... من صفحة التواصل. | وصلك طلب تواصل من {from} ... من صفحة «النشاط». |

The first onboarding question reads "ما هدفك المهني الحالي؟" (Mostafa, 11 Nov); English and Hebrew ask the same.

### Onboarding, first question (11 Nov 2026, Mostafa: "your career goal")
| Key | ar | en | he |
|---|---|---|---|
| `onboarding.json` `goals.t` | ما هدفك المهني الحالي؟ | What is your current career goal? | מה המטרה המקצועית שלך כרגע? |

Was "ما الذي تبحث/ين عنه الآن؟" / "What are you looking for right now?" / "מה את/ה מחפש/ת עכשיו?". The answer options are unchanged.

## Handoff gap fixes, 11 Nov 2026

Small gaps found by comparing the handoff with the build. Notes for the reviewers:
- `public-site` `application.errors.member` is new: a member who applies again was told an application is under review. The sentence is followed by a link that uses the existing `login.title`. To confirm: the English says "sign in" next to the link label "Log in", and the Hebrew uses מייל where the neighbouring errors use אימייל.
- Existing strings shown in new places, text unchanged: `login.pendingTitle` and `login.pendingBody` now also answer an applicant who tries to sign in while the application is pending (before: the not-found text); `members.pendingChat` is the pill on a member profile after a chat request (handoff screen `08-member-profile`); `companies.add` is the action on an empty company search; `admin.newEvent` is on the admin overview.
- `admin` `content.urlHint`: the last sentence ("File uploads come in a later milestone.") is removed in all three languages, nothing added.
- `admin` `notifications.aiHintAnthropic` is the handoff's own hint for the Anthropic API (shown while Mashbakni is off and runs on that provider, D41); English and Hebrew verbatim; the Arabic uses the neutral "يلزم إضافة" of the other hints since PR #1 (the handoff has "أضف"). `notifications.aiHint` (Vertex) is unchanged.

### public-site.json (1 new)

| key | ar | en | he |
|---|---|---|---|
| application.errors.member | هذا البريد الإلكتروني مرتبط بعضوية قائمة في مشبك. يمكنك تسجيل الدخول مباشرة. | This email already belongs to a Mashbak member. You can sign in directly. | כתובת המייל הזו כבר שייכת לחבר/ה במשבק. אפשר להיכנס ישירות. |

### member-opportunities.json (1 new)

| key | ar | en | he |
|---|---|---|---|
| profile.photoRemove | إزالة الصورة | Remove photo | הסרת התמונה |

### member-area.json (1 new)

| key | ar | en | he |
|---|---|---|---|
| jobs.more | عرض المزيد | Show more | הצגת עוד |

`jobs.more` is the link under the jobs list and the members directory when more than 300 rows exist.

### admin.json (1 new, 1 changed)

| key | ar | en | he |
|---|---|---|---|
| content.urlHint (changed) | مسار في الموقع مثل /media/... أو رابط يبدأ بـ https://. | A site path such as /media/... or an address starting with https://. | נתיב באתר כמו /media/... או כתובת שמתחילה ב-https://. |
| notifications.aiHintAnthropic (new) | يلزم إضافة ANTHROPIC_API_KEY في Cloud Run. | Add ANTHROPIC_API_KEY in Cloud Run. | הוסיפו ANTHROPIC_API_KEY ב-Cloud Run. |

## Privacy policy, service providers (11 Nov 2026, Mashbakni runs on the Anthropic API, D41)

The provider list said Mashbakni runs "through Vertex AI (Claude by Anthropic)" on Google Cloud. It runs on the Anthropic API, so Google Cloud keeps hosting, database and files, and Anthropic gets its own line. `lastUpdated` stays 2026-11-11.

| `site-pages.json` policy, service providers | ar | en | he |
|---|---|---|---|
| First line (changed) | Google Cloud في منطقة europe-west1 (بلجيكا): استضافة المنصة وقاعدة البيانات والملفات | Google Cloud in europe-west1 (Belgium): hosting, database and files | Google Cloud באזור europe-west1 (בלגיה): אירוח, מסד נתונים וקבצים |
| Second line (new) | Anthropic (نموذج Claude): تشغيل مشبكني | Anthropic (Claude model): running Mashbakni | Anthropic (מודל Claude): הפעלת משבקני |

For the legal approver: unlike Vertex in europe-west1, the Anthropic API is not tied to a European region, so the policy may need to say where Mashbakni's requests are processed.

## Richer member profile, 12 Nov 2026 (branch `product/richer-member-profile`, asked for by Mostafa)

Mostafa on 11 Nov: another member's profile "feels very dull", with very little information. The member page now also shows the sector, member since, what can be asked of the member, what the two members have in common, open jobs at the member's company, the member's open asks and offers, and a line when there is no introduction yet. The welcome page asks for one sentence about the member, saved as the profile introduction.

For the privacy policy's "Sharing" paragraph: the member page now displays the sector and the month and year the member joined, next to what it already showed. Both were already readable by members (search by sector, the member view); nothing else new is shown.

### guidance.json, `profile` (15 new)

| key | ar | en | he |
|---|---|---|---|
| profile.since | عضوية منذ {date} | Member since {date} | בקהילה מאז {date} |
| profile.openTo | يمكن طلب | You can ask for | אפשר לבקש |
| profile.openChat | دردشة 20 دقيقة | A 20-minute chat | שיחה של 20 דקות |
| profile.openReferral | توصية في الشركة | A referral at their company | המלצה בחברה |
| profile.openMentoring | إرشاد مهني | Mentoring | חניכה מקצועית |
| profile.common | ما يجمعكما | What you have in common | המשותף ביניכם |
| profile.sameCompany | الشركة نفسها | The same company | אותה חברה |
| profile.sameCity | المدينة نفسها: {x} | The same city: {x} | אותה עיר: {x} |
| profile.sameSector | المجال نفسه: {x} | The same field: {x} | אותו תחום: {x} |
| profile.sharedInterests | اهتمامات مشتركة: {x} | Shared interests: {x} | תחומי עניין משותפים: {x} |
| profile.noBio | لم تُضَف نبذة إلى ملف {name} بعد. دردشة قصيرة طريقة جيدة للتعارف. | {name} has not added an introduction yet. A short chat is a good way to get to know each other. | עדיין אין היכרות קצרה בפרופיל של {name}. שיחה קצרה היא דרך טובה להכיר. |
| profile.jobsAt | وظائف مفتوحة في {company} | Open jobs at {company} | משרות פתוחות ב-{company} |
| profile.jobsHint | {name} من فريق الشركة. يمكن طلب توصية من صفحة الوظيفة. | {name} works there. You can ask for a referral from the job page. | {name} בצוות החברה. אפשר לבקש המלצה מעמוד המשרה. |
| profile.allJobs | كل وظائف {company} | All jobs at {company} | כל המשרות ב-{company} |
| profile.asks | طلبات وعروض {name} | Asks and offers from {name} | בקשות והצעות של {name} |

`openTo` is the heading over the three chips (`openChat`, `openReferral`, `openMentoring`); it is worded without a gendered form in Arabic and Hebrew. `{x}`, `{name}`, `{company}` and `{date}` are filled in by the page.

### onboarding.json (3 new, 1 changed)

| key | ar | en | he |
|---|---|---|---|
| sub (changed: three questions became four) | أربعة أسئلة قصيرة تساعد مشبكني على اقتراح الأشخاص والفرص والفعاليات الأنسب لك. يمكن تعديل الإجابات لاحقًا من الملف الشخصي. | Four short questions help Mashbakni suggest the people, opportunities and events that fit you best. You can change your answers later in your profile. | ארבע שאלות קצרות עוזרות למשבקני להציע את האנשים, ההזדמנויות והאירועים המתאימים לך ביותר. אפשר לשנות את התשובות בהמשך בפרופיל. |
| about.t (new) | جملة واحدة عنك | One sentence about you | משפט אחד עליך |
| about.hint (new) | تظهر للأعضاء في ملفك، ليعرفوا مع من يتحدثون. | Members see it on your profile, so they know who they are talking to. | חברות וחברי הקהילה רואים אותו בפרופיל שלך, כדי לדעת עם מי מדברים. |
| about.ph (new) | مثال: أقود فريق بيانات في شركة تقنية مالية وأحب مساعدة المهندسين في الانتقال إلى الإدارة. | Example: I lead a data team at a fintech company and enjoy helping engineers move into management. | לדוגמה: אני מוביל/ה צוות דאטה בחברת פינטק ואוהב/ת לעזור למהנדסים לעבור לניהול. |

`about.hint` tells the member that other members see the sentence, because it is the profile introduction.


### Who sees what, 12 Nov 2026 (same branch; answers Mohammad's privacy points of 11 Nov)

Welcome page: each question now says who sees the answer. Questions 1 (career goal) and 3 (what I can help with) are shown on the profile; question 2 (challenges) is not shown to members.

| key | ar | en | he |
|---|---|---|---|
| onboarding seen (new) | يظهر للأعضاء في ملفك. | Members see this on your profile. | מוצג לחברות ולחברי הקהילה בפרופיל שלך. |
| onboarding unseen (new) | لا يظهر للأعضاء الآخرين. | Other members do not see this. | לא מוצג לשאר חברות וחברי הקהילה. |

Privacy policy, section 3 "Sharing" (changed, **needs legal sign-off**): the old text said members see only the name, job title and company, and that the photo is visible only to insiders asked for a referral. The paragraph now lists what every approved member sees, taken from the member view in the database (name, photo, job title, company, city, field, years of experience, month joined, LinkedIn, introduction, goals, interests, help offers, plus the member's asks and offers), says that the email address and date of birth are not shown, and keeps the sentences about the phone number, the CV, the default picture and selling data. `lastUpdated` is 2026-11-12.

| lang | new paragraph |
|---|---|
| ar | يرى الأعضاء المعتمدون ملفك: الاسم والصورة، المسمّى الوظيفي، الشركة، المدينة، مجال العمل، سنوات الخبرة وشهر الانضمام، ورابط لينكدإن، وما يُضاف إلى الملف اختياريًا: النبذة، الأهداف المهنية، الاهتمامات وما يمكنك المساعدة فيه. ويرون أيضًا الطلبات والعروض المنشورة باسمك. بريدك الإلكتروني وتاريخ ميلادك لا يظهران للأعضاء. يظهر رقم هاتفك فقط لمن قبلت طلب تواصله، ويمكنك إيقاف ذلك من إعدادات الحساب. سيرتك الذاتية يراها فقط الأعضاء من داخل الشركات الذين تطلب منهم توصية، وفريق إدارة مشبك. في حال عدم رفع صورة شخصية، يرى الأعضاء صورة افتراضية تطابق الجنس المذكور في طلب الانضمام. لا نبيع بياناتك ولا نشاركها لأغراض تسويقية، ونكشفها فقط عند طلب قانوني. |
| en | Approved members see your profile: your name and photo, job title, company, city, field, years of experience and the month you joined, your LinkedIn link, and what you add yourself: your introduction, career goals, interests and what you can help with. They also see the asks and offers you post. Your email address and date of birth are not shown to members. Your phone number is shown only to members whose connection request you accepted; you can turn this off in your account settings. Your CV is visible only to the insiders you ask for a referral and to the Mashbak admin team. If you have not uploaded a profile photo, members see a default picture that matches the gender you gave in your application. We never sell your data or share it for marketing, and we disclose it only when required by law. |
| he | חברים מאושרים רואים את הפרופיל שלכם: שם ותמונה, תפקיד, חברה, עיר, תחום, שנות ניסיון וחודש ההצטרפות, קישור ללינקדאין, ומה שהוספתם בעצמכם: היכרות קצרה, מטרות מקצועיות, תחומי עניין ובמה אפשר לקבל מכם עזרה. הם רואים גם את הבקשות וההצעות שפרסמתם. כתובת האימייל ותאריך הלידה אינם מוצגים לחברים. מספר הטלפון מוצג רק למי שאישרתם את בקשת הקשר שלו, ואפשר לכבות זאת בהגדרות החשבון. קורות החיים גלויים רק לחברים מתוך החברות שמהם ביקשתם המלצה ולצוות הניהול של משבק. אם לא העליתם תמונת פרופיל, החברים רואים תמונת ברירת מחדל התואמת את המגדר שציינתם בבקשת ההצטרפות. איננו מוכרים מידע ואיננו משתפים אותו לשיווק, ואנחנו מוסרים אותו רק לפי דרישת חוק. |

## Recommendations, onboarding pop-up and tour, jobs, landing page, 12 Nov 2026 (branch `product/recommendations-onboarding`, asked for by Mostafa)

What changed, in short: jobs, people, events and asks on the member home are suggested from the member's profile, each with its reason; the jobs page opens with "Recommended for you"; onboarding is a pop-up that cannot be closed, one question per step, followed by a short tour led by Mashbakni; the landing page says what Mashbak is right under the hero and shows "Member login" in the bar on phones; the CV is an uploaded PDF only; the profile photo is cropped by the member before upload; the event form is written in one language and takes an uploaded photo; company names show as the company's own name; weapons companies are not listed.

Not from message files (set in code, as before): the header button "دخول الأعضاء" / "Member login" / "כניסה לקהילה" (was "دخول" / "Log in" / "כניסה", shown only from tablet width).

| file | key | | ar | en | he |
|---|---|---|---|---|---|
| guidance | rec.jobsTitle | new | وظائف تناسب ملفك | Jobs that fit your profile | משרות שמתאימות לפרופיל שלך |
| guidance | rec.peopleTitle | new | أشخاص يناسبون ملفك | People for you | אנשים שמתאימים לפרופיל שלך |
| guidance | rec.eventsTitle | new | فعاليات تناسبك | Events for you | אירועים בשבילך |
| guidance | rec.forYou | new | مقترحة لك | Recommended for you | מומלץ עבורך |
| guidance | rec.forYouSub | new | بحسب ملفك: الدور، المجال، الاهتمامات والمدينة. | Based on your profile: your role, field, interests and city. | לפי הפרופיל שלך: תפקיד, תחום, תחומי עניין ועיר. |
| guidance | rec.why.role | new | قريبة من دورك الحالي | Close to your role | קרוב לתפקיד שלך |
| guidance | rec.why.interest | new | تطابق اهتمامك بـ {x} | Matches your interest in {x} | מתאים לעניין שלך ב-{x} |
| guidance | rec.why.city | new | في مدينتك | In your city | בעיר שלך |
| guidance | rec.why.pHelp | new | يمكن المساعدة في: {x} | Can help with: {x} | אפשר לקבל עזרה ב: {x} |
| guidance | rec.why.pFollow | new | من فريق {x}، ضمن الشركات المتابَعة | At {x}, a company you follow | מ-{x}, חברה במעקב שלך |
| guidance | rec.why.pLead | new | دور قيادي قريب من هدفك | A leadership role, close to your goal | תפקיד הובלה, קרוב למטרה שלך |
| guidance | rec.why.pMentor | new | إرشاد مهني متاح | Open to mentoring | אפשר לבקש חניכה |
| guidance | rec.why.pInterest | new | اهتمام مشترك: {x} | Shared interest: {x} | עניין משותף: {x} |
| guidance | rec.why.eGoal | new | تناسب هدفك الإداري | Fits your management goal | מתאים למטרה הניהולית שלך |
| guidance | rec.why.eNeed | new | قريبة مما تعمل عليه الآن | Close to what you are working on now | קרוב למה שמעסיק אותך עכשיו |
| guidance | rec.why.aHelp | new | قد يكون بإمكانك المساعدة | You may be able to help | אולי אפשר לעזור כאן |
| guidance | rec.why.aNeed | new | قريب من هدفك | Close to what you are looking for | קרוב למה שמעניין אותך |
| guidance | rec.blocked | new | هذه الشركة غير مدرجة في مشبك. | Mashbak does not list this company. | החברה הזו אינה מופיעה במשבק. |
| guidance | cv.uploadFirst | new | لإرفاق السيرة الذاتية، يُرجى رفعها كملف PDF في الملف الشخصي أولًا. | To attach a CV, upload it as a PDF in your profile first. | כדי לצרף קורות חיים, יש להעלות אותם כקובץ PDF בפרופיל קודם. |
| guidance | cv.open | new | فتح ملفي الشخصي | Open my profile | לפרופיל שלי |
| guidance | photo.title | new | ضبط الصورة | Position your photo | מיקום התמונה |
| guidance | photo.hint | new | يمكن سحب الصورة لتحريكها واستخدام الشريط للتكبير. ما يظهر داخل الدائرة هو ما يراه الأعضاء. | Drag to move the photo and use the slider to zoom. The circle is what members will see. | אפשר לגרור את התמונה כדי להזיז ולהשתמש בפס כדי להגדיל. מה שבתוך העיגול הוא מה שיראו בקהילה. |
| guidance | photo.zoom | new | تكبير | Zoom | הגדלה |
| guidance | photo.save | new | حفظ الصورة | Save photo | שמירת התמונה |
| guidance | photo.cancel | new | إلغاء | Cancel | ביטול |
| guidance | eventForm.hint | new | يُكتب الاسم والوصف والمكان مرة واحدة، باللغة المختارة. يظهر للأعضاء ما يُكتب هنا تمامًا. | Write the name, the description and the place once, in the language you choose. Members see exactly what you write. | כותבים את השם, התיאור והמקום פעם אחת, בשפה שבוחרים. חברות וחברי הקהילה רואים בדיוק את מה שנכתב. |
| guidance | eventForm.title | new | اسم الفعالية | Event name | שם האירוע |
| guidance | eventForm.description | new | الوصف | Description | תיאור |
| guidance | eventForm.location | new | المكان | Place | מקום |
| guidance | eventForm.removePhoto | new | إزالة الصورة | Remove photo | הסרת התמונה |
| onboarding | wizard.step | new | السؤال {n} من {total} | Question {n} of {total} | שאלה {n} מתוך {total} |
| onboarding | wizard.next | new | التالي | Next | הבא |
| onboarding | wizard.back | new | السابق | Back | חזרה |
| onboarding | wizard.finish | new | إنهاء | Finish | סיום |
| onboarding | wizard.needChoice | new | يُرجى اختيار إجابة واحدة على الأقل للمتابعة. | Choose at least one answer to continue. | יש לבחור לפחות תשובה אחת כדי להמשיך. |
| onboarding | wizard.needText | new | يُرجى كتابة بضع كلمات للمتابعة. | Write a few words to continue. | יש לכתוב כמה מילים כדי להמשיך. |
| onboarding | wizard.incomplete | new | يُرجى الإجابة عن الأسئلة الأربعة للمتابعة. | Please answer all four questions to continue. | יש לענות על ארבע השאלות כדי להמשיך. |
| onboarding | tour.title | new | جولة سريعة | A quick look around | סיור קצר |
| onboarding | tour.skip | new | تخطّي الجولة | Skip the tour | דילוג על הסיור |
| onboarding | tour.done | new | لنبدأ | Start | מתחילים |
| onboarding | tour.step | new | {n} من {total} | {n} of {total} | {n} מתוך {total} |
| onboarding | tour.slides.0.t | new | مرحبًا {name}، أنا مشبكني | Hi {name}, I'm Mashbakni | היי {name}, אני משבקני |
| onboarding | tour.slides.0.p | new | أنا المساعد المهني في مشبك. سأعرّفك على المكان في أقل من دقيقة. | I am your career assistant in Mashbak. Let me show you around. It takes less than a minute. | אני העוזר המקצועי של משבק. אראה לך את המקום בפחות מדקה. |
| onboarding | tour.slides.1.t | new | الرئيسية | Home | בית |
| onboarding | tour.slides.1.p | new | هذه الصفحة الرئيسية. هنا أعرض لك الوظائف والأشخاص والفعاليات التي تناسب ملفك. | This is Home. Here I show you the jobs, people and events that fit your profile. | זה דף הבית. כאן אני מציג לך משרות, אנשים ואירועים שמתאימים לפרופיל שלך. |
| onboarding | tour.slides.2.t | new | الفرص | Opportunities | הזדמנויות |
| onboarding | tour.slides.2.p | new | هنا الوظائف المفتوحة والشركات. من صفحة الوظيفة يمكن طلب توصية من عضو يعمل في الشركة، وأساعدك في كتابة الطلب. | Here are the open jobs and the companies. On a job page you can ask a member who works there for a referral, and I can help you write the request. | כאן המשרות הפתוחות והחברות. מעמוד המשרה אפשר לבקש המלצה ממי שעובד/ת בחברה, ואני אעזור לנסח את הבקשה. |
| onboarding | tour.slides.3.t | new | المجتمع | Community | קהילה |
| onboarding | tour.slides.3.p | new | هنا أعضاء للتعرّف عليهم وفعاليات للتسجيل. طلب دردشة 20 دقيقة يبدأ من ملف العضو. | Here you find members to meet and events to join. A 20-minute chat starts from a member's profile. | כאן אנשים להכיר ואירועים להירשם אליהם. בקשה לשיחה של 20 דקות מתחילה מהפרופיל. |
| onboarding | tour.slides.4.t | new | النشاط | Activity | פעילות |
| onboarding | tour.slides.4.p | new | هنا الطلبات المرسلة، والطلبات التي تنتظر ردّك. | Here are the requests you sent, and the ones waiting for your answer. | כאן הבקשות ששלחת, והבקשות שמחכות לתשובה שלך. |
| onboarding | tour.slides.5.t | new | أنا هنا دائمًا | I am always here | אני תמיד כאן |
| onboarding | tour.slides.5.p | new | زرّي موجود في كل صفحة. يمكن سؤالي مع من يُستحسن التواصل، أي وظيفة تناسبك، أو طلب المساعدة في كتابة رسالة. | My button is on every page. Ask me who to talk to, which job fits you, or for help writing a message. | הכפתור שלי נמצא בכל עמוד. אפשר לשאול אותי עם מי כדאי לדבר, איזו משרה מתאימה, או לבקש עזרה בניסוח הודעה. |
| landing-page | hero.sub | changed | مشبك مجتمع للمهنيين والمهنيات العرب من مختلف المجالات، من كو-إمباكت. يلتقي الأعضاء في فعاليات وبرامج، ويساعد بعضهم بعضًا في الوصول إلى الوظائف عبر توصيات من داخل الشركات، ويتقدمون معًا نحو الإدارة والقيادة. | Mashbak is a community of Arab professionals from every field, by Co-Impact. Members meet at events and programs, help each other reach jobs through referrals from inside companies, and grow together toward management and leadership. | משבק היא קהילה של אנשי ונשות מקצוע ערבים מכל התחומים, מבית קו-אימפקט. בקהילה נפגשים באירועים ובתוכניות, עוזרים זה לזה להגיע למשרות דרך המלצות מתוך החברות, ומתקדמים יחד לתפקידי ניהול והובלה. |
| landing-page | what.title | new | مشبك في دقيقة | Mashbak in a minute | משבק בדקה |
| landing-page | what.who.t | new | لمن؟ | Who it is for | למי זה מיועד? |
| landing-page | what.who.d | new | للمهنيين والمهنيات العرب من مستويات متوسطة إلى متقدمة، من تخصصات وصناعات مختلفة. | Arab professionals at mid to senior levels, from every field and industry. | אנשי ונשות מקצוע ערבים בדרגים בינוניים עד בכירים, מתחומים ותעשיות מגוונים. |
| landing-page | what.do.t | new | ماذا يفعل الأعضاء؟ | What members do | מה עושים בקהילה? |
| landing-page | what.do.d | new | لقاءات في فعاليات وبرامج، طلب توصية من زميل أو زميلة داخل الشركة، وتبادل النصائح المهنية. | Meet at events and programs, ask a colleague inside a company for a referral, and share career advice. | נפגשים באירועים ובתוכניות, מבקשים המלצה מעמית או עמיתה בתוך החברה, ומשתפים עצות מקצועיות. |
| landing-page | what.by.t | new | من يقف خلفه؟ | Who is behind it | מי עומד מאחורי משבק? |
| landing-page | what.by.d | new | كو-إمباكت، الشراكة لتعزيز العمل في المجتمع العربي، والتي تعمل منذ 2013 مع شركات القطاع الخاص. | Co-Impact, which has worked with private-sector companies since 2013 to advance Arab employment. | קו-אימפקט, הפועלת מאז 2013 עם חברות במגזר הפרטי לקידום תעסוקה בחברה הערבית. |
| landing-page | what.cost.t | new | ما التكلفة؟ | What it costs | כמה זה עולה? |
| landing-page | what.cost.d | new | لا شيء. لا توجد رسوم عضوية. الانضمام عبر طلب يراجعه فريق مشبك. | Nothing. There are no membership fees. You join by applying, and the Mashbak team reviews every application. | כלום. אין דמי חבר. מצטרפים בהגשת בקשה, וצוות משבק בודק כל בקשה. |
| member-area | home.stepCv | changed | رفع سيرتك الذاتية | Upload your CV | העלאת קורות חיים |

Notes for the reviewers:
- `{x}`, `{n}`, `{total}` and `{name}` are filled in by the page.
- The tour is spoken by Mashbakni in the first person; Mashbakni is masculine in Arabic and Hebrew, as in the existing copy.
- The "Mashbak in a minute" answers reuse the FAQ's facts (who can apply, Co-Impact since 2013, no membership fees).
- `landing-page hero.sub` is now a plain definition of Mashbak for a first-time visitor.
- No longer shown: `onboarding skip` ("Later"), the CV link labels (`member-area job.cv`, `profile.cv`, `member-opportunities referral.cvLink`), the event form's per-language labels, `admin uploads.coverAfterSave`.


Community order, 13 Nov 2026 (Mostafa): in the member area the Community button opens on Members, and the tabs run Members, Events, Asks and offers (from 10 to 12 Nov events came first). No new strings.


## UX review, first batch, 13 Nov 2026 (Mostafa: "start working on all 38 recommendations")

From the new-member experience review of 13 Nov 2026 (items 1, 2, 3, 4, 11, 16 to 21 and 23).

| File | Key | Change | Arabic | English | Hebrew |
|---|---|---|---|---|---|
| guidance | rec.firstReply | new | أول رد قد يكون منك | The first reply could be yours | התגובה הראשונה יכולה להיות שלך |
| counts | registered.one | new | تسجيل واحد | 1 registered | הרשמה אחת |
| counts | registered.two | new | تسجيلان | {n} registered | {n} הרשמות |
| counts | registered.few | new | {n} تسجيلات | {n} registered | {n} הרשמות |
| counts | registered.many | new | {n} تسجيلًا | {n} registered | {n} הרשמות |
| counts | registered.other | new | {n} تسجيل | {n} registered | {n} הרשמות |

Notes for the reviewers:
- `rec.firstReply` shows on the home page under a post with no replies that the member may be able to answer. It replaces "No replies yet", which no longer shows on post rows (`counts reply.zero` is unused there now).
- `counts registered` shows on an event from 5 registrations when more than 10 seats remain ("40 registered"). "N seats left" (`counts seat`) now shows only when 10 or fewer remain. With fewer than 5 registrations and many seats, the event says nothing about seats. It counts registrations, so it needs no gendered form.
- "Jobs that fit your profile" (`guidance rec.jobsTitle`) shows only when a job matches the member's role, a stated interest or a followed company; otherwise the block keeps the plain title "Jobs".
- "A management role that fits your goal" and "fits your management goal" show only to a member who chose management as a goal or named the first management role as the challenge.


## UX review, second batch, 13 Nov 2026

From the new-member experience review (items 7, 8, 9, 12, 13, 14, 15, 18, 22, 24, 25, 29).

| File | Key | Change | Arabic | English | Hebrew |
|---|---|---|---|---|---|
| guidance | next.askTitle | new | سؤال مشبكني | Ask Mashbakni | לשאול את משבקני |
| guidance | next.askSub | new | اختيار سؤال، أو كتابة سؤالك بكلماتك. | Pick a question, or write your own. | לבחור שאלה, או לכתוב שאלה משלך. |
| guidance | next.askOwn | new | سؤال آخر | Another question | שאלה אחרת |
| guidance | next.newest | new | أحدث الوظائف | Newest jobs | המשרות החדשות |
| guidance | next.noFit | new | لا توجد حاليًا وظائف مفتوحة في مجالك. يمكن متابعة شركة ليصلك الجديد، أو سؤال مشبكني عن أشخاص من مجالك. | There are no open jobs in your field right now. Follow a company to hear about new ones, or ask Mashbakni about people in your field. | כרגע אין משרות פתוחות בתחום שלך. אפשר לעקוב אחרי חברה כדי לקבל עדכונים, או לשאול את משבקני על אנשים מהתחום שלך. |
| guidance | next.follow | new | متابعة شركة | Follow a company | מעקב אחרי חברה |
| guidance | next.giversTitle | new | أعضاء قد تفيدهم خبرتك | Members your experience could help | חברות וחברים שהניסיון שלך יכול לעזור להם |
| guidance | next.giversSub | new | بحسب أهدافهم المعلنة وما يمكنك تقديمه. | Based on the goals they shared and what you offer. | לפי המטרות ששיתפו ולפי מה שאפשר להיעזר בך. |
| guidance | next.noEvents | new | لا فعاليات مجدولة الآن. ما الموضوع الذي يهمّك في اللقاء القادم؟ | No events scheduled right now. What topic would you like for the next one? | אין כרגע אירועים מתוכננים. איזה נושא מעניין אותך למפגש הבא? |
| guidance | next.lastEvent | new | آخر فعالية | Last event | האירוע האחרון |
| guidance | next.topicThanks | new | شكرًا، وصل اختيارك لفريق مشبك. | Thank you, the Mashbak team has your choice. | תודה, הבחירה שלך הגיעה לצוות משבק. |
| guidance | next.farEvent | new | ليست في مجالك أو بعيدة عنك؟ دردشة 20 دقيقة مع عضو أو عضوة تكون بداية جيدة. | Not your field, or too far? A 20-minute chat with a member is a good first step. | לא בתחום שלך או רחוק ממך? שיחה של 20 דקות עם חבר או חברה היא צעד ראשון טוב. |
| guidance | next.farEventCta | new | أعضاء متاحون للدردشة | Members open to a chat | פתוחים לשיחה |
| guidance | next.starters | new | اقتراحات للبدء | Ideas to start with | רעיונות להתחלה |
| guidance | next.starterAsk | new | {x}: من يمكنه المساعدة؟ | {x}: who can help? | {x}: מי יכול/ה לעזור? |
| guidance | next.starterOffer | new | أستطيع المساعدة في: {x} | I can help with: {x} | אפשר לפנות אליי בנושא: {x} |
| guidance | next.topicsAdmin | new | المواضيع التي اختارها الأعضاء للفعالية القادمة | Topics members chose for the next event | נושאים שחברות וחברים בחרו לאירוע הבא |
| guidance | next.askGoal.0 | new | أي وظائف مفتوحة تناسبني، ومن يمكنه أن يوصي بي؟ | Which open jobs fit me, and who can refer me? | אילו משרות פתוחות מתאימות לי, ומי יכול להמליץ עליי? |
| guidance | next.askGoal.1 | new | كيف أستعد لأول دور إداري، ومن هنا مرّ بهذه الخطوة؟ | How do I prepare for my first management role, and who here has made that step? | איך להתכונן לתפקיד ניהולי ראשון, ומי כאן עשה את הצעד הזה? |
| guidance | next.askGoal.2 | new | أغيّر مجالي. من هنا قام بانتقال مشابه؟ | I am changing field. Who here made a similar move? | אני מחליף/ה תחום. מי כאן עשה מעבר דומה? |
| guidance | next.askGoal.3 | new | من في مجالي يستحق التعرّف عليه أولًا؟ | Who in my field should I meet first? | את מי בתחום שלי כדאי להכיר קודם? |
| guidance | next.askGoal.4 | new | من هنا يمكن أن يكون مرشدًا أو مرشدة لي؟ | Who here could mentor me? | מי כאן יכול/ה להיות מנטור/ית שלי? |
| guidance | next.askGoal.5 | new | من هنا قد يستفيد من خبرتي الآن؟ | Who here could use my experience right now? | למי כאן הניסיון שלי יכול לעזור עכשיו? |
| guidance | next.askChallenge.0 | new | كيف أحصل على مقابلات عمل أكثر؟ | How do I get more job interviews? | איך להגיע ליותר ראיונות עבודה? |
| guidance | next.askChallenge.1 | new | من يعمل في الشركات التي أستهدفها؟ | Who works at the companies I am targeting? | מי עובד בחברות שאני מכוון/ת אליהן? |
| guidance | next.askChallenge.2 | new | كيف أستعد لمحادثة عن الراتب؟ | How do I prepare for a salary conversation? | איך להתכונן לשיחה על שכר? |
| guidance | next.askChallenge.3 | new | كيف أستعد لأول دور إداري، ومن هنا مرّ بهذه الخطوة؟ | How do I prepare for my first management role, and who here has made that step? | איך להתכונן לתפקיד ניהולי ראשון, ומי כאן עשה את הצעד הזה? |
| guidance | next.askChallenge.4 | new | كيف أصبح أكثر ثقة بالعبرية أو الإنجليزية في العمل؟ | How do I become more confident in Hebrew or English at work? | איך לחזק את הביטחון בעברית או באנגלית בעבודה? |
| guidance | next.askChallenge.5 | new | كيف أجعل سيرتي الذاتية أقوى؟ | How do I make my CV stronger? | איך לחזק את קורות החיים שלי? |
| guidance | next.askChallenge.6 | new | من في مجالي يستحق التعرّف عليه أولًا؟ | Who in my field should I meet first? | את מי בתחום שלי כדאי להכיר קודם? |
| guidance | next.askChallenge.7 | new | كيف أجد أشخاصًا مناسبين لفريقي؟ | How do I find the right people for my team? | איך למצוא את האנשים הנכונים לצוות שלי? |
| guidance | next.askChallenge.8 | new | من في مجالي يستحق التعرّف عليه أولًا؟ | Who in my field should I meet first? | את מי בתחום שלי כדאי להכיר קודם? |
| guidance | next.topics.0 | new | مقابلات العمل والسيرة الذاتية | Job interviews and CVs | ראיונות עבודה וקורות חיים |
| guidance | next.topics.1 | new | الطريق إلى الإدارة | The way into management | הדרך לניהול |
| guidance | next.topics.2 | new | التعرّف على أعضاء من شركات أخرى | Meeting members from other companies | היכרות עם חברות וחברים מחברות אחרות |
| guidance | rec.why.gGoal | new | الهدف: {x} | Goal: {x} | המטרה: {x} |
| onboarding | challenges.options.6 | new | إيجاد وقت للتواصل المهني | Finding time for networking | למצוא זמן לנטוורקינג |
| onboarding | challenges.options.7 | new | توظيف أشخاص مناسبين لفريقي | Hiring the right people for my team | לגייס את האנשים הנכונים לצוות שלי |
| onboarding | challenges.options.8 | new | لا تحدٍّ محدد الآن | Nothing specific right now | אין אתגר מסוים כרגע |
| onboarding | help.options.5 | new | ليس بعد، أنا هنا لأتعلّم | Not yet, I'm here to learn | עדיין לא, באתי ללמוד |

Notes for the reviewers:
- "Ask Mashbakni" (`next.ask*`) sits near the top of the home page with two questions picked from the member's first goal and first challenge (`askGoal` and `askChallenge` follow the order of the onboarding options; the last three `askChallenge` lines belong to the new challenge options). Tapping one opens Mashbakni with the question in the box, not sent.
- `next.noFit` and `next.newest` replace the jobs block when no job fits the member; the two newest jobs follow.
- `next.giversTitle` leads the home page of a member whose only goal is helping others, or whose title is director, VP or above; such members no longer see "Your first step: one request". `rec.why.gGoal` quotes the goal the other member shared on their profile.
- `next.noEvents`, `next.topics` and `next.topicThanks` show when no event is scheduled; the member taps a topic, and admins see the counts on the events page (`next.topicsAdmin`). `next.lastEvent` labels the last event shown under it.
- `next.farEvent` shows under the only upcoming event when it does not suit the member (not online, not in their city, no reason).
- `next.starters`: when there are no posts to show, up to three ready posts from the member's own answers; `starterAsk` and `starterOffer` wrap the answer (`{x}`) and open the post form filled in.
- New onboarding options: three challenges for senior members and "Not yet, I'm here to learn" for help. "Nothing specific right now" and "Not yet" complete the question and are not saved, so the profile never says "I can help with: not yet".
- Mashbakni: told the page names in all three languages, never to write a page address as text, and it now sees the whole job list (a sample per company plus the jobs matching the member and the question).


## UX review, third batch, 13 Nov 2026

From the new-member experience review (items 10, 26, 27, 28, 30, 31, 36, 37, 38).

| File | Key | Change | Arabic | English | Hebrew |
|---|---|---|---|---|---|
| guidance | next.whatsNew | new | منذ زيارتك الأخيرة | Since your last visit | מאז הביקור האחרון |
| guidance | next.newMembersField | new | أعضاء جدد في مجالك: {n} | New members in your field: {n} | חברות וחברים חדשים בתחום שלך: {n} |
| guidance | next.newMembers | new | أعضاء جدد: {n} | New members: {n} | חברות וחברים חדשים: {n} |
| guidance | next.newJobs | new | وظائف جديدة تناسبك: {n} | New jobs that fit you: {n} | משרות חדשות שמתאימות לך: {n} |
| guidance | next.newPosts | new | منشورات جديدة: {n} | New posts: {n} | פוסטים חדשים: {n} |
| guidance | next.membersStarter | new | أبحث عن أعضاء من: {q} | Looking for members from: {q} | מחפשים חברות וחברים מ: {q} |
| guidance | next.membersStarterCta | new | نشر طلب في بدّي / بقدر | Post in Asks & offers | פרסום בבקשות והצעות |
| guidance | next.introTitle | new | تعارف هذا الأسبوع | This week's introduction | היכרות השבוע |
| guidance | next.introCta | new | طلب رسالة من مشبكني | Have Mashbakni draft a message | ניסוח הודעה עם משבקני |
| guidance | next.introAsk | new | اكتب لي رسالة قصيرة لطلب دردشة 20 دقيقة مع {name}. | Write me a short message to ask {name} for a 20-minute chat. | כתוב לי הודעה קצרה כדי לבקש מ{name} שיחה של 20 דקות. |
| guidance | next.jobSearch.q | new | هل تهمّك عروض عمل جديدة؟ | Are you open to job offers? | יש לך עניין בהצעות עבודה? |
| guidance | next.jobSearch.hint | new | لا يراه الأعضاء الآخرون. يحدد ما يظهر أولًا في صفحتك الرئيسية. | Other members do not see this. It decides what your home page shows first. | חברות וחברים אחרים לא רואים את זה. זה קובע מה יופיע ראשון בעמוד הבית שלך. |
| guidance | next.jobSearch.options.0 | new | نعم | Yes | כן |
| guidance | next.jobSearch.options.1 | new | فقط إن كانت استثنائية | Only something exceptional | רק משהו יוצא דופן |
| guidance | next.jobSearch.options.2 | new | لا | No | לא |
| guidance | next.jobSearch.label | new | عروض العمل | Job offers | הצעות עבודה |
| guidance | next.openTo.label | new | يمكن التواصل بشأن | Open to | אפשר לפנות בנושא |
| guidance | next.openTo.form | new | يمكن التواصل معي بشأن | Members can contact me about | אפשר לפנות אליי בנושא |
| guidance | next.openTo.formHint | new | يظهر للأعضاء في ملفك. | Shown to members on your profile. | מוצג לחברות ולחברים בפרופיל שלך. |
| guidance | next.openTo.options.0 | new | إرشاد | Mentoring | חניכה |
| guidance | next.openTo.options.1 | new | توظيف لفريقي | Hiring for my team | גיוס לצוות שלי |
| guidance | next.openTo.options.2 | new | التحدث في فعاليات | Speaking at events | הרצאה באירועים |
| guidance | next.openTo.options.3 | new | عضوية مجالس إدارة | Board roles | חברות בדירקטוריונים |
| guidance | next.regions.north | new | الشمال | North | צפון |
| guidance | next.regions.centre | new | المركز | Centre | מרכז |
| guidance | next.regions.south | new | الجنوب | South | דרום |
| guidance | next.regions.jerusalem | new | القدس والمنطقة | Jerusalem area | ירושלים והסביבה |
| guidance | next.regions.near | new | قريبة مني أو أونلاين | Near me or online | קרוב אליי או אונליין |
| guidance | next.recap.label | new | ملخص الفعالية | Event recap | סיכום האירוע |
| guidance | next.recap.form | new | ملخص بعد الفعالية | Recap after the event | סיכום אחרי האירוע |
| guidance | next.recap.formHint | new | بضع جمل: ماذا حدث، ثلاث نقاط مفيدة، وكم شخصًا حضر. يظهر للأعضاء في صفحة الفعالية وفي الصفحة الرئيسية. | A few sentences: what happened, three useful points, how many came. Members see it on the event page and on the home page. | כמה משפטים: מה קרה, שלוש נקודות שימושיות, וכמה הגיעו. מוצג לחברות ולחברים בעמוד האירוע ובעמוד הבית. |
| guidance | next.groups.tab | new | المجموعات | Groups | קבוצות |
| guidance | next.groups.sub | new | مجموعات حسب المجال داخل مشبك، لكل منها أعضاؤها وفعالياتها ومنشوراتها. | Groups by field inside Mashbak, each with its members, events and posts. | קבוצות לפי תחום בתוך משבק, לכל אחת החברות והחברים, האירועים והפוסטים שלה. |
| guidance | next.groups.empty | new | لا مجموعات بعد. | No groups yet. | עדיין אין קבוצות. |
| guidance | next.groups.members | new | الأعضاء: {n} | Members: {n} | חברות וחברים: {n} |
| guidance | next.groups.join | new | انضمام إلى المجموعة | Join the group | הצטרפות לקבוצה |
| guidance | next.groups.leave | new | مغادرة المجموعة | Leave the group | יציאה מהקבוצה |
| guidance | next.groups.joined | new | ضمن أعضاء المجموعة | You are in this group | הצטרפת לקבוצה |
| guidance | next.groups.groupMembers | new | أعضاء المجموعة | Members of the group | חברות וחברי הקבוצה |
| guidance | next.groups.noMembers | new | لم ينضم أحد بعد. | Nobody has joined yet. | עדיין אף אחד לא הצטרף. |
| guidance | next.groups.events | new | فعاليات المجموعة | Group events | אירועי הקבוצה |
| guidance | next.groups.noEvents | new | لا فعاليات قادمة لهذه المجموعة الآن. | No upcoming events for this group right now. | כרגע אין אירועים קרובים לקבוצה הזו. |
| guidance | next.groups.posts | new | منشورات المجموعة | Group posts | פוסטים בקבוצה |
| guidance | next.groups.noPosts | new | لا منشورات في المجموعة بعد. | No posts in this group yet. | עדיין אין פוסטים בקבוצה. |
| guidance | next.groups.post | new | نشر في المجموعة | Post in the group | פרסום בקבוצה |
| guidance | next.groups.admin | new | مجموعة داخل المجتمع: تظهر للأعضاء في تبويب المجموعات | A group inside the community: members see it under Groups | קבוצה בתוך הקהילה: מוצגת לחברות ולחברים תחת קבוצות |
| notify-vars | digest.fitJobs | new | وظائف جديدة تناسب ملفك: | New jobs that fit your profile: | משרות חדשות שמתאימות לפרופיל שלך: |
| notify-vars | digest.person | new | شخص يستحق التعرّف عليه هذا الأسبوع: {p} | Someone worth meeting this week: {p} | מישהו ששווה להכיר השבוע: {p} |
| notify-vars | digest.post | new | منشور قد يكون بإمكانك الرد عليه: «{t}» | A post you may be able to answer: «{t}» | פוסט שאולי אפשר לעזור בו: «{t}» |

Notes for the reviewers:
- "Since your last visit" (`next.whatsNew` and the counts) shows under the greeting when something is new since the visit before this one (at least 30 minutes apart). The counts use a colon and a number, so no plural forms are needed.
- `next.jobSearch` asks once on the home page (three buttons) and stays in the profile form; other members never see it. "No" hides the jobs block on the home page and leaves out the jobs in the weekly email.
- `next.openTo` is a new choice in the profile form and a line on the member page ("Open to: Mentoring, Hiring for my team").
- `next.regions` are filter chips on the members list; `next.regions.near` filters the events list to online events and those in the member's region. The region comes from the city.
- `next.membersStarter` opens a ready "I need" post when a member search finds nobody; `{q}` is the search or the region.
- `next.recap` is a field on the admin form of an existing event; members see the recap on the past event page and under "Last event" on the home page.
- `next.groups` is the new Groups tab in Community: the programs an admin marks as groups (the accountants' forum and the high-tech club to start), each with join or leave, its events, its posts (posts carry the group's short name as a tag) and its members.
- `next.intro*`: one introduction a week on the home page, with a button that opens Mashbakni with the request to draft the chat message; Mashbakni's answer has the usual "Send to" button.
- `digest.fitJobs`, `digest.person` and `digest.post` are new lines in the weekly email: up to three new jobs that fit the profile, one person worth meeting (name and title) and one post the member may be able to answer (its title).

## UX review batch 4: mentors approved by an admin, survey after each event (13 Nov 2026)

| File | Key | Change | Arabic | English | Hebrew |
|---|---|---|---|---|---|
| guidance | next.mentor.request | new | أرغب في أن أكون مرشدًا أو مرشدة | I would like to be a mentor | אני רוצה להיות מנטור/ית |
| guidance | next.mentor.requestHint | new | يراجع فريق مشبك الطلب. بعد الموافقة تظهر صفة المرشد في ملفك. | The Mashbak team reviews the request. Once approved, your profile shows you as a mentor. | צוות משבק בודק את הבקשה. אחרי האישור הפרופיל שלך יציג אותך כמנטור/ית. |
| guidance | next.mentor.pending | new | طلب الانضمام إلى المرشدين والمرشدات قيد المراجعة. | Your request to be a mentor is being reviewed. | הבקשה שלך להיות מנטור/ית בבדיקה. |
| guidance | next.mentor.approved | new | ضمن مرشدي ومرشدات مشبك | Approved Mashbak mentor | מנטור/ית מאושר/ת במשבק |
| guidance | next.mentor.approvedHint | new | يمكن إيقاف ذلك في أي وقت. | You can turn this off at any time. | אפשר לבטל את זה בכל זמן. |
| guidance | next.mentor.adminTitle | new | طلبات الإرشاد | Mentor requests | בקשות מנטורינג |
| guidance | next.mentor.adminSub | new | أعضاء طلبوا الانضمام إلى المرشدين والمرشدات. صفة الإرشاد تظهر في الملف فقط بعد موافقة الإدارة. | Members who asked to be mentors. The mentor label shows only after an admin approves. | חברות וחברים שביקשו להיות מנטורים. תווית המנטור מוצגת רק אחרי אישור אדמין. |
| guidance | next.mentor.approve | new | موافقة | Approve | אישור |
| guidance | next.mentor.decline | new | رفض | Decline | דחייה |
| guidance | next.mentor.remove | new | إلغاء صفة المرشد | Remove mentor | הסרת תווית המנטור |
| guidance | next.mentor.none | new | لا طلبات جديدة. | No new requests. | אין בקשות חדשות. |
| guidance | next.survey.title | new | كيف كانت الفعالية؟ | How was the event? | איך היה האירוע? |
| guidance | next.survey.homeTitle | new | كيف كانت «{event}»؟ | How was "{event}"? | איך היה "{event}"? |
| guidance | next.survey.sub | new | ثلاثة أسئلة قصيرة تساعدنا في تحسين اللقاء القادم. | Three short questions help us make the next one better. | שלוש שאלות קצרות יעזרו לנו לשפר את המפגש הבא. |
| guidance | next.survey.low | new | غير مفيدة | Not useful | לא מועיל |
| guidance | next.survey.high | new | مفيدة جدًا | Very useful | מועיל מאוד |
| guidance | next.survey.useful | new | ما الأكثر فائدة؟ | What was most useful? | מה היה הכי מועיל? |
| guidance | next.survey.improve | new | ما الذي نغيّره في المرة القادمة؟ | What should we change next time? | מה כדאי לשנות בפעם הבאה? |
| guidance | next.survey.optional | new | اختياري | Optional | לא חובה |
| guidance | next.survey.send | new | إرسال | Send | שליחה |
| guidance | next.survey.thanks | new | شكرًا، وصل رأيك لفريق مشبك. | Thank you, the Mashbak team has your feedback. | תודה, צוות משבק קיבל את דעתך. |
| guidance | next.survey.more | new | شكرًا على التقييم. سؤالان اختياريان أدناه. | Thank you for the rating. Two optional questions below. | תודה על הדירוג. שתי שאלות רשות למטה. |
| guidance | next.survey.adminTitle | new | نتائج الاستبيان | Survey results | תוצאות הסקר |
| guidance | next.survey.adminSummary | new | إجابات: {n} · المعدّل: {avg} من 5 | Answers: {n} · Average: {avg} of 5 | תשובות: {n} · ממוצע: {avg} מתוך 5 |
| guidance | next.survey.adminNone | new | لا إجابات بعد. | No answers yet. | עדיין אין תשובות. |
| guidance | next.survey.adminUseful | new | الأكثر فائدة | Most useful | הכי מועיל |
| guidance | next.survey.adminImprove | new | للتحسين | To improve | לשיפור |
| guidance | next.openTo.options.0 (Mentoring) | removed | إرشاد | Mentoring | חניכה |
| templates | event_survey.subject | new | كيف كانت {event}؟ | How was {event}? | איך היה {event}? |
| templates | event_survey.body | new | أهلًا {name}،<br><br>شكرًا على مشاركتك في {event}. ثلاثة أسئلة قصيرة تساعدنا في تحسين اللقاء القادم، وتأخذ أقل من دقيقة. | Hi {name},<br><br>Thank you for joining {event}. Three short questions help us make the next one better, and take less than a minute. | שלום {name},<br><br>תודה שהשתתפת ב{event}. שלוש שאלות קצרות יעזרו לנו לשפר את המפגש הבא, ולוקחות פחות מדקה. |
| templates | event_survey.cta.label | new | مشاركة رأيي | Share my feedback | לשתף את דעתי |

Notes for the reviewers:
- Mentors (Mostafa, 13 Nov 2026): not every member can call themselves a mentor. In the profile a member asks ("I would like to be a mentor"); the request waits on the admin Members page (`next.mentor.adminTitle`) for approve or decline, and the mentor label shows only after approval. Members who had switched mentoring on before became requests. Anyone can still look for a mentor (the goal "Find a mentor" stays), but it no longer shows as a label on the member page.
- "Mentoring" left the "Open to" choices (`next.openTo`), so they are now three.
- Survey (`next.survey`): one to two hours after an event ends, members who registered or checked in get the `event_survey` message (email and in-app) and see a card on the home page for two weeks: a rating from 1 to 5, then two optional questions on the event page. Admins see the results, without names, in the new "Survey results" tab of the event.

## Home page: cost card out, program summaries in (13 Nov 2026)

| File | Key | Change | Arabic | English | Hebrew |
|---|---|---|---|---|---|
| landing-page | what.cost.t | removed | ما التكلفة؟ | What it costs | כמה זה עולה? |
| landing-page | what.cost.d | removed | لا شيء. لا توجد رسوم عضوية. الانضمام عبر طلب يراجعه فريق مشبك. | Nothing. There are no membership fees. You join by applying, and the Mashbak team reviews every application. | כלום. אין דמי חבר. מצטרפים בהגשת בקשה, וצוות משבק בודק כל בקשה. |

Notes for the reviewers:
- "Mashbak in a minute" now has three cards (who it is for, what members do, who is behind it). The FAQ still answers the cost question.
- The three programs on the home page now show each program's summary (one to three sentences) under its name. No new strings: the summaries are the programs' own, edited in Admin, Programs.

## Member experience review: new home page, navigation, three questions (13 Nov 2026)

Mostafa asked for a review of the member experience ("when I enter the main page I feel overwhelmed") and then for
all of its recommendations. The review and the home page mockups are Claude artifacts ("Mashbak member experience
review", "Mashbak new home page").

| File | Key | Change | Arabic | English | Hebrew |
|---|---|---|---|---|---|
| guidance | hub.firstDay | new | يومك الأول في مشبك | Your first day in Mashbak | היום הראשון שלך במשבק |
| guidance | hub.field | new | بحث عن شخص أو شركة | Search for a person or a company | חיפוש אדם או חברה |
| guidance | hub.next.moreWaiting | new | كل الطلبات التي تنتظر ردّك ({n}) | All requests waiting for your answer ({n}) | כל הבקשות שמחכות לתשובה שלך ({n}) |
| guidance | hub.next.answer | new | الرد على الطلب | Answer the request | מענה לבקשה |
| guidance | hub.next.event | new | فعاليتك القادمة | Your next event | האירוע הבא שלך |
| guidance | hub.next.ticket | new | عرض التذكرة | Show ticket | הצגת הכרטיס |
| guidance | hub.next.first | new | خطوتك الأولى: دردشة 20 دقيقة | Your first step: a 20-minute chat | הצעד הראשון: שיחה של 20 דקות |
| guidance | hub.next.chat | new | طلب دردشة مع {name} | Ask {name} for a chat | בקשת שיחה עם {name} |
| guidance | hub.next.other | new | اقتراح شخص آخر | Suggest someone else | הצעה אחרת |
| guidance | hub.next.give | new | خبرتك مطلوبة هذا الأسبوع | Your experience is needed this week | הניסיון שלך נחוץ השבוע |
| guidance | hub.week | new | هذا الأسبوع لك | This week for you | השבוע בשבילך |
| guidance | hub.kinds.person | new | تعارف | Introduction | היכרות |
| guidance | hub.kinds.event | new | فعالية | Event | אירוע |
| guidance | hub.kinds.community | new | المجتمع | Community | קהילה |
| guidance | hub.kinds.helpee | new | خبرتك تفيد هنا | Your experience helps here | הניסיון שלך יעזור כאן |
| guidance | hub.jobs | new | وظائف قد تهمّك | Jobs that may interest you | משרות שעשויות לעניין אותך |
| guidance | hub.allJobs | new | كل الوظائف | All jobs | כל המשרות |
| guidance | hub.answers | new (Account: opens the page where a member changes the onboarding answers) | أهدافي وإجاباتي | My goals and answers | המטרות והתשובות שלי |
| guidance | hub.stepBio | new | جملة واحدة عنك | One sentence about you | משפט אחד עליך |
| guidance | hub.noWaiting.t | new | لا أحد ينتظر ردّك الآن. | No one is waiting for your answer. | אף אחד לא מחכה לתשובה שלך כרגע. |
| guidance | hub.noWaiting.p | new | طلبات الدردشة والتوصية ستظهر هنا. | Chat and referral requests will show here. | בקשות לשיחה או להמלצה יופיעו כאן. |
| guidance | hub.mentors | new | مرشدون ومرشدات | Mentors | מנטוריות ומנטורים |
| guidance | hub.allMembers | new | كل الأعضاء | All members | כל החברות והחברים |
| guidance | hub.hints.members | new | هنا أعضاء مشبك. طلب دردشة 20 دقيقة يبدأ من ملف العضو. | These are the members of Mashbak. A 20-minute chat request starts from a member's page. | כאן חברות וחברי משבק. בקשה לשיחה של 20 דקות מתחילה מעמוד הפרופיל. |
| guidance | hub.hints.events | new | هنا فعاليات مشبك. حجز المقعد من صفحة الفعالية. | These are Mashbak events. Save your seat from the event page. | כאן האירועים של משבק. שמירת מקום מתבצעת מעמוד האירוע. |
| guidance | hub.hints.jobs | new | هنا الوظائف والشركات. من صفحة الوظيفة يمكن طلب توصية من عضو يعمل في الشركة. | These are jobs and companies. From a job page you can ask a member who works there for a referral. | כאן המשרות והחברות. מעמוד המשרה אפשר לבקש המלצה ממי שעובד בחברה. |
| guidance | hub.hints.activity | new | هنا الطلبات التي تنتظر ردّك، والطلبات التي أرسلتها. | These are the requests waiting for your answer and the ones you sent. | כאן הבקשות שמחכות לתשובה שלך והבקשות ששלחת. |
| guidance | hub.hints.ok | new | فهمت | Got it | הבנתי |
| guidance | next.introCta | changed (ar, en) | مسودة رسالة مع مشبكني | Draft a message with Mashbakni | ניסוח הודעה עם משבקני |
| member-area | asks.asks | changed | بدّي | Ask | בקשה |
| member-area | asks.offers | changed | بقدر | Offer | הצעה |
| member-area | asks.newAsk | changed | بدّي مساعدة | Ask for help | לבקש עזרה |
| member-area | asks.newOffer | changed | بقدر أساعد | Offer help | להציע עזרה |
| member-area | home.setup | changed | إكمال الملف | Finish your profile | השלמת הפרופיל |
| member-area | home.stepCompany | changed (he) | ربط ملفك بشركتك | Link your profile to your company | קישור הפרופיל לחברה שלך |
| member-area | home.stepHelp | changed (he) | مجالات يمكنك المساعدة فيها | Say what you can help with | במה אפשר להיעזר בך |
| onboarding | title | changed | ثلاثة أسئلة قصيرة | Three short questions | שלוש שאלות קצרות |
| onboarding | sub | changed | ثلاثة أسئلة قصيرة لنقترح لك الأشخاص والفعاليات الأنسب. يمكن تعديل الإجابات لاحقًا من الملف الشخصي. | Three short questions, so we can suggest the right people and events. You can change your answers later from your profile. | שלוש שאלות קצרות, כדי להציע לך את האנשים והאירועים המתאימים. אפשר לשנות את התשובות בהמשך מהפרופיל. |
| onboarding | wizard.incomplete | changed | يُرجى الإجابة عن الأسئلة الثلاثة للمتابعة. | Please answer the three questions to continue. | יש לענות על שלוש השאלות כדי להמשיך. |
| onboarding | saved | changed | شكرًا. صارت الاقتراحات أقرب إليك. | Thank you. The suggestions are now closer to you. | תודה. ההצעות קרובות אליך יותר עכשיו. |
| onboarding | jobs.q | new (moved from the home page card) | هل تهمّك عروض عمل جديدة؟ | Are you open to job offers? | יש לך עניין בהצעות עבודה? |
| onboarding | jobs.hint | new (moved from the home page card) | لا يراه الأعضاء الآخرون. | Other members do not see this. | חברות וחברים אחרים לא רואים את זה. |
| onboarding | jobs.options | new (moved from the home page card) | نعم / فقط إن كانت استثنائية / لا | Yes / Only something exceptional / No | כן / רק משהו יוצא דופן / לא |
| notify templates | weekly_digest.subject | changed | {name}، هذا الأسبوع لك في مشبك | {name}, this week for you on Mashbak | {name}, השבוע בשבילך במשבק |
| notify templates | request_waiting.subject | new | ما زال طلب {from} بانتظار ردّك | {from} is still waiting for your answer | {from} עדיין מחכה לתשובה שלך |
| notify templates | request_waiting.body | new | أهلًا {name}،<br><br>قبل أيام وصلك طلب من {from} على مشبك، وما زال بانتظار ردّك. الموافقة أو الاعتذار بلطف يأخذان أقل من دقيقة. | Hi {name},<br><br>A few days ago {from} sent you a request on Mashbak, and it is still waiting for your answer. Accepting or declining kindly takes less than a minute. | שלום {name},<br><br>לפני כמה ימים קיבלת בקשה מ{from} במשבק, והיא עדיין מחכה לתשובה שלך. אישור או סירוב מנומס לוקחים פחות מדקה. |
| notify templates | request_waiting.cta | new | عرض الطلب | View request | לצפייה בבקשה |
| notify templates | request_no_answer.subject | new | لم يصل رد بعد من {from} | No answer yet from {from} | עדיין אין תשובה מ{from} |
| notify templates | request_no_answer.body | new | أهلًا {name}،<br><br>مرّ أسبوع على طلبك من {from} ولم يصل رد بعد. قد يكون السبب ضيق الوقت. يمكن طلب دردشة من عضو آخر في مشبك في أي وقت. | Hi {name},<br><br>A week has passed since your request to {from}, and there is no answer yet. They may simply be short of time. You can ask another member of Mashbak for a chat at any time. | שלום {name},<br><br>עבר שבוע מאז הבקשה שלך אל {from}, ועדיין אין תשובה. ייתכן שזה עניין של זמן. אפשר לבקש שיחה ממישהו אחר במשבק בכל עת. |
| notify templates | request_no_answer.cta | new | أعضاء متاحون للدردشة | Members open to a chat | פתוחים לשיחה |
| admin | overview.health.title | new | كيف يستخدم الأعضاء مشبك | How members use Mashbak | איך משתמשים במשבק |
| admin | overview.health.sub | new | آخر 30 يومًا | Last 30 days | 30 הימים האחרונים |
| admin | overview.health.activation | new | أعضاء جدد قاموا بخطوة في أسبوعهم الأول | New members who acted in their first week | חברות וחברים חדשים שפעלו בשבוע הראשון |
| admin | overview.health.activationHint | new | طلب دردشة أو توصية، تسجيل لفعالية، أو منشور | A chat or referral request, an event seat, or a post | בקשת שיחה או המלצה, הרשמה לאירוע או פוסט |
| admin | overview.health.weekly | new | أعضاء فتحوا مشبك هذا الأسبوع | Members who opened Mashbak this week | פתחו את משבק השבוע |
| admin | overview.health.answered | new | طلبات وصلها رد خلال 3 أيام | Requests answered within 3 days | בקשות שנענו בתוך 3 ימים |
| admin | overview.health.posts | new | منشورات وصلها رد خلال 48 ساعة | Posts with a reply within 48 hours | פוסטים שקיבלו תגובה בתוך 48 שעות |
| admin | overview.health.event | new | آخر فعالية | Last event | האירוע האחרון |
| admin | overview.health.registered | new | مسجّلون | Registered | נרשמו |
| admin | overview.health.attended | new | حضروا | Attended | השתתפו |
| admin | overview.health.survey | new | متوسط التقييم | Average rating | דירוג ממוצע |
| admin | overview.health.of | new | {a} من {b} | {a} of {b} | {a} מתוך {b} |
| admin | overview.health.none | new | لا بيانات بعد | No data yet | אין עדיין נתונים |
| onboarding | tour.* | removed | (the six tour slides) | (the six tour slides) | (the six tour slides) |

Notes for the reviewers:
- **One name per thing.** The tab is "بدّي / بقدر", so the labels on posts and the filters are now "بدّي" and "بقدر" (they were "طلبات" and "عروض", and "طلب" is also a chat or referral request), and the two buttons are "بدّي مساعدة" and "بقدر أساعد" (they were "أحتاج مساعدة" and "أستطيع المساعدة"). First person, so no gender form.
- **Navigation.** The phone bar reads Home, Members, Mashbakni, Events, Jobs. No new strings: it uses the shell's existing `members`, `events` and `jobs`. `opportunities` ("الفرص") and `community` ("المجتمع") are no longer shown as section names. The account opens from the member's photo in the top bar.
- **Mashbakni.** The mascot is unchanged. Its button in the bottom bar has a mint ring so the white disc stands out on the white bar. On the home page the Mashbakni card is gone: the search field has a button that sends the same words to Mashbakni ("سؤال مشبكني", on phones "مشبكني").
- **Home page strings no longer shown:** `home.sub` (the sentence under the greeting), `guidance.home.firstTitle` and `firstSub`, `next.askSub`, `next.askOwn`, `next.askGoal`, `next.askChallenge` (they still open Mashbakni's own page), `next.noFit`, `next.newest`, `next.follow`, `next.starters`, `next.starterAsk`, `next.starterOffer`, `next.giversTitle`, `next.giversSub`, `next.farEvent`, `next.farEventCta`, `rec.jobsTitle`, `rec.peopleTitle`, `rec.eventsTitle`, `home.meet`, `home.meetSub`, `home.events`. The keys stay in the files.
- **Moved, same strings:** the vote on the next event topic (`next.noEvents`, `next.topics`, `next.topicThanks`) and the last event with its recap (`next.lastEvent`) are on the Events tab when nothing is scheduled. "Are you open to job offers?" is asked with the first onboarding question.
- **Onboarding** has three questions (goal with the job offers answer, challenge, how you can help) and no tour. "One sentence about you" is written in the profile, and the home page reminds the member of it ("جملة واحدة عنك") in the profile line.
- **Hebrew.** `home.stepCompany` and `home.stepHelp` moved from the plural address ("קשרו", "כתבו") to noun forms in the singular. The rest of the Hebrew still mixes singular, plural and slash forms in places: it needs one pass by a native reviewer.
- **Mashbakni's voice** is still everyday Arabic on its own screen and formal in the suggested questions elsewhere. A decision for the reviewers: one voice in both places.
- **Weekly email.** The subject now carries the member's name, and the lines run in the home page's order: who waits for an answer, one person, the next event, one post, then jobs and the counts. A member who said "no" to job offers gets no job lines.
- **Two new messages** (email and in the app, under the member's "requests" and "updates" choices): `request_waiting` reminds the member who was asked, once, after a request has waited three days; `request_no_answer` tells the member who asked, once, after seven days, and points to members open to a chat. Requests older than ten and fourteen days get nothing, so the first run does not write about old requests.
- **Admin overview** has a new card, "How members use Mashbak" (last 30 days): new members who acted in their first week, members who opened the app this week, requests answered within 3 days, posts with a reply within 48 hours, and the last event (registered, attended, average rating). Shown as "7 of 12".
- **Times** in event rows are in the 24-hour form everywhere ("20:00"); rows used to show "08:00 م" next to "20:00" on the lead card.

## Closed groups, who came, door helpers, monthly note, weekly cap (13 Nov 2026, Mostafa's decisions on the review's open items)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | next.groups.closed | new | مجموعة مغلقة | Closed group | קבוצה סגורה |
| guidance | next.groups.closedSub | new | الانضمام إلى هذه المجموعة عبر فريق مشبك. | Members join this group through the Mashbak team. | ההצטרפות לקבוצה הזו נעשית דרך צוות משבק. |
| guidance | next.groups.adminClosed | new | مجموعة مغلقة: الإدارة تضيف الأعضاء، ولا يراها غير أعضائها | Closed group: admins add the members, and only its members see it | קבוצה סגורה: הצוות מוסיף חברות וחברים, ורק הם רואים אותה |
| guidance | next.groups.manage | new | أعضاء المجموعة | Group members | חברות וחברי הקבוצה |
| guidance | next.groups.addTitle | new | إضافة عضو بالبريد الإلكتروني | Add a member by email | הוספה לפי כתובת אימייל |
| guidance | next.groups.add | new | إضافة | Add | הוספה |
| guidance | next.groups.remove | new | إزالة | Remove | הסרה |
| guidance | next.groups.notFound | new | لا يوجد عضو فعّال بهذا البريد الإلكتروني. | No active member has this email address. | אין חבר/ה פעיל/ה עם כתובת האימייל הזו. |
| guidance | next.groups.added | new | تمت الإضافة. | Added. | נוסף. |
| guidance | next.groups.removed | new | تمت الإزالة. | Removed. | הוסר. |
| guidance | next.groups.none | new | لا أعضاء في المجموعة بعد. | No members in this group yet. | עדיין אין חברות וחברים בקבוצה. |
| guidance | next.groups.back | new | البرامج | Programs | תוכניות |
| guidance | hub.attendees.title | new | من حضر | Who came | מי השתתף |
| guidance | hub.attendees.sub | new | أعضاء حضروا هذه الفعالية. طلب دردشة 20 دقيقة يبدأ من ملف العضو. تبقى القائمة أسبوعين. | Members who came to this event. A 20-minute chat request starts from a member's page. The list stays for two weeks. | חברות וחברים שהשתתפו באירוע. בקשה לשיחה של 20 דקות מתחילה מעמוד הפרופיל. הרשימה נשארת שבועיים. |
| guidance | next.door.title | new | تسجيل الحضور عند الباب | Check-in at the door | רישום הגעה בכניסה |
| guidance | next.door.sub | new | توجيه كاميرا الهاتف إلى رمز QR في التذكرة، أو كتابة رمزها، أو اختيار الاسم من القائمة. | Point the phone camera at the QR code on the ticket, type its code, or pick the name from the list. | מכוונים את מצלמת הטלפון אל קוד ה-QR שבכרטיס, מקלידים את הקוד או בוחרים את השם מהרשימה. |
| guidance | next.door.code | new | رمز التذكرة | Ticket code | קוד הכרטיס |
| guidance | next.door.list | new | المسجَّلون في الفعالية | Registered for this event | רשומות ורשומים לאירוע |
| guidance | next.door.waitlist | new | في قائمة الانتظار، لم يُسجَّل الحضور | On the waitlist, not checked in | ברשימת ההמתנה, ההגעה לא נרשמה |
| guidance | next.door.helpersTitle | new | المساعدة عند الباب | Door helpers | עזרה בכניסה |
| guidance | next.door.helpersSub | new | الإضافة هنا تتيح تسجيل حضور المسجَّلين في هذه الفعالية فقط، من الهاتف الشخصي، مع ظهور الأسماء لا غير. تنتهي الصلاحية بعد يوم من انتهاء الفعالية. | A member added here checks registered members in for this event only, from their own phone, and sees names only. The access ends one day after the event ends. | מי שמתווסף כאן רושם הגעה לאירוע הזה בלבד, מהטלפון האישי, ורואה שמות בלבד. הגישה מסתיימת יום אחרי סיום האירוע. |
| guidance | next.door.helpersNone | new | لم يُضف أحد بعد. | Nobody added yet. | עדיין לא נוסף אף אחד. |
| notify templates | monthly_thanks.subject | new | {name}، شكرًا على مساعدتك في {month} | {name}, thank you for your help in {month} | {name}, תודה על העזרה שלך ב{month} |
| notify templates | monthly_thanks.body | new | أهلًا {name}،<br><br>في {month} استفاد من مساعدتك في مشبك {people}:<br><br>{lines}<br><br>كل دردشة وتوصية وردّ منك يختصر الطريق على عضو آخر في المجتمع. شكرًا لك.<br><br>وإذا توفّر لك وقت هذا الشهر أيضًا، هناك من يبحث الآن عن خبرة مثل خبرتك. | Hi {name},<br><br>In {month} your help on Mashbak reached {people}:<br><br>{lines}<br><br>Every chat, referral and reply from you shortens the road for another member of the community. Thank you.<br><br>If you have time this month too, someone is looking right now for experience like yours. | שלום {name},<br><br>ב{month} העזרה שלך במשבק הגיעה אל {people}:<br><br>{lines}<br><br>כל שיחה, המלצה ותגובה שלך מקצרות את הדרך לעוד חבר או חברה בקהילה. תודה.<br><br>אם יהיה לך זמן גם החודש, יש מי שמחפשים עכשיו ניסיון כמו שלך. |
| notify templates | monthly_thanks.cta | new | من يبحث عن مساعدة الآن | See who is asking for help | מי מבקשים עזרה עכשיו |
| notify-vars | monthly.chats | new | دردشات مع أعضاء: {n} | Chats with members: {n} | שיחות עם חברות וחברים: {n} |
| notify-vars | monthly.referrals | new | توصيات لوظائف: {n} | Job referrals: {n} | המלצות למשרות: {n} |
| notify-vars | monthly.replies | new | ردود على منشورات «بدّي / بقدر»: {n} | Replies on Asks & offers: {n} | תגובות בבקשות והצעות: {n} |

Notes for the reviewers:
- **Closed groups.** Every group is closed unless an admin opens it (Admin, Programs, the "closed group" box). A closed group has no join button and is not shown to members who are not in it; an admin adds members by email on the group's page in Admin. قهوة مشبك, the accountants' forum and the high-tech club are closed.
- **Who came.** After an event ends, the members who came see the list of the others who came on the event's page, for two weeks. If tickets were checked in at the door, only checked-in members are listed; if nobody was checked in (an online event), everyone who was registered is listed.
- **Door helpers.** An admin names members as door helpers for one event (Admin, the event, Check-in). The helper gets a "Check-in at the door" button on the event's page: scan a ticket, type its code, or tick a name. The ticket QR now opens that page; an admin who scans is taken to the Admin check-in tab as before. The page reuses the existing check-in words (`admin.checkin`, `checkinOk`, `checkinDup`, `checkinBad`, `checkedIn`). Admin's registrations list has the same "تسجيل الحضور" button next to each name.
- **Monthly note** (`monthly_thanks`, email and in the app, under the member's "updates" choice): on the first days of a month, once, to every member who helped at least one other member the month before. `{month}` is the month's name, `{people}` the number of members helped in the count form ("عضو واحد", "3 أعضاء"), `{lines}` one line per kind of help with its number.
- **Weekly cap.** A member gets at most three optional messages in seven days by email (the weekly email, the two request reminders, the monthly note). A fourth still shows in the app. A request sent to you, an answer to yours, messages about events you registered for, account messages and announcements to all members always go out.
- **Notifications.** Opening one notification marks it as read, so the number drops by one. No new strings.

## Site review fixes, first batch (13 Nov 2026, "Mashbak full site review")

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| site-pages | seo.about.title | changed | عن مشبك: مجتمع المهنيين والمهنيات العرب | About Mashbak, the community of Arab professionals | על משבק: קהילת אנשי ונשות המקצוע הערבים |
| site-pages | seo.programs.title | changed | برامج مشبك: تطوير مهني، قيادة وتشبيك | Mashbak programs: career growth and leadership | תוכניות משבק: פיתוח קריירה ומנהיגות |
| site-pages | seo.events.title | changed | فعاليات مشبك: لقاءات وورشات مهنية | Mashbak events: professional meetups and workshops | אירועי משבק: מפגשים וסדנאות מקצועיות |
| site-pages | seo.faq.title | changed | أسئلة شائعة عن الانضمام والعضوية | FAQ: joining and membership | שאלות נפוצות: הצטרפות וחברות |
| site-pages | seo.contact.title | changed | التواصل مع فريق مشبك | Contact the Mashbak team | יצירת קשר עם צוות משבק |
| site-pages | seo.about.description | changed | مشبك مجتمع مهني من كو-إمباكت، يجمع منذ 2017 مهنيين ومهنيات عربًا من مختلف المجالات حول الفعاليات والبرامج والتوصيات من داخل الشركات. | Mashbak is a professional community by Co-Impact. Since 2017 it brings together Arab professionals from all fields: events, programs and referrals. | משבק היא קהילה מקצועית מבית קו-אימפקט. מאז 2017 היא מחברת אנשי ונשות מקצוע ערבים מכל התחומים: אירועים, תוכניות והמלצות. |
| site-pages | seo.events.description | changed | لقاءات وورشات ومحاضرات من مشبك للمهنيين والمهنيات العرب، حضوريًا وأونلاين. هنا التواريخ والأماكن وطريقة التسجيل. معظمها للأعضاء. | Meetups, workshops and talks by Mashbak for Arab professionals, in person and online. Dates, places and how to register. Most are for members. | מפגשים, סדנאות והרצאות של משבק לאנשי ונשות מקצוע ערבים, פנים אל פנים ואונליין. תאריכים, מקומות ואופן ההרשמה. רובם לחברות ולחברי הקהילה. |
| site-pages | seo.contact.description | changed | للتواصل مع فريق مشبك بالبريد الإلكتروني أو الهاتف أو النموذج، بخصوص العضوية والبرامج والفعاليات والشراكات. | Contact the Mashbak team by email, phone or the form, about membership, programs, events and partnerships. | יצירת קשר עם צוות משבק באימייל, בטלפון או בטופס, בנושאי חברות, תוכניות, אירועים ושותפויות. |
| site-pages | seo.application.description | changed | طلب الانضمام إلى مشبك، مجتمع المهنيين والمهنيات العرب من كو-إمباكت. تعبئة الطلب تستغرق بضع دقائق. | Apply to join Mashbak, the community of Arab professionals by Co-Impact. The form takes a few minutes. | בקשת הצטרפות למשבק, קהילת אנשי ונשות המקצוע הערבים מבית קו-אימפקט. מילוי הטופס לוקח כמה דקות. |
| site-pages | seo.policy.description | changed (ar only) | كيف يجمع مشبك المعلومات ويستخدمها ويحميها، ومدة الاحتفاظ بها، وحقوقك في الاطلاع عليها وحذفها. | How Mashbak collects, uses and protects information, how long it is kept, and your rights. | איך משבק אוספת מידע, משתמשת בו ומגינה עליו, כמה זמן הוא נשמר ומהן הזכויות שלכם. |
| site-pages | seo.programs.description | changed (he only) | برامج مشبك المهنية: مسارات مصممة لتحقيق الترقية، الانتقال الوظيفي، وزيادة التأثير. | Mashbak's professional programs: tracks designed for promotion, career moves and greater impact. | התוכניות המקצועיות של משבק לאנשי ונשות מקצוע ערבים: מסלולים לקידום, מעבר תפקיד והגדלת השפעה. |
| site-pages | seo.faq.description | changed (he only) | إجابات عن الأسئلة الشائعة حول مشبك: الانضمام، العضوية، البرامج والفعاليات. | Answers to common questions about Mashbak: joining, membership, programs and events. | תשובות לשאלות נפוצות על משבק: הצטרפות, חברות בקהילה, תוכניות, אירועים והקשר לקו-אימפקט. |
| site-pages | seo.home.description | changed (en only, shortened) | مشبك يجمع مهنيين ومهنيات عربًا يعملون في الشركات الرائدة: زملاء في الشركة المستهدفة، توصيات مدروسة، وخطوات واثقة نحو الإدارة والقيادة. | Mashbak brings together Arab professionals at leading companies: colleagues inside your target company, thoughtful referrals, and a path to leadership. | משבק מחברת בין אנשי ונשות מקצוע ערבים שעובדים בחברות המובילות. מוצאים עמיתים בחברה שאליה מכוונים, מבקשים המלצה מבוססת ומתקדמים בביטחון לתפקידי ניהול והובלה. |
| site-pages | eventMeta.fallback | new | {title}: {when}، {where}. فعالية من مشبك، مجتمع المهنيين والمهنيات العرب. | {title}: {when}, {where}. An event by Mashbak, the community of Arab professionals. | {title}: {when}, {where}. אירוע של משבק, קהילת אנשי ונשות המקצוע הערבים. |
| site-pages | eventMeta.online | new | أونلاين | online | אונליין |
| site-pages | programMeta.suffix | new | برنامج من مشبك، مجتمع المهنيين والمهنيات العرب. | A program by Mashbak, the community of Arab professionals. | תוכנית של משבק, קהילת אנשי ונשות המקצוע הערבים. |
| error-page | title | new | تعذّر تحميل الصفحة | This page could not load | הדף לא נטען |
| error-page | text | new | حدث خطأ من جهتنا. يمكن المحاولة مرة أخرى بعد لحظات. | Something went wrong on our side. Please try again in a moment. | משהו השתבש אצלנו. אפשר לנסות שוב בעוד רגע. |
| error-page | retry | new | إعادة المحاولة | Try again | ניסיון נוסף |
| error-page | home | new | الصفحة الرئيسية | Home page | דף הבית |
| member-community | …cats.digest (name) | changed | الملخص الأسبوعي والتذكيرات | Weekly email and reminders | סיכום שבועי ותזכורות |
| member-community | …cats.digest (description) | changed | وظائف وأعضاء جدد، تذكير بطلب ينتظر ردًّا، ورسالة الشكر الشهرية | New roles and members, a reminder about a request waiting for an answer, and the monthly thank-you note | משרות והצטרפויות חדשות, תזכורת על בקשה שמחכה לתשובה והודעת התודה החודשית |
| notify-vars | unsubscribe.categories.digest | changed | الملخص الأسبوعي والتذكيرات | the weekly email and reminders | הסיכום השבועי והתזכורות |
| app-dictionary | admin.checkinDup | changed (ar only) | الحضور مسجَّل مسبقًا | (no change) | (no change) |

Notes for the reviewers:
- **Page titles and descriptions.** These are what Google and shared links show. The brand is added to each title automatically (" | مشبك"). Every description is now between 70 and 160 characters. The join page no longer says "three steps" (the form has two).
- **Event pages.** An event without a description gets the sentence in `eventMeta.fallback` as its description for Google and shared links only (not on the page): `{title}` is the event's name, `{when}` its date and time, `{where}` its place or the word in `eventMeta.online`.
- **Program pages.** A program whose summary is shorter than 70 characters gets `programMeta.suffix` added to its description for Google and shared links only.
- **Error page.** Shown when a page cannot load (for example the database is down), instead of the framework's English page.
- **Weekly email and reminders.** The two request reminders and the monthly note now sit under the same choice as the weekly email (Account, Notifications), and all four carry the "stop these emails" link. One tap stops all four by email; they still show in the app.
- **Check-in.** "Already checked in" in Arabic no longer assumes a man.
- **Hebrew.** The new Hebrew lines were not read by a native speaker (the Hebrew pass is on hold); they should be read once.
- **`public/llms.txt`** (English, for AI assistants): one summary of what Mashbak is, who runs it, how to join and the main pages. Taken from the live site; program names as shown on the program pages.

## Footer sentence (13 Nov 2026, Mostafa: "replace it with the new home page wording")

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| public-site | footer.desc | changed | مشبك مجتمع للمهنيين والمهنيات العرب من مختلف المجالات، من كو-إمباكت. يلتقي الأعضاء في فعاليات وبرامج، ويساعد بعضهم بعضًا عبر توصيات من داخل الشركات. | Mashbak is a community of Arab professionals from every field, by Co-Impact. Members meet at events and programs and help each other through referrals from inside companies. | משבק היא קהילה של אנשי ונשות מקצוע ערבים מכל התחומים, מבית קו-אימפקט. בקהילה נפגשים באירועים ובתוכניות ועוזרים זה לזה דרך המלצות מתוך החברות. |

Notes for the reviewers:
- The old sentence ("منصة حصرية للمحترفين العرب ...") was the last place the old site's wording was shown, and an AI assistant quoted it. The new one is the home page's opening sentence, shortened to fit the footer.
- **Closed groups** (no new strings): posts with a closed group's tag and events linked to a closed group are now shown to the group's members only.

## Admin lists in pages of 30 (13 Nov 2026, site review item 16)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | ui.prev | new | السابق | Previous | הקודם |
| admin | ui.next | new | التالي | Next | הבא |
| admin | ui.pageOf | new | صفحة {page} من {pages} | Page {page} of {pages} | עמוד {page} מתוך {pages} |
| admin | ui.pager | new | صفحات القائمة | List pages | עמודי הרשימה |
| admin | ui.shown | new | {from} إلى {to} من {total} | {from} to {to} of {total} | {from} עד {to} מתוך {total} |
| admin | jobs.searchPh | new | بحث في المسمّى الوظيفي أو الشركة | Search by job title or company | חיפוש לפי תפקיד או חברה |

Notes for the reviewers:
- Admin members, jobs, companies and dropdown lists show 30 rows a page, with "previous" and "next" under the list. `{page}` and `{pages}` are numbers; `{from}`, `{to}` and `{total}` are the positions of the rows shown and the size of the list. `ui.pager` is read by screen readers only.
- Admin jobs has a search box (job title or company), and Admin companies a search by name.

## Jobs filters, and the program pages (13 Nov 2026, site review items 19 and 22)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| member-area | jobs.moreFilters | new | تصفية | Filter | סינון |

Notes for the reviewers:
- **Jobs.** The first screen shows three choices ("الكل", "شركات أتابعها", "أعضاء يمكنهم المساعدة"); the other four open under "تصفية".
- **Companies.** A company row no longer has a follow button; following is on the company's page, and a followed company shows the existing "أتابعها" label on its row.
- **My network.** Requests waiting for an answer are answered in Activity; two rows with the names of the Activity tabs ("طلبات لي", "طلباتي") lead there.
- **Program pages.** The ten program texts are rewritten in Arabic, English and Hebrew, about 150 to 200 words each: what the program is, who it is for, what it offers, how to take part. They are content, not interface strings: `src/server/seed/data/programs.json` (field `body`), applied to production by migration 0015 only where an admin has not edited the Arabic text. They use only what each page already said (summary, text, audience, benefits); the one number is Career Boost's six sessions. **Please read them once**, the Hebrew in particular: they were not read by a native Hebrew speaker.

## Home page at 7 sections, one text scale on the public site (14 Nov 2026, site review items 17 and 18)

No new or changed strings. For the reviewers:
- The home page no longer shows "مجتمع يلتقي ويتعاون على مدار السنة" (with the community video) or "منصّة تخدم المجتمع"; both are now at the end of the About page, unchanged. The home page shows three member stories instead of six.
- Text sizes on public pages changed by one or two pixels in many places (one scale: 12, 14, 16, 20, 28, 40, 56). Please look once at the home, About, programs, events, FAQ, contact and join pages on a phone.

## Email opens and clicks (14 Nov 2026, PLAN D59)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | overview.health.emails | new | رسائل بريد فُتحت | Emails opened | הודעות אימייל שנפתחו |
| admin | overview.health.emailsHint | new | نقرات على زر الرسالة: {n} | Taps on the email button: {n} | לחיצות על הכפתור בהודעה: {n} |
| site-pages | policy.sections (new section before "Cookies") | new | رسائل البريد التي نرسلها: رسائل البريد التي يرسلها مشبك إلى الأعضاء تتضمن صورة صغيرة ورابط زر يسجّلان هل فُتحت الرسالة وهل نُقر على زرّها. ننظر إلى ذلك كأرقام إجمالية فقط، لنعرف أي الرسائل مفيدة للأعضاء. رموز تسجيل الدخول والردود على طلبات الانضمام لا تُقاس. | Emails we send: The emails Mashbak sends to members include a small image and a button link that record whether the email was opened and whether its button was tapped. We look at this as totals only, to learn which emails are useful to members. Sign-in codes and answers to applications are not measured. | הודעות האימייל שאנחנו שולחים: הודעות האימייל שמשבק שולחת לחברות ולחברים כוללות תמונה קטנה וקישור בכפתור, שרושמים אם ההודעה נפתחה ואם לחצו על הכפתור שבה. אנחנו מסתכלים על זה כמספרים כוללים בלבד, כדי לדעת אילו הודעות מועילות. קודי כניסה ותשובות לבקשות הצטרפות אינם נמדדים. |
| site-pages | policy.lastUpdated | changed | 2026-11-14 | 2026-11-14 | 2026-11-14 |

Notes for the reviewers:
- The Admin overview has a sixth number under "كيف يستخدم الأعضاء مشبك": how many of the emails sent to members in the last 30 days were opened, with the number of button taps under it. `{n}` is a number.
- The privacy policy section is new text Mostafa has not read yet; please read it in the three languages.


## Jobs page in two parts, video back on the About page (14 Nov 2026, PLAN D60)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | rec.why.field | new | في مجالك | In your field | בתחום שלך |
| member-area | jobs.mixTitle | new | وظائف أخرى | More jobs | משרות נוספות |
| member-area | jobs.mixSub | new | من شركات مختلفة، بترتيب يتجدد كل يوم. | From different companies, in an order that changes every day. | מחברות שונות, בסדר שמתחלף כל יום. |

Notes for the reviewers:
- **Jobs.** The page has two parts: "مقترحة لك" (up to six jobs that fit the member's field, role and interests, each with its reason; "في مجالك" is the new reason) and "وظائف أخرى" (the other jobs, one of each company in turn, in an order that changes every day).
- **About.** The community video is back in the first card of the page. No new strings.
- **Bottom bar on phones.** The ring around the Mashbakni button turns slowly, and its label is always navy and bold. No new strings.


## Co-Impact wording and logo (14 Nov 2026, PLAN D61)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| public-site | footer.endorsement | new | مجتمع كو-إمباكت | A Co-Impact community | קהילה של קו-אימפקט |
| public-site | footer.signature | new | مشبك، مجتمع كو-إمباكت | Mashbak, a Co-Impact community | משבק, קהילה של קו-אימפקט |
| public-site | footer.desc | changed (ar only) | مشبك هو مجتمع كو-إمباكت للمهنيين والمهنيات العرب من مختلف المجالات. يلتقي الأعضاء في فعاليات وبرامج، ويساعد بعضهم بعضًا عبر توصيات من داخل الشركات. | unchanged | unchanged |
| landing-page | hero.sub | changed (ar only) | مشبك هو مجتمع كو-إمباكت للمهنيين والمهنيات العرب من مختلف المجالات. يلتقي الأعضاء في فعاليات وبرامج، ويساعد بعضهم بعضًا في الوصول إلى الوظائف عبر توصيات من داخل الشركات، ويتقدمون معًا نحو الإدارة والقيادة. | unchanged | unchanged |
| home | community.coimpact | changed (ar only) | مشبك هو مجتمع كو-إمباكت منذ {year}. | unchanged | unchanged |
| site-pages | seo.about.description | changed (ar only) | مشبك هو مجتمع كو-إمباكت المهني، يجمع منذ 2017 مهنيين ومهنيات عربًا من مختلف المجالات حول الفعاليات والبرامج والتوصيات من داخل الشركات. | unchanged | unchanged |
| site-pages | seo.application.description | changed (ar only) | طلب الانضمام إلى مشبك، مجتمع كو-إمباكت للمهنيين والمهنيات العرب. تعبئة الطلب تستغرق بضع دقائق. | unchanged | unchanged |
| FAQ (database, migration 0017) | "ما علاقة مشبك بكو-إمباكت؟" answer | changed (ar only) | مشبك هو مجتمع كو-إمباكت المهني. كو-إمباكت هي الشراكة لتعزيز العمل في المجتمع العربي، وتعمل منذ 2013 مع شركات القطاع الخاص. | unchanged | unchanged |

Notes for the reviewers:
- **Wording.** Mostafa chose «مجتمع كو-إمباكت» (not «مجتمع من كو-إمباكت»). English and Hebrew sentences were not reworded ("by Co-Impact", "מבית קו-אימפקט").
- **Where the Co-Impact logo shows:** the footer of every public page (beside the Mashbak logo), under the sign-in card, on the About page under "مشبك هو مجتمع كو-إمباكت منذ 2017.", at the end of every email (with the signature line), and in the share image of the site. `footer.endorsement` is the accessible name of the logo link; `footer.signature` is the email line and the one text line at the bottom of the member account page.
- **Where it does not show:** the header, the member app's bars and pages, cards.


## Sign-in by mobile code, admin event page (14 Nov 2026, PLAN D62)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| public-site | login.phoneTab | new | الهاتف المحمول | Mobile | נייד |
| public-site | login.phone | new | رقم الهاتف المحمول | Mobile number | מספר נייד |
| public-site | login.phoneHint | new | الرقم المسجّل في عضويتك. يصلك الرمز في رسالة نصية. | The number on your membership. The code arrives by text message. | המספר הרשום בחברות שלך. הקוד מגיע בהודעת SMS. |
| public-site | login.codeSentPhone | new | أرسلنا رمز دخول مكوّنًا من 6 أرقام في رسالة نصية إلى | We sent a 6-digit login code by text message to | שלחנו קוד כניסה בן 6 ספרות בהודעת SMS אל |
| public-site | login.changePhone | new | تغيير الرقم | Change number | שינוי מספר |
| public-site | login.badPhone | new | رقم الهاتف غير صحيح. | This phone number is not valid. | מספר הטלפון לא תקין. |
| public-site | login.phoneNotFound | new | لم نجد عضوية بهذا الرقم. يمكنك الدخول بالبريد الإلكتروني المسجّل في عضويتك. | We couldn't find a membership with this number. You can log in with the email on your membership. | לא מצאנו חברות עם המספר הזה. אפשר להיכנס עם האימייל הרשום בחברות שלך. |

Notes for the reviewers:
- **Login page.** Two choices above the field: "البريد الإلكتروني" (existing string `login.email`) and "الهاتف المحمول". The send button, the code field and "إرسال الرمز مجددًا" are the existing strings.
- **Admin event page.** The new button beside the event name uses the existing string `admin.editEvent` ("تعديل الفعالية"). No new strings.
- **Faces on the home page, press feedback.** No strings.


## Spam in contact messages, phone interview (14 Nov 2026, PLAN D63)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| public-site | application.confirmation.steps | new third step (the list now has four) | إذا كان طلبك مناسبًا، نتصل بك لمقابلة هاتفية قصيرة | If your application is a fit, we call you for a short phone interview | אם הבקשה מתאימה, ניצור איתך קשר לראיון טלפוני קצר |
| notify templates | application_received.body | one sentence added after the review time | إذا كان طلبك مناسبًا، نتصل بك لمقابلة هاتفية قصيرة. | If your application is a fit, we will call you for a short phone interview. | אם הבקשה מתאימה, ניצור איתך קשר לראיון טלפוני קצר. |
| landing-page | how.steps (review step) | clause added | وقد يتصل بك لمقابلة هاتفية قصيرة | may call you for a short phone interview | עשוי ליצור איתכם קשר לראיון טלפוני קצר |
| admin | messages.inbox | new | الوارد | Inbox | דואר נכנס |
| admin | messages.spamTab | new | رسائل مزعجة | Spam | ספאם |
| admin | messages.spam | new | رسالة مزعجة | Spam | ספאם |
| admin | messages.spamAll | new | كل الرسائل من {name} مزعجة ({n}) | Spam: all {n} from {name} | ספאם: כל {n} ההודעות מ-{name} |
| admin | messages.notSpam | new | ليست مزعجة | Not spam | לא ספאם |
| admin | messages.spamNotice | new | نُقلت {n} إلى الرسائل المزعجة. | {n} moved to Spam. | {n} הועברו לספאם. |
| admin | messages.restoredNotice | new | أُعيدت الرسالة إلى الوارد. | The message is back in the inbox. | ההודעה הוחזרה לדואר הנכנס. |
| admin | messages.auto | new | صُنّفت تلقائيًا | Filed automatically | סווגה אוטומטית |
| admin | messages.spamHint | new | الرسائل المزعجة لا يصلها رد تلقائي ولا تُحتسب في عدّاد الرسائل. بعد تصنيف ثلاث رسائل من الاسم نفسه، تُصنَّف الرسائل الجديدة من ذلك الاسم هنا تلقائيًا. | Spam gets no automatic reply and is not counted in the messages badge. Once three messages from one name are marked, new messages from that name are filed here automatically. | הודעות ספאם לא מקבלות תשובה אוטומטית ולא נספרות במונה ההודעות. אחרי שסומנו שלוש הודעות מאותו שם, הודעות חדשות מהשם הזה מסווגות כאן אוטומטית. |
| admin | messages.noSpam | new | لا توجد رسائل مزعجة. | No spam messages. | אין הודעות ספאם. |
| admin | messages.deleteSpam | new | حذف كل الرسائل المزعجة | Delete all spam | מחיקת כל הספאם |
| admin | messages.deleteSpamBody | new | تُحذف {n} من الرسائل المزعجة نهائيًا، ولا يمكن التراجع عن ذلك. | {n} spam messages will be deleted for good. This cannot be undone. | {n} הודעות ספאם יימחקו לצמיתות. אי אפשר לבטל את הפעולה. |
| admin | messages.deletedNotice | new | حُذفت {n} من الرسائل المزعجة. | {n} spam messages deleted. | {n} הודעות ספאם נמחקו. |
| admin | audit.actions | three new | تصنيف رسائل تواصل كمزعجة · إعادة رسالة تواصل إلى الوارد · حذف الرسائل المزعجة | Contact messages marked as spam · Contact message moved back to the inbox · Spam messages deleted | סימון הודעות יצירת קשר כספאם · החזרת הודעת יצירת קשר לדואר הנכנס · מחיקת הודעות ספאם |

Notes for the reviewers:
- **Email template.** An admin's own edit of "application received" in Admin, if there is one, is kept as it is: the new sentence is in the default text only.
- **Video.** The still before the community video plays is a frame of the video (with its subtitle line). No strings.


## Co-Impact partner badge (14 Nov 2026, PLAN D65)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| member-area | companies.partner | new | شريكة كو-إمباكت | Co-Impact partner | שותפה של קו-אימפקט |
| admin | companies.partner | new | شركة شريكة لكو-إمباكت | Co-Impact partner company | חברה שותפה של קו-אימפקט |

Notes for the reviewers:
- **Badge.** Shown on a partner company in the Companies list, on the company's page and on each of its jobs.
- **Company names.** The 310 new companies keep the name from the list, in the company's own language. No Arabic or Hebrew names were written for them.

## Search, filters, member card, jobs and home (15 Nov 2026, PLAN D67)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | find.clearSearch | new | مسح البحث | Clear search | ניקוי החיפוש |
| guidance | find.clear | new | إزالة التصفية | Clear filters | ניקוי הסינון |
| guidance | find.allFields | new (shortened in D69: the three filters fit on a phone) | المجال | Field | תחום |
| guidance | find.allRegions | new (shortened in D69) | المنطقة | Region | אזור |
| guidance | find.anyHelp | new (shortened in D69) | المساعدة | Help | עזרה |
| guidance | find.field | new | المجال | Field | תחום |
| guidance | find.region | new | المنطقة | Region | אזור |
| guidance | find.helps | new | نوع المساعدة | Kind of help | סוג העזרה |
| guidance | find.helpsWith | new | يساعد في: {x} | Helps with: {x} | אפשר להיעזר ב: {x} |
| guidance | find.partners | new | شركات شريكة | Partner companies | חברות שותפות |
| guidance | find.closest | new | الأقرب إلى ملفك | Closest to your profile | הכי קרוב לפרופיל שלך |
| guidance | find.closestSub | new | لا توجد الآن وظائف تطابق مجالك تمامًا. هذه أقرب الوظائف المفتوحة إلى ملفك. | No open job matches your field exactly right now. These are the open jobs closest to your profile. | כרגע אין משרה פתוחה שמתאימה בדיוק לתחום שלך. אלה המשרות הפתוחות הקרובות ביותר לפרופיל שלך. |
| guidance | find.updateInterests | new | تحديث الاهتمامات | Update my interests | עדכון תחומי העניין |
| guidance | find.newMembers | new | أعضاء جدد في مشبك | New members in Mashbak | חדשות וחדשים במשבק |
| guidance | find.jobFields | 18 new | المالية والمحاسبة · الموارد البشرية والتوظيف · البرمجيات · البيانات والذكاء الاصطناعي · الأمن السيبراني والشبكات · إدارة المنتجات · التصميم وتجربة المستخدم · الهندسة والعتاد · إدارة المشاريع · العمليات والمشتريات · الأعمال والاستراتيجية · التسويق والمحتوى · المبيعات وخدمة العملاء · التعليم والتدريب · الصحة · القانون والامتثال · الإعلام والكتابة · المجتمع والأثر الاجتماعي | Finance and accounting · HR and recruiting · Software · Data and AI · IT and security · Product · Design and UX · Engineering and hardware · Project management · Operations and procurement · Business and strategy · Marketing and content · Sales and customer success · Education and training · Health · Legal and compliance · Media and writing · Community and social impact | כספים וחשבונאות · משאבי אנוש וגיוס · תוכנה · דאטה ובינה מלאכותית · IT ואבטחת מידע · מוצר · עיצוב וחוויית משתמש · הנדסה וחומרה · ניהול פרויקטים · תפעול ורכש · עסקים ואסטרטגיה · שיווק ותוכן · מכירות ושירות לקוחות · חינוך והדרכה · בריאות · משפט ורגולציה · מדיה וכתיבה · קהילה והשפעה חברתית |

Notes for the reviewers:
- **Member card.** The line "يمكنني المساعدة في: توصية في شركتي، محادثة قصيرة عن مجالي" is gone from the cards. A card shows the city and, after "يساعد في:", only the offers beyond those two. The profile page still lists everything a member offers.
- **Filters.** "المجال: الكل", "المنطقة: الكل" and "المساعدة: الكل" are the first choice of each list (no filter). field, region and helps are the names read to screen readers. The kinds of help in the list are the first four onboarding answers, unchanged.
- **Jobs.** "الأقرب إلى ملفك" shows only when no job fits the member's field, role or interests. The home page uses the same title, or "أحدث الوظائف" when no job is close either.
- **Company.** Alpha Omega (ألفا أوميغا, אלפא אומגה) is new in the directory; HAAT Delivery got its careers page.

## Arabic content review (15 Nov 2026, PLAN D68)

Mostafa approved every row of the review ("Mashbak Arabic content review", https://claude.ai/artifact/56y2XvZwe2Ebn9CFKdPHim): 13 word decisions, the gender rule and 85 text changes. English and Hebrew are unchanged except the FAQ answer "How will I know the result of my application?", which now says when and how in the three languages. Texts stored in the database (FAQ, the mentoring program, the About sections, two onboarding answers on profiles) follow through migration `0022_arabic_content_review.sql`.

| File | Key | Before | After |
|---|---|---|---|
| admin | ar.members.member | عضو/ة | عضوية |
| admin | ar.members.admin | مشرف/ة | إدارة |
| admin | ar.messages.sentNotice | تم إرسال الرد وتحديد الرسالة كمُجاب عليها. | أُرسل الرد، وانتقلت الرسالة إلى المُجاب عنها. |
| admin | ar.messages.markedNotice | تم تحديد الرسالة كمُجاب عليها. | انتقلت الرسالة إلى المُجاب عنها. |
| admin | ar.notifications.inapp | تصل دائمًا كإشعار داخل المنصة. | تصل دائمًا إشعارًا داخل مشبك. |
| admin | ar.notifications.sent | تم الإرسال إلى {n} عضو/ة. | أُرسلت إلى: {n} |
| admin | ar.notifications.sectorOpt | القطاع: {name} | المجال: {name} |
| admin | ar.notifications.confirmBody | ستصل إلى: {audience}. تصل داخل المنصة وعلى القنوات التي اخترتها. | ستصل إلى: {audience}. تصل داخل مشبك وعلى القنوات التي اخترتها. |
| admin | ar.notifications.inappShort | داخل المنصة | داخل مشبك |
| admin | ar.notifications.metaNone | لا يوجد قالب واتساب معتمد بعد. تُرسل هذه الرسالة بالبريد وداخل التطبيق فقط. | لا يوجد قالب واتساب معتمد بعد. تُرسل هذه الرسالة بالبريد وداخل مشبك فقط. |
| admin | ar.audit.actions.message.replied | تحديد رسالة كمُجاب عليها | نقل رسالة إلى المُجاب عنها |
| admin | ar.jobs.empty | لا توجد وظائف بهذه الفلاتر. | لا توجد وظائف بهذه التصفية. |
| app-dictionary | ar.common.tagline | شبكتك المهنية، بجيبتك. | شبكتك المهنية في جيبك. |
| app-dictionary | ar.common.sector | القطاع | المجال |
| app-dictionary | ar.common.linkedin | رابط لينكدإن | رابط LinkedIn |
| app-dictionary | ar.events.full | مكتمل، قائمة الانتظار متاحة | المقاعد مكتملة، وقائمة الانتظار متاحة |
| app-dictionary | ar.events.register | احجز مقعدي | حجز مقعدي |
| app-dictionary | ar.events.registered | تم تسجيلك | مقعدك محجوز |
| app-dictionary | ar.login.pendingBody | سنخبرك فور الموافقة. | نبلغك فور الموافقة. |
| app-dictionary | ar.login.code_email.body | رمز الدخول الخاص بك هو {code}. تنتهي صلاحيته خلال 10 دقائق. إذا لم يكن الطلب منك، يمكنك تجاهل هذه الرسالة. | رمز دخولك إلى مشبك: {code}. صالح لمدة 10 دقائق. إذا لم يكن الطلب منك، يمكن تجاهل هذه الرسالة. |
| app-dictionary | ar.app.members.connected | متواصلان | على تواصل |
| app-dictionary | ar.app.connections.accepted | متواصلون | على تواصل |
| app-dictionary | ar.app.connections.waText | مرحبا، تواصلنا عبر مشبك 👋 | مرحبًا، تواصلنا عبر مشبك |
| app-dictionary | ar.app.jobs.postedBy | منشورة بواسطة | من نشرها |
| app-dictionary | ar.app.notifications.markAll | تعليم الكل كمقروء | اعتبار الكل مقروءًا |
| app-dictionary | ar.admin.makeAdmin | تعيين كمسؤول | منح صلاحية الإدارة |
| app-dictionary | ar.admin.makeMember | تعيين كعضو | سحب صلاحية الإدارة |
| app-dictionary | ar.admin.settings.linkedin | رابط لينكدإن | رابط LinkedIn |
| app-dictionary | ar.admin.applications.manager | يشغل منصبًا إداريًا | منصب إداري |
| app-dictionary | ar.admin.applications.mentoring | شارك في برنامج إرشاد | مشاركة سابقة في برنامج الإرشاد |
| app-dictionary | ar.admin.applications.reason | سبب الرفض (يُرسل للمتقدم) | سبب الرفض (يُرسل مع الرد) |
| app-dictionary | ar.admin.applications.notifyHint | عند القبول أو الرفض يصل المتقدم بريد إلكتروني ورسالة واتساب تلقائيًا. | عند القبول أو الرفض تصل رسالة بريد وواتساب تلقائيًا إلى من قدّم الطلب. |
| assistant | ar.chat.suggestions.0 | مع مين يستحق أتواصل في المجتمع حسب مجالي؟ | من في مجالي يستحق التعرّف عليه أولًا؟ |
| assistant | ar.chat.suggestions.2 | في وظائف مناسبة لي؟ ساعدني أكتب طلب توصية | هل توجد وظائف تناسبني؟ وكيف أكتب طلب توصية؟ |
| assistant | ar.chat.suggestions.3 | كيف أتحضّر لمقابلة لوظيفة إدارية؟ | كيف أستعد لمقابلة على وظيفة إدارية؟ |
| assistant | ar.states.notify | مشبكني: عندك اقتراح جديد | مشبكني: لديك اقتراح جديد |
| assistant | ar.states.oops | مشبكني: صار خطأ، يمكن المحاولة مرة ثانية | مشبكني: حدث خطأ. يمكن المحاولة مرة أخرى. |
| assistant | ar.pitch.fallback | مرحبًا {first}، / أنا {name}، {headline}{atCompany}. رأيت وظيفة "{job}" في {company} وأظن أن خبرتي ({years} سنوات) تناسبها. / هل يمكنك توصيتي أو مشاركتي بنصيحة عن الفريق؟ أرفقت سيرتي الذاتية. شكرًا جزيلًا! | مرحبًا {first}، / أنا {name}، {headline}{atCompany}. رأيت وظيفة "{job}" في {company} وأظن أن خبرتي ({yearsText}) تناسبها. / يسعدني أن أحصل على توصيتك، أو على نصيحة عن الفريق. أرفقت سيرتي الذاتية، وشكرًا جزيلًا. |
| assistant | ar.profile.fallback.years | بخبرة {years} سنوات | بخبرة {yearsText} |
| channels | ar.status.rate | تم إرسال عدد كبير من الرموز. يمكن طلب رمز جديد لاحقًا. | أُرسلت رموز كثيرة في وقت قصير. يمكن طلب رمز جديد بعد قليل. |
| channels | ar.status.locked | تم تجاوز عدد المحاولات لهذا الرمز. يمكن طلب رمز جديد. | انتهت المحاولات المسموحة لهذا الرمز. يمكن طلب رمز جديد. |
| guidance | ar.empty.events | سنبلغك عند إعلان فعالية جديدة. | نبلغك عند إعلان فعالية جديدة. |
| guidance | ar.cv.uploadFirst | لإرفاق السيرة الذاتية، يُرجى رفعها كملف PDF في الملف الشخصي أولًا. | لإرفاق السيرة الذاتية، يلزم رفعها أولًا بصيغة PDF في الملف الشخصي. |
| guidance | ar.next.askGoal.2 | أغيّر مجالي. من هنا قام بانتقال مشابه؟ | أغيّر مجالي. من هنا غيّر مجاله من قبل؟ |
| guidance | ar.next.askChallenge.1 | من يعمل في الشركات التي أستهدفها؟ | من يعمل في الشركات التي تهمّني؟ |
| guidance | ar.next.mentor.requestHint | يراجع فريق مشبك الطلب. بعد الموافقة تظهر صفة المرشد في ملفك. | يراجع فريق مشبك الطلب. بعد الموافقة تظهر صفة الإرشاد في ملفك. |
| guidance | ar.next.mentor.remove | إلغاء صفة المرشد | إلغاء صفة الإرشاد |
| home | ar.platform.sub | بين لقاء وآخر، تبقيك المنصّة قريبًا من الأعضاء والفرص. | بين لقاء وآخر، يبقى الأعضاء والفرص على بُعد خطوة منك. |
| landing-page | ar.hero.stats.members | عضوًا وعضوة | عضو وعضوة |
| landing-page | ar.what.who.d | للمهنيين والمهنيات العرب من مستويات متوسطة إلى متقدمة، من تخصصات وصناعات مختلفة. | للمهنيين والمهنيات العرب من أصحاب الخبرة المتوسطة والمتقدمة، من مختلف التخصصات والمجالات. |
| landing-page | ar.what.by.t | من يقف خلفه؟ | مَن وراء مشبك؟ |
| landing-page | ar.what.by.d | كو-إمباكت، الشراكة لتعزيز العمل في المجتمع العربي، والتي تعمل منذ 2013 مع شركات القطاع الخاص. | كو-إمباكت، الشراكة لتعزيز العمل في المجتمع العربي. تعمل منذ 2013 مع شركات القطاع الخاص. |
| landing-page | ar.demo.q | أستهدف وظيفة مديرة منتج في شركة تقنية في يوكنعام. من يمكنه مساعدتي؟ | أسعى إلى وظيفة مديرة منتج في شركة تقنية في يوكنعام. من يستطيع مساعدتي؟ |
| landing-page | ar.demo.a | وجدت 3 أعضاء يعملون هناك ومتاحين للتوصيات | وجدتُ 3 أعضاء يعملون هناك ويرحّبون بطلبات التوصية |
| landing-page | ar.demo.open | متاح للتوصيات | التوصية متاحة |
| landing-page | ar.demo.toast | مجد وافق على طلب التوصية | موافقة من مجد على طلب التوصية |
| landing-page | ar.how.steps.2.t | بداية الرحلة | أول أيامك في المجتمع |
| landing-page | ar.cta.sub | شبكة من المهنيين العرب الملتزمين بدعم بعضهم في الترقية والقيادة والانتقال المهني. | شبكة من المهنيين والمهنيات العرب، يدعم بعضهم بعضًا في الترقية والقيادة وتغيير المسار المهني. |
| member-area | ar.home.members | عضوًا وعضوة | عضو وعضوة |
| member-area | ar.jobs.postedBy | منشورة بواسطة {name} | من {name} |
| member-area | ar.jobs.accepted | تمّت التوصية | موافقة على التوصية |
| member-area | ar.jobs.posted | تم نشر الوظيفة. أعضاء مشبك سيرونها الآن. | نُشرت الوظيفة، ويراها أعضاء مشبك الآن. |
| member-area | ar.job.insidersSub | رتّبنا الأسماء بشكل عادل: الترتيب يختلف لكل عضو ويتجدد يوميًا، ويعطي الأولوية لمن عنده طلبات أقل. | الترتيب منصف: يختلف من عضو إلى آخر ويتجدد كل يوم، ويقدّم من لديه طلبات أقل. |
| member-area | ar.job.acceptedBy | تمت الموافقة على توصيتك من {name} | موافقة من {name} على طلب التوصية |
| member-area | ar.share.fetched | عبّأنا التفاصيل. راجعها قبل النشر. | عبّأنا التفاصيل. تبقى مراجعتها قبل النشر. |
| member-area | ar.companies.addSub | شركتك غير موجودة؟ يمكنك إضافتها، وإذا أضفت رابط صفحة الوظائف يراجعه فريقنا ثم نستورد وظائفها تلقائيًا. | شركتك غير موجودة؟ يمكنك إضافتها، وإذا أضفت رابط صفحة الوظائف يراجعه فريق مشبك ثم نستورد وظائفها تلقائيًا. |
| member-area | ar.companies.synced | تتحدث الوظائف تلقائيًا من موقع الشركة | تُحدَّث الوظائف تلقائيًا من موقع الشركة |
| member-area | ar.requests.accept | موافق | موافقة |
| member-area | ar.requests.outcomeSub | يساعدنا نعرف أثر التوصيات ونشكر من ساعد. | يساعدنا ذلك على معرفة أثر التوصيات وشكر من ساعد. |
| member-area | ar.requests.outcomes.hired | تم توظيفي! | حصلت على الوظيفة |
| member-area | ar.asks.replied | وصل ردك، والخطوة التالية بيد من نشر المنشور. | وصل ردّك. الخطوة التالية بيد من نشره. |
| member-area | ar.asks.close | إغلاق (تم حلها) | إغلاق المنشور |
| member-area | ar.asks.noReplies | لا ردود بعد. سنبلغك عند وصول رد. | لا ردود بعد. نبلغك عند وصول رد. |
| member-area | ar.asks.privateReplies | الردود تظهر لمن نشر المنشور فقط. | لا يرى الردود إلا من نشر المنشور. |
| member-area | ar.members.connected | متصلون | على تواصل |
| member-area | ar.profile.cvFileHint | ملف PDF حتى 5 ميغابايت، يظهر فقط للأعضاء الذين يصلهم طلبك ولفريق الإدارة | ملف PDF حتى 5 ميغابايت، يظهر فقط للأعضاء الذين يصلهم طلبك ولفريق مشبك |
| member-community | ar.events.notice.registered | تم تسجيلك. تذكرتك أدناه. | حجزنا مقعدك. تذكرتك أدناه. |
| member-community | ar.events.notice.waitlist | انضممت إلى قائمة الانتظار. سنبلغك فور توفر مقعد. | انضممت إلى قائمة الانتظار. نبلغك فور توفر مقعد. |
| member-community | ar.events.notice.cancelled | تم إلغاء تسجيلك. | أُلغي تسجيلك. |
| member-community | ar.events.waitlistHint | سنبلغك فور توفر مقعد، وننقلك إلى قائمة المسجلين تلقائيًا. | نبلغك فور توفر مقعد، وننقلك إلى قائمة المسجلين تلقائيًا. |
| member-community | ar.events.code | رمز الدخول | رمز التذكرة |
| member-community | ar.activity.markAllRead | تعليم الكل كمقروء | اعتبار الكل مقروءًا |
| member-community | ar.prefs.inapp | كل الإشعارات تظهر دائمًا داخل التطبيق أيضًا. | كل الإشعارات تظهر دائمًا داخل مشبك أيضًا. |
| member-community | ar.prefs.cats.requests.1 | طلب توصية أو محادثة من عضو آخر | طلب توصية أو دردشة من عضو آخر |
| member-community | ar.prefs.cats.updates.1 | قبول طلبك أو رفضه، ردود على ما نشرته | الموافقة على طلبك أو الاعتذار عنه، وردود على ما نشرته |
| member-community | ar.prefs.previewMsg | مشبك: مجد وافق على طلب التوصية لوظيفة مديرة منتج. تفاصيل الطلب هنا: | مشبك: موافقة من مجد على طلب التوصية لوظيفة مديرة منتج. تفاصيل الطلب هنا: |
| member-opportunities | ar.profile.showPhoneHint | مفعّل تلقائيًا. لا يرى رقمك إلا الأعضاء المتصلون بك. | مفعّل تلقائيًا. لا يرى رقمك إلا من قبلت طلب دردشته. |
| notify-vars | ar.referral.accepted | تمت الموافقة على طلب التوصية، وسيتم التواصل معك قريبًا. | وصلت الموافقة على طلب التوصية، وسيصلك تواصل من العضو قريبًا. |
| notify-vars | ar.unsubscribe.body | إيقاف استلام {category} عبر البريد الإلكتروني؟ تبقى الإشعارات داخل المنصة كما هي، ويمكن إعادة تفعيل البريد من إعدادات الإشعارات. | إيقاف استلام {category} عبر البريد الإلكتروني؟ تبقى الإشعارات داخل مشبك كما هي، ويمكن إعادة تفعيل البريد من إعدادات الإشعارات. |
| onboarding | ar.challenges.options.1 | لا أعرف أحدًا في الشركات التي أستهدفها | لا أعرف أحدًا في الشركات التي تهمّني |
| onboarding | ar.help.options.1 | محادثة قصيرة عن مجالي | دردشة قصيرة عن مجالي |
| public-site | ar.about.body | مشبك ليس فقط مساحة للتعارف، بل مجتمع مهني مبني على الجودة، الانتماء والفرص. نعمل على خلق بيئة تجمع بين التشبيك الهادف، التعلم، تبادل الخبرات والتطور المهني ضمن شبكة مختارة من المهنيين. | مشبك ليس مساحة للتعارف فحسب، بل مجتمع مهني يقوم على الجودة والانتماء والفرص. نبني بيئة تجمع التشبيك الهادف والتعلّم وتبادل الخبرات والتطوّر المهني، ضمن شبكة مختارة من المهنيين والمهنيات. |
| public-site | ar.about.members | عضوًا وعضوة | عضو وعضوة |
| public-site | ar.programs.pageSub | مسارات مهنية مصممة لتحقيق الترقية، الانتقال الوظيفي، وزيادة التأثير. | مسارات مهنية تساعد على الترقية وتغيير المسار المهني وزيادة التأثير. |
| public-site | ar.programs.forWho | لمن هذا البرنامج | لمن هذا البرنامج؟ |
| public-site | ar.programs.offers | ماذا يقدم | ماذا يقدّم؟ |
| public-site | ar.reviews.body | تجارب أعضاء بنوا علاقات مهنية ذات معنى، وطوّروا مهاراتهم، ووجدوا فرصًا جديدة عبر مشبك. | تجارب أعضاء بنوا علاقات مهنية حقيقية، وطوّروا مهاراتهم، ووجدوا فرصًا جديدة عبر مشبك. |
| public-site | ar.contact.formTitle | مرحبا، نحن هنا دائما للمساعدة | مرحبًا، يسعدنا أن نساعد |
| public-site | ar.contact.pageSub | نحن هنا لمساعدتك. فريقنا جاهز للرد على جميع استفساراتك المتعلقة بالبرامج والفعاليات والعضوية. | فريق مشبك يجيب عن أسئلتك حول البرامج والفعاليات والعضوية. |
| public-site | ar.cta.button | تقديم طلب الانضمام | تقديم طلب انضمام |
| public-site | ar.application.sub | يهدف هذا الطلب إلى التعرّف على خلفيتك المهنية ومدى ملاءمة مشبك لك. تعبئة الطلب تستغرق بضع دقائق فقط. | نتعرّف بهذا الطلب على خلفيتك المهنية، ونرى معًا إن كان مشبك يناسبك. تعبئته تستغرق بضع دقائق. |
| public-site | ar.application.jobTitlePh | الرئيس التنفيذي، مدير منتج... | مثال: مديرة منتج، مهندس برمجيات |
| public-site | ar.application.sector | قطاع العمل | مجال العمل |
| public-site | ar.application.linkedin | رابط لينكدإن | رابط LinkedIn |
| public-site | ar.application.linkedinHint | رابط ملفك الشخصي على لينكدإن، ليتعرّف الفريق على خلفيتك المهنية. | رابط ملفك الشخصي على LinkedIn، ليتعرّف الفريق على خلفيتك المهنية. |
| public-site | ar.application.successBody | شكرًا لك. أرسلنا تأكيدًا إلى بريدك الإلكتروني. يراجع فريق مشبك كل طلب، وسنعلمك بالنتيجة خلال 5 إلى 7 أيام عمل عبر البريد. | شكرًا لك. أرسلنا تأكيدًا إلى بريدك الإلكتروني. يراجع فريق مشبك كل طلب، ونبلغك بالنتيجة خلال 5 إلى 7 أيام عمل عبر البريد. |
| public-site | ar.application.channels.sub | سنبلغك بقرار طلبك عبر القنوات المختارة، ويمكنك تغييرها لاحقًا من إعدادات حسابك. | نبلغك بقرار طلبك عبر القنوات المختارة، ويمكنك تغييرها لاحقًا من إعدادات حسابك. |
| public-site | ar.application.confirmation.msg | مشبك: استلمنا طلب انضمامك وسنبلغك بالقرار قريبًا. | مشبك: استلمنا طلب انضمامك ونبلغك بالقرار قريبًا. |
| public-site | ar.application.errors.rate | محاولات كثيرة جدًا. يمكنك المحاولة مجددًا لاحقًا. | محاولات كثيرة في وقت قصير. يمكن المحاولة بعد قليل. |
| public-site | ar.login.code | رمز التحقق | رمز الدخول |
| public-site | ar.login.verify | التحقق والدخول | دخول |
| public-site | ar.login.pendingBody | سنعلمك عبر البريد فور قبول طلبك. | نبلغك عبر البريد فور قبول طلبك. |
| public-site | ar.policy.questionSub | فريقنا جاهز للإجابة على استفساراتك حول الخصوصية | فريق مشبك يجيب عن أسئلتك حول الخصوصية |
| pwa | ar.manifest.description | شبكتك المهنية، بجيبتك. Your professional network, in your pocket. | شبكتك المهنية في جيبك. Your professional network, in your pocket. |
| pwa | en.manifest.description | شبكتك المهنية، بجيبتك. Your professional network, in your pocket. | شبكتك المهنية في جيبك. Your professional network, in your pocket. |
| pwa | he.manifest.description | شبكتك المهنية، بجيبتك. Your professional network, in your pocket. | شبكتك المهنية في جيبك. Your professional network, in your pocket. |
| site-pages | ar.seo.home.description | مشبك يجمع مهنيين ومهنيات عربًا يعملون في الشركات الرائدة: زملاء في الشركة المستهدفة، توصيات مدروسة، وخطوات واثقة نحو الإدارة والقيادة. | مشبك مجتمع كو-إمباكت للمهنيين والمهنيات العرب من مختلف المجالات: لقاءات وبرامج، توصيات من داخل الشركات، وخطوات نحو الإدارة والقيادة. |
| site-pages | ar.seo.programs.description | برامج مشبك المهنية: مسارات مصممة لتحقيق الترقية، الانتقال الوظيفي، وزيادة التأثير. | برامج مشبك المهنية: مسارات تساعد على الترقية وتغيير المسار المهني وزيادة التأثير. |
| site-pages | ar.policy.sections.0.p | نجمع المعلومات اللازمة لتزويدك بتجربة مهنية متكاملة في مشبك: | نجمع المعلومات اللازمة لعضويتك في مشبك ولاستخدامه: |
| site-pages | ar.policy.sections.2.p | يرى الأعضاء المعتمدون ملفك: الاسم والصورة، المسمّى الوظيفي، الشركة، المدينة، مجال العمل، سنوات الخبرة وشهر الانضمام، ورابط لينكدإن، وما يُضاف إلى الملف اختياريًا: النبذة، الأهداف المهنية، الاهتمامات وما يمكنك المساعدة فيه. ويرون أيضًا الطلبات والعروض المنشورة باسمك. بريدك الإلكتروني وتاريخ ميلادك لا يظهران للأعضاء. يظهر رقم هاتفك فقط لمن قبلت طلب تواصله، ويمكنك إيقاف ذلك من إعدادات الحساب. سيرتك الذاتية يراها فقط الأعضاء من داخل الشركات الذين تطلب منهم توصية، وفريق إدارة مشبك. في حال عدم رفع صورة شخصية، يرى الأعضاء صورة افتراضية تطابق الجنس المذكور في طلب الانضمام. لا نبيع بياناتك ولا نشاركها لأغراض تسويقية، ونكشفها فقط عند طلب قانوني. | يرى الأعضاء المعتمدون ملفك: الاسم والصورة، المسمّى الوظيفي، الشركة، المدينة، مجال العمل، سنوات الخبرة وشهر الانضمام، ورابط LinkedIn، وما يُضاف إلى الملف اختياريًا: النبذة، الأهداف المهنية، الاهتمامات وما يمكنك المساعدة فيه. ويرون أيضًا الطلبات والعروض المنشورة باسمك. بريدك الإلكتروني وتاريخ ميلادك لا يظهران للأعضاء. لا يظهر رقم هاتفك إلا لمن قبلت طلب دردشته، ويمكنك إيقاف ذلك من إعدادات الحساب. لا يرى سيرتك الذاتية إلا الأعضاء الذين تطلب منهم توصية، وفريق مشبك. في حال عدم رفع صورة شخصية، يرى الأعضاء صورة افتراضية تطابق الجنس المذكور في طلب الانضمام. لا نبيع بياناتك ولا نشاركها لأغراض تسويقية، ولا نكشفها إلا بطلب قانوني. |
| site-pages | ar.policy.sections.7.h | حقوقكم | حقوقك |
| site-pages | ar.policy.sections.7.p | لممارسة هذه الحقوق راسلونا على info@mashbak.org. | لممارسة هذه الحقوق، يمكنك مراسلتنا على info@mashbak.org. |
| site-pages | ar.policy.sections.7.li.0 | الاطلاع على المعلومات المحفوظة عنكم | الاطلاع على المعلومات المحفوظة عنك |
| site-pages | ar.policy.sections.7.li.2 | طلب حذف حسابكم ومعلوماتكم | طلب حذف حسابك ومعلوماتك |
| site-pages | ar.policy.sections.8.p | رسائل البريد التي يرسلها مشبك إلى الأعضاء تتضمن صورة صغيرة ورابط زر يسجّلان هل فُتحت الرسالة وهل نُقر على زرّها. ننظر إلى ذلك كأرقام إجمالية فقط، لنعرف أي الرسائل مفيدة للأعضاء. رموز تسجيل الدخول والردود على طلبات الانضمام لا تُقاس. | رسائل البريد التي يرسلها مشبك إلى الأعضاء تتضمن صورة صغيرة ورابطًا في الزر، يسجّلان ما إذا فُتحت الرسالة وما إذا ضُغط زرّها. لا ننظر إلا إلى الأرقام الإجمالية، لنعرف أي الرسائل مفيدة للأعضاء. رموز تسجيل الدخول والردود على طلبات الانضمام لا تُقاس. |
| site-pages | ar.policy.sections.9.p | نستخدم فقط ملفات تعريف الارتباط الضرورية: جلسة تسجيل الدخول، واللغة، وخطوة تسجيل الدخول. إحصاءات الزيارات عندنا لا تستخدم ملفات تعريف الارتباط ولا تحفظ عنوان IP. يمكنكم تعطيل ملفات تعريف الارتباط من إعدادات المتصفح، لكن ذلك قد يمنع تسجيل الدخول. | نستخدم فقط ملفات تعريف الارتباط الضرورية: جلسة تسجيل الدخول، واللغة، وخطوة تسجيل الدخول. إحصاءات الزيارات عندنا لا تستخدم ملفات تعريف الارتباط ولا تحفظ عنوان IP. يمكنك تعطيل ملفات تعريف الارتباط من إعدادات المتصفح، لكن ذلك قد يمنع تسجيل الدخول. |
| site-pages | ar.policy.sections.10.p | قد نحدّث هذه السياسة من وقت لآخر. عند إجراء تغييرات جوهرية سنعلمكم عبر البريد أو داخل المنصة. | قد نحدّث هذه السياسة من وقت لآخر. عند إجراء تغييرات جوهرية نبلغك عبر البريد أو داخل المنصة. |
| templates | application_received.body.ar | أهلًا {name}، /  / شكرًا لاهتمامك بالانضمام إلى مجتمع مشبك. وصلنا طلبك وسيقوم فريقنا بمراجعته خلال 5 إلى 7 أيام عمل. إذا كان طلبك مناسبًا، نتصل بك لمقابلة هاتفية قصيرة. /  / سنرسل لك رسالة فور اتخاذ القرار. في هذه الأثناء يمكنك التعرّف على برامجنا. | أهلًا {name}، /  / شكرًا لاهتمامك بالانضمام إلى مجتمع مشبك. وصلنا طلبك، ويراجعه فريق مشبك خلال 5 إلى 7 أيام عمل. إذا كان طلبك مناسبًا، نتصل بك لمقابلة هاتفية قصيرة. /  / سنرسل لك رسالة فور اتخاذ القرار. في هذه الأثناء يمكنك التعرّف على برامجنا. |
| templates | application_received.cta.label.ar | تعرّف على البرامج | برامج مشبك |
| templates | application_approved.subject.ar | أهلًا بك في مشبك! تمّت الموافقة على طلبك | أهلًا بك في مشبك: قُبل طلب انضمامك |
| templates | application_approved.body.ar | مبروك {name}! /  / يسعدنا إبلاغك بأن طلب انضمامك إلى مشبك قد تمّت الموافقة عليه. أصبحت الآن جزءًا من مجتمع مهنيين ومهنيات عرب يدعمون بعضهم البعض. /  / الخطوات التالية: الدخول إلى المنصة باستخدام هذا البريد الإلكتروني، إكمال ملفك الشخصي، ثم التواصل مع الأعضاء والتسجيل للفعاليات. | مبروك {name}! /  / يسعدنا أن نبلغك بقبول طلب انضمامك إلى مشبك. أنت الآن بين مهنيين ومهنيات عرب يدعم بعضهم بعضًا. /  / الخطوات التالية: الدخول إلى مشبك بهذا البريد الإلكتروني، ثم إكمال ملفك الشخصي، ثم التواصل مع الأعضاء والتسجيل للفعاليات. |
| templates | application_approved.cta.label.ar | الدخول إلى المنصة | الدخول إلى مشبك |
| templates | contact_received.body.ar | أهلًا {name}، /  / شكرًا على تواصلك مع مشبك. وصلتنا رسالتك وسنعود إليك في أقرب وقت خلال أيام العمل. | أهلًا {name}، /  / شكرًا على تواصلك مع مشبك. وصلتنا رسالتك، وسنردّ عليك في أقرب وقت خلال أيام العمل. |
| templates | connection_request.subject.ar | طلب تواصل من {from} على مشبك | طلب دردشة من {from} |
| templates | connection_request.body.ar | أهلًا {name}، /  / وصلك طلب تواصل من {from}: /  / “{message}” /  / يمكنك قبول الطلب أو رفضه من صفحة «النشاط». | أهلًا {name}، /  / وصلك طلب دردشة 20 دقيقة من {from}: /  / “{message}” /  / الموافقة أو الاعتذار من صفحة «النشاط». |
| templates | connection_accepted.subject.ar | تمت الموافقة على طلب التواصل مع {from} | موافقة من {from} على طلب الدردشة |
| templates | connection_accepted.body.ar | أهلًا {name}، /  / خبر جيد: تمت الموافقة على طلب تواصلك مع {from}. يمكنك الآن رؤية تفاصيل التواصل والبدء بالحديث. | أهلًا {name}، /  / خبر جيد: وصلت موافقة {from} على طلب الدردشة. طريقة التواصل الآن في صفحة {from}، ويبقى الاتفاق على موعد. |
| templates | job_application_update.subject.ar | تحديث على طلبك لوظيفة {job} | جديد في طلب التوصية لوظيفة {job} |
| templates | event_registered.subject.ar | تم تسجيلك: {event} | مقعدك محجوز: {event} |
| templates | event_registered.body.ar | أهلًا {name}، /  / تم تسجيلك بنجاح إلى {event}. /  / الموعد: {when} / المكان: {where} /  / تذكرتك مع رمز الدخول (QR) موجودة في المنصة. | أهلًا {name}، /  / حجزنا مقعدك في {event}. /  / الموعد: {when} / المكان: {where} /  / تذكرتك ورمز QR للدخول في مشبك. |
| templates | event_waitlisted.subject.ar | أنت على قائمة الانتظار: {event} | أنت في قائمة الانتظار: {event} |
| templates | event_waitlisted.body.ar | أهلًا {name}، /  / الفعالية {event} ممتلئة حاليًا، لذا أضفناك إلى قائمة الانتظار. سنبلغك فورًا إذا تحرر مكان. | أهلًا {name}، /  / المقاعد في {event} مكتملة الآن، فأضفناك إلى قائمة الانتظار. نبلغك فور توفّر مقعد. |
| templates | event_promoted.subject.ar | تحرر مكان! تم تسجيلك الآن: {event} | توفّر مقعد لك: {event} |
| templates | event_promoted.body.ar | أهلًا {name}، /  / تحرر مكان في {event} وانتقلت من قائمة الانتظار إلى المسجلين. /  / الموعد: {when} | أهلًا {name}، /  / توفّر مقعد في {event}، وانتقلت من قائمة الانتظار إلى قائمة المسجّلين. /  / الموعد: {when} |
| templates | event_reminder.body.ar | أهلًا {name}، /  / نذكّرك بأن {event} سيبدأ {soon}. /  / الموعد: {when} / المكان: {where} /  / نراك هناك! | أهلًا {name}، /  / موعد {event} {soon}. /  / الموعد: {when} / المكان: {where} /  / نراك هناك! |
| templates | broadcast.cta.label.ar | فتح المنصة | فتح مشبك |
| faqs | 0.answer.ar | مشبك مجتمع مهني يجمع مهنيين ومهنيات عربًا من مجالات مختلفة، بهدف بناء علاقات ذات قيمة، التعلّم، والوصول إلى فرص مهنية ومواقع قيادية. | مشبك مجتمع مهني يجمع مهنيين ومهنيات عربًا من مجالات مختلفة، ليبنوا علاقات مهنية حقيقية، ويتعلّموا، ويصلوا إلى فرص مهنية ومواقع قيادية. |
| faqs | 1.answer.ar | المهنيون والمهنيات العرب من مستويات متوسطة إلى متقدمة، من تخصصات وصناعات مختلفة. | المهنيون والمهنيات العرب من أصحاب الخبرة المتوسطة والمتقدمة، من مختلف التخصصات والمجالات. |
| faqs | 2.answer.ar | من خلال زر «قدّم طلب انضمام». النموذج قصير ومن ثلاث مراحل: المعلومات الأساسية، ثم الخلفية المهنية، ثم تفضيلات التواصل، ويستغرق بضع دقائق. | بالزر «تقديم طلب انضمام». النموذج قصير ومن ثلاث مراحل: المعلومات الأساسية، ثم الخلفية المهنية، ثم تفضيلات التواصل، ويستغرق بضع دقائق. |
| faqs | 3.answer.ar | لا. تتم مراجعة الطلبات لضمان الملاءمة مع طبيعة المجتمع وأهدافه. | لا. يراجع فريق مشبك كل طلب قبل القبول، حفاظًا على طبيعة المجتمع وأهدافه. |
| faqs | 4.answer.ar | سنتواصل معك بعد مراجعة الطلب، وفي حال القبول يصلك رابط الدخول إلى التطبيق. | نبلغك بالنتيجة خلال 5 إلى 7 أيام عمل عبر البريد الإلكتروني وواتساب، وعند القبول يصلك رابط الدخول إلى مشبك. |
| faqs | 4.answer.he | ניצור איתך קשר לאחר בדיקת הבקשה. אם תתקבל/י, יישלח אליך קישור לכניסה לאפליקציה. | נעדכן אותך בתוצאה בתוך 5 עד 7 ימי עבודה, במייל ובוואטסאפ. אם הבקשה תתקבל, יישלח אליך קישור לכניסה למשבק. |
| faqs | 4.answer.en | We will contact you after reviewing your application. If accepted, you will receive a link to sign in to the app. | We tell you the result within 5 to 7 working days, by email and WhatsApp. If accepted, you receive a link to sign in to Mashbak. |
| faqs | 7.answer.ar | لا توجد رسوم عضوية. القبول في مشبك يتم بناءً على الملاءمة المهنية، والمشاركة في البرامج تتطلب التزامًا بالحضور. | لا توجد رسوم عضوية. القبول بحسب الملاءمة المهنية، والمشاركة في البرامج تتطلب التزامًا بالحضور. |
| programs | 9.body.ar | برنامج الإرشاد الرائد في كو-إمباكت يربط بين مئات المرشدين والمرشدات من قيادات القطاع الخاص وبين كفاءات من المجتمع العربي، في مسار شخصي للنمو والتطوّر المهني وتوسيع الآفاق. هو مساحة للتعلّم المتبادل وبناء علاقات ذات معنى وفرص مهنية، تجمع بين منهجية مجرَّبة للمرافقة الشخصية على مستوى العين، وحساسية ثقافية، وتطوير المهارات الشخصية. /  / لمن البرنامج؟ لمهنيين ومهنيات عرب مع لقب أكاديمي وخبرة ثلاث سنوات فأكثر، في بداية الطريق أو في منتصفها أو في مراحل متقدمة، ممن يطمحون إلى نمو شخصي ومهني ومنفتحون على التعلّم والإرشاد بين الثقافات. المرشدون والمرشدات قيادات ومدراء من القطاع الخاص بخبرة إدارية سبع سنوات فأكثر. /  / ماذا يقدّم؟ مرافقة شخصية من مدراء ومديرات كبار، خطة تطوير شخصية مركّزة على أهداف واضحة، وشبكة علاقات مهنية وتواصلًا مع قيادات عليا في الشركات. /  / مشبك مجتمع مهني من كو-إمباكت، يجمع منذ 2017 أكثر من 500 مهني ومهنية عرب من مختلف المجالات. للتفاصيل عن برنامج الإرشاد وطريقة الانضمام إليه يمكن التواصل مع فريق مشبك من صفحة التواصل. | برنامج الإرشاد الرائد في كو-إمباكت يربط بين مئات المرشدين والمرشدات من قيادات القطاع الخاص وبين كفاءات من المجتمع العربي، في مسار شخصي للنمو والتطوّر المهني وتوسيع الآفاق. هو مساحة للتعلّم المتبادل وبناء علاقات ذات معنى وفرص مهنية، تجمع بين منهجية مجرَّبة للمرافقة الشخصية من موقع الندّ للندّ، وحساسية ثقافية، وتطوير المهارات الشخصية. /  / لمن البرنامج؟ لمهنيين ومهنيات عرب مع لقب أكاديمي وخبرة ثلاث سنوات فأكثر، في بداية الطريق أو في منتصفها أو في مراحل متقدمة، ممن يطمحون إلى نمو شخصي ومهني ومنفتحون على التعلّم والإرشاد بين الثقافات. المرشدون والمرشدات قيادات ومدراء من القطاع الخاص بخبرة إدارية سبع سنوات فأكثر. /  / ماذا يقدّم؟ مرافقة شخصية من مدراء ومديرات كبار، خطة تطوير شخصية مركّزة على أهداف واضحة، وشبكة علاقات مهنية وتواصلًا مع قيادات عليا في الشركات. /  / مشبك مجتمع مهني من كو-إمباكت، يجمع منذ 2017 أكثر من 500 مهني ومهنية عرب من مختلف المجالات. للتفاصيل عن برنامج الإرشاد وطريقة الانضمام إليه يمكن التواصل مع فريق مشبك من صفحة التواصل. |
| site-settings-and-about-sections | PRINCIPLES_SECTION.primaryColorTitle2.ar | مختلفاً | مختلفًا |
| site-settings-and-about-sections | PRINCIPLES_SECTION.cards.2.title.ar | مجتمع حصري | مجتمع مختار |
| site-settings-and-about-sections | WHY_MASHBEK_SECTION.cta.buttonText.ar | قدّم طلب انضمام | تقديم طلب انضمام |
| site-settings-and-about-sections | ABOUT_PLATFORM_SECTION.description.ar | بدأ مشبك عام 2017 كمجموعة صغيرة داخل كو-إمباكت، واليوم يضم أكثر من 500 مهنيًا ومهنية عربًا من مجالات وصناعات مختلفة. ما يجمع الأعضاء هدف واضح: الوصول إلى مواقع القيادة والتأثير في القطاع الخاص، وأن يصبح نجاح كل عضو رصيدًا للمجتمع كله. | بدأ مشبك عام 2017 كمجموعة صغيرة داخل كو-إمباكت، واليوم يضم أكثر من 500 مهني ومهنية عرب من مجالات مختلفة. ما يجمع الأعضاء هدف واضح: الوصول إلى مواقع القيادة والتأثير في القطاع الخاص، وأن يصبح نجاح كل عضو رصيدًا للمجتمع كله. |
| site-settings-and-about-sections | ABOUT_PLATFORM_SECTION.secondaryColorSubtitle.ar | عضوًا وعضوة | عضو وعضوة |
| site-settings-and-about-sections | JOIN_CTA_SECTION.buttonText.ar | قدّم طلب انضمام | تقديم طلب انضمام |
| site-settings-and-about-sections | HERO_SECTION.primaryButtonText.ar | قدّم طلب انضمام | تقديم طلب انضمام |
| site-settings-and-about-sections | HERO_SECTION.statsLabel.ar | عضوًا وعضوة | عضو وعضوة |

Notes for the reviewers:
- **Glossary and gender rule**: now in `docs/DOMAIN-RULES.md` ("Arabic wording"). New Arabic text follows them.
- **Experience years** in Mashbakni's ready drafts use the counting rule ("12 سنة"); the Arabic templates take `{yearsText}`.
- **Admin overrides**: an email template an admin edited in Admin keeps the admin's text; only the default text changed.
- **Not changed**: WhatsApp templates at Meta, the SMS code text (Twilio), members' own words in the success stories, older texts no page shows.

## Help requests, job question, member card, profile preview, "Other" (15 Nov 2026, PLAN D69)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| app-shell-navigation | asks | changed | طلبات مساعدة | Help requests | בקשות עזרה |
| guidance | next.jobSearch.options.1 | changed | لا | No | לא |
| guidance | next.membersStarterCta | changed | نشر طلب مساعدة | Post a help request | פרסום בקשת עזרה |
| guidance | profile.asks | changed | طلبات مساعدة من {name} | Help requests from {name} | בקשות עזרה של {name} |
| landing-page | uses.asks.t | changed (public home page) | طلبات مساعدة | Help requests | בקשות עזרה |
| landing-page | uses.asks.d | changed | طلب مقابلة تجريبية أو مراجعة لسيرتك الذاتية من الأعضاء، والرد على طلب يمكنك المساعدة فيه. | Request a mock interview or a CV review from members, and answer a request you can help with. | מבקשים ראיון דמה או מעבר על קורות החיים, ועונים על בקשה שבה אפשר לעזור. |
| member-area | asks.mine | changed | طلباتي | My requests | הבקשות שלי |
| member-area | asks.titlePh | changed (the old example was cut on a phone) | مثلًا: مراجعة سيرتي الذاتية | e.g. Feedback on my CV | למשל: משוב על קורות החיים שלי |
| guidance | profile.preview | new | هكذا يرى الأعضاء ملفك. | This is how members see your profile. | כך חברות וחברים רואים את הפרופיל שלך. |
| member-area | asks.asks | changed | طلب مساعدة | Help request | בקשת עזרה |
| member-area | asks.empty | changed | لا طلبات مساعدة هنا بعد. | No help requests here yet. | עדיין אין כאן בקשות עזרה. |
| member-area | asks.newAsk | changed | طلب مساعدة | Ask for help | בקשת עזרה |
| member-area | asks.newOffer | changed | عرض مساعدة | Offer help | להציע עזרה |
| member-area | asks.offers | changed | عرض مساعدة | Offer | הצעה |
| member-area | asks.sub | changed | طلب مساعدة محددة من أعضاء مشبك، أو الرد على طلب يمكنك المساعدة فيه. | Ask members for specific help, or answer a request you can help with. | אפשר לבקש כאן עזרה ממוקדת מחברות וחברי משבק, או לענות על בקשה שבה אפשר לעזור. |
| member-area | asks.title | changed | طلبات مساعدة | Help requests | בקשות עזרה |
| member-area | nav.asks | changed | طلبات مساعدة | Help requests | בקשות עזרה |
| notify-vars | digest.asks | changed | طلبات مساعدة جديدة: {n} | New help requests: {n} | בקשות עזרה חדשות: {n} |
| notify-vars | digest.post | changed | طلب مساعدة قد يكون بإمكانك الرد عليه: «{t}» | A help request you may be able to answer: «{t}» | בקשת עזרה שאולי אפשר לעזור בה: «{t}» |
| notify-vars | monthly.replies | changed | ردود على طلبات مساعدة: {n} | Replies to help requests: {n} | תגובות לבקשות עזרה: {n} |
| onboarding | challenges.other | changed | تحدٍّ آخر، بكلماتك | Another challenge, in your own words | אתגר אחר, במילים שלך |
| onboarding | goals.other | changed | هدف آخر، بكلماتك | Another goal, in your own words | מטרה אחרת, במילים שלך |
| onboarding | jobs.options.1 | changed | لا | No | לא |
| onboarding | otherChip | new | غير ذلك | Other | אחר |
| templates | ask_reply.body | changed | أهلًا {name}، /  / وصلك ردّ من {from} على طلب المساعدة الذي نشرته: /  / “{message}” /  / إذا كان الرد مناسبًا، يمكنك التواصل من صفحة الرد. | Hi {name}, /  / {from} replied to your help request: /  / “{message}” /  / If it's a good fit, connect from the post page. | שלום {name}, /  / {from} הגיב/ה לבקשת העזרה שלך: /  / “{message}” /  / אם זה מתאים, אפשר ליצור קשר מעמוד הפוסט. |

Notes for the reviewers:
- **"بدّي / بقدر" is now "طلبات مساعدة"** (Help requests, בקשות עזרה): members did not understand the name. A post is always a request for help; "I can offer" is no longer a kind of post. What a member can help with stays on the profile and in the "kind of help" filter of the members list.
- **Job offers question**: yes or no. "فقط إن كانت استثنائية" is gone; members who had chosen it count as "yes".
- **"غير ذلك"** is a chip at the end of the goals and the challenges; it opens a field for the member's own words.
- **Profile preview**: "عرض ملفي كما يراه الأعضاء" (the string existed, the page did not).

## Recommended jobs for every member (15 Nov 2026, PLAN D70)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | rec.why.region | new (the reason on a job in the member's part of the country) | في منطقتك | In your part of the country | באזור שלך |

Notes for the reviewers:
- The home page block is "وظائف قد تهمّك" whenever jobs fit or are close to the profile; "أحدث الوظائف" shows only when no open job is close at all. No string changed for that.

## Event photo shown whole (15 Nov 2026, PLAN D71)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | uploads.coverHint | changed (the photo is no longer cut to 1600 x 900) | أي مقاس مناسب، أفقية كانت الصورة أو عمودية. تظهر كاملة دون قصّ. | Any shape works, wide or tall. The whole photo is shown, never cropped. | כל פורמט מתאים, לרוחב או לגובה. התמונה מוצגת במלואה, בלי חיתוך. |

## Arabic review of the live public pages, second pass (15 Nov 2026, PLAN D72)

Mostafa approved the 29 rows of "Live public pages, second pass" in the review document (https://claude.ai/artifact/56y2XvZwe2Ebn9CFKdPHim) as proposed. Arabic only, except row L1 (the FAQ answer said the join form has three steps; it has two since 10 Nov), which changes in English and Hebrew too. Row L27 (the quotation marks in the conference title) is an event text typed in Admin and is Mostafa's to change there. The stored texts follow by migration `0024`.

| Row | Where | Before | After |
|---|---|---|---|
| L2 | programs.title/body | عَ قد التحدّي | عَ قدّ التحدّي |
| L3 | programs.target_audience | ومنفتح على التعلّم والإرشاد بين الثقافات | وينفتح على التعلّم والإرشاد بين الثقافات |
| L6 | programs.summary | تدريب مكثّف مخصّص لمدراء في بداية طريقهم الإدارية ولمهنيين يشقّون طريقهم نحو أدوار إدارية في أماكن عملهم. | تدريب مكثّف لمدراء ومديرات في بداية الطريق الإدارية، ولمهنيين ومهنيات يتقدّمون نحو أدوار إدارية في أماكن عملهم. |
| L7 | programs.target_audience | مدراء في بداية طريقهم الإدارية | مدراء ومديرات في بداية الطريق الإدارية |
| L7 | programs.benefits | تشبيك مهني بين المشاركين | تشبيك مهني بين المشاركين والمشاركات |
| L8 | programs.summary | للمحاسبين والمدققين والمهنيين في عالم المالية. | للمحاسبين والمحاسبات ومدققي الحسابات والعاملين في المالية. |
| L8 | programs.target_audience | محاسبون ومدققو حسابات | محاسبون ومحاسبات ومدققو حسابات |
| L8 | programs.target_audience | مهنيون في المالية والرقابة المالية في القطاع الخاص | مهنيون ومهنيات في المالية والرقابة المالية |
| L8 | programs.benefits | تشبيك بين محاسبين وماليين | تشبيك بين أهل المحاسبة والمالية |
| L9 | programs.summary | تجمع مهنيين عربًا في عالم التكنولوجيا والهايتك لتبادل المعرفة، بناء علاقات مهنية، وتطوير الحضور القيادي في القطاع. | تجمع مهنيين ومهنيات عربًا في عالم الهايتك لتبادل المعرفة وبناء علاقات مهنية وتطوير الحضور القيادي في القطاع. |
| L9 | programs.target_audience | مهنيون عرب في البرمجة، البيانات، المنتج، الأمن السيبراني والتصميم | مهنيون ومهنيات في البرمجة والبيانات وإدارة المنتج والأمن السيبراني والتصميم |
| L9 | programs.benefits | تشبيك بين مهنيي الهايتك | تشبيك بين العاملين في الهايتك |
| L11 | programs.summary | برنامج يفتح المجال أمام أعضاء مشبك للقاء مدراء تنفيذيين من أبرز الشركات، والتعرّف على أفضل الممارسات في عالم القيادة التنفيذية، وبناء قنوات تواصل مباشرة مع قادة الصناعة. | برنامج يلتقي فيه أعضاء مشبك مدراء ومديرات تنفيذيين من شركات بارزة، يتعلّمون من تجربتهم في القيادة، ويبنون معهم علاقة مباشرة. |
| L11 | programs.body | في كل لقاء يتعرّف المشاركون والمشاركات على أفضل الممارسات في القيادة التنفيذية، ويبنون قنوات تواصل مباشرة مع قادة الصناعة. | في كل لقاء يتعلّم المشاركون والمشاركات من تجربتهم في القيادة، ويبنون معهم علاقة مباشرة. |
| L12 | programs.summary | ندوة تفاعلية مكثفة تهدف إلى تعزيز التواصل المهني وتقوية الروابط بين أعضاء مشبك. | ندوة تفاعلية مكثّفة تقرّب أعضاء مشبك بعضهم من بعض وتقوّي علاقاتهم المهنية. |
| L12 | programs.body | ندوة تفاعلية مكثّفة تهدف إلى تعزيز التواصل المهني وتقوية الروابط بين أعضاء مشبك. | ندوة تفاعلية مكثّفة تقرّب أعضاء مشبك بعضهم من بعض وتقوّي علاقاتهم المهنية. |
| L13 | programs.summary | ينظم مشبك خلال السنة ورشات، محاضرات ولقاءات تعليمية مخصصة لأعضاء مشبك وللجمهور الواسع، حول مهارات وأدوات ومعرفة مبتكرة من عوالم الإدارة والمسيرة المهنية. | ينظّم مشبك على مدار السنة ورشات ومحاضرات ولقاءات تعليمية، لأعضائه وللمهنيين والمهنيات من خارجه، عن مهارات وأدوات جديدة في الإدارة والمسيرة المهنية. |
| L14 | programs.target_audience | أعضاء مشبك والجمهور المهني الواسع | أعضاء مشبك ومهنيون ومهنيات من خارجه |
| L14 | programs.body | وبعضها مفتوح للجمهور المهني الواسع | وبعضها مفتوح للمهنيين والمهنيات من خارج المجتمع |
| L15 | programs.summary | فعالية يشارك فيها أعضاء مشبك بتحديات مهمة من أماكن عملهم، غالبًا ما تكون مشتركة ومتشابهة، ويتحاورون حولها بشكل جماعي ومنهجي لإيجاد حلول ومبادرات وآفاق عملية للتعامل معها. | لقاء يعرض فيه أعضاء مشبك تحديات حقيقية من أماكن عملهم، كثيرًا ما تكون مشتركة بينهم، ويناقشونها معًا بطريقة منظّمة للوصول إلى حلول ومبادرات عملية. |
| L15 | programs.body | حولها بشكل جماعي ومنهجي لإيجاد | حولها معًا بطريقة منظّمة لإيجاد |
| L16 | programs.summary/body | نشاط التشبيك المركزي والأهم لمجتمع مشبك خلال العام. | أكبر لقاء تشبيك لمجتمع مشبك في السنة. |
| L16 | programs.benefits | تشبيك مركزي على مستوى المجتمع | تشبيك على مستوى المجتمع كله |
| L17 | programs.body | ويعيد التأكيد على دور مشبك كمنصة تعزّز القيادة في القطاع الخاص | ويؤكّد دور مشبك منصّةً تعزّز القيادة في القطاع الخاص |
| L18 | programs.target_audience | مهنيون ومهنيات عرب مع لقب أكاديمي وخبرة 3 سنوات فأكثر (في بداية الطريق، متوسطو الخبرة وكبار) | مهنيون ومهنيات عرب يحملون شهادة جامعية وخبرة 3 سنوات فأكثر، في أي مرحلة من مسيرتهم |
| L18 | programs.benefits | مرافقة شخصية من مدراء كبار | مرافقة شخصية من مدراء ومديرات كبار |
| L18 | programs.body | لمهنيين ومهنيات عرب مع لقب أكاديمي وخبرة ثلاث سنوات فأكثر | لمهنيين ومهنيات عرب يحملون شهادة جامعية وخبرة ثلاث سنوات فأكثر |
| L22 | programs.benefits | حواريات مع CFOs وخبراء | حواريات مع مدراء ومديرات ماليين وخبراء |
| L23 | programs.title | تكLead | تكLEAD |
| L25 | programs.body | أكثر من 500 مهني ومهنية عرب من مختلف المجالات. | أكثر من 500 من المهنيين والمهنيات العرب من مختلف المجالات. |
| L1 | faqs.answer | النموذج قصير ومن ثلاث مراحل: المعلومات الأساسية، ثم الخلفية المهنية، ثم تفضيلات التواصل، ويستغرق بضع دقائق. | النموذج قصير من خطوتين: عملك وخبرتك، ثم بياناتك الأساسية، ويستغرق بضع دقائق. |
| L1 | faqs.answer | It is a short form in three steps (basic information, your professional background, then your contact preferences) that takes a few minutes. | It is a short form in two steps (your work and experience, then your basic details) that takes a few minutes. |
| L1 | faqs.answer | זה טופס קצר בשלושה שלבים: פרטים בסיסיים, רקע מקצועי ואז העדפות יצירת קשר, וזה לוקח כמה דקות. | זה טופס קצר בשני שלבים: העבודה והניסיון שלך, ואז הפרטים הבסיסיים, וזה לוקח כמה דקות. |
| L23 | faqs.answer | تكLead | تكLEAD |
| L4 | member_reviews.name | رلى ابو ظلام | رلى أبو ظلام |
| L10 | site_settings.value | بدأ مشبك عام 2017 كمجموعة صغيرة داخل كو-إمباكت، واليوم يضم أكثر من 500 مهني ومهنية عرب من مجالات مختلفة. | بدأ مشبك عام 2017 مجموعةً صغيرة داخل كو-إمباكت، واليوم يضم أكثر من 500 من المهنيين والمهنيات العرب من مجالات مختلفة. |
| L5 | site_settings.value | في مشبك لا تختار بين الانتماء لمجتمع والتقدّم المهني. | في مشبك لا حاجة إلى الاختيار بين الانتماء إلى مجتمع والتقدّم المهني. |
| L19 | site_settings.value | علاقات مهنية ذات جودة | علاقات مهنية متينة |
| L19 | site_settings.value | صلات حقيقية بين المهنيين تتجاوز تبادل البطاقات إلى علاقات ذات أثر. | صلات حقيقية بين الأعضاء تتجاوز تبادل البطاقات إلى علاقات لها أثر. |
| L19 | site_settings.value | برامج مبنية على احتياج | برامج تبدأ من حاجة الأعضاء |
| L19 | site_settings.value | كل برنامج وفعالية نطلقها تنطلق من احتياجات يطرحها الأعضاء أنفسهم. | كل برنامج وفعالية يبدآن من حاجة يطرحها الأعضاء أنفسهم. |
| L20 | site_settings PRINCIPLES_SECTION title (ar) | ما يجعل مشبك مختلفًا | مبادئنا |
| L21 | public-site programs.all | جميع البرامج | كل البرامج |
| L24 | public-site programs.pageSub | مسارات مهنية تساعد على الترقية وتغيير المسار المهني وزيادة التأثير. | برامج تساعد على الترقية وتغيير المسار المهني وتوسيع التأثير. |
| L26 | landing-page (the demo, last line) | يتغيّر ترتيب الأعضاء يوميًا لتوزيع الطلبات بعدل | يتغيّر ترتيب الأعضاء يوميًا لتوزيع الطلبات بالعدل |
| L28 | public-site programs.titleA + titleB | برامج صُممت لرفع سقف التوقعات | برامج صُمّمت لترفع السقف |
| L29 | public-site cta.a + b + c | انطلاقة رحلتك المهنية معنا | خطوتك المهنية التالية تبدأ هنا |

## The member's own card in the members list (15 Nov 2026, PLAN D74)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | find.you | new (the mark on the member's own card) | أنت | You | הפרופיל שלך |

## Join form: kept answers and LinkedIn help (15 Nov 2026, PLAN D75)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| public-site | application.linkedinHow | new | في LinkedIn: ملفك الشخصي، ثم النقاط الثلاث، ثم «نسخ الرابط». يكفي أيضًا اسم الملف كما يظهر في آخر الرابط. | In LinkedIn: your profile, then the three dots, then "Copy link". The profile name at the end of the link is enough too. | בלינקדאין: הפרופיל שלך, שלוש הנקודות, ואז "העתקת קישור". אפשר גם רק את שם הפרופיל שבסוף הקישור. |
| public-site | application.linkedinOpen | new | فتح ملفي في LinkedIn | Open my LinkedIn profile | פתיחת הפרופיל שלי בלינקדאין |
| public-site | application.linkedinBad | new | هذا ليس رابط ملف على LinkedIn. مثال: linkedin.com/in/your-name | This is not a LinkedIn profile link. Example: linkedin.com/in/your-name | זה לא קישור לפרופיל בלינקדאין. לדוגמה: linkedin.com/in/your-name |
| public-site | application.draftRestored | new | أعدنا ما كتبته في زيارتك السابقة. | We brought back what you wrote on your last visit. | החזרנו את מה שכתבת בביקור הקודם. |
| public-site | application.draftClear | new | البدء من جديد | Start over | להתחיל מחדש |

## First WhatsApp message after an accepted chat request (15 Nov 2026, PLAN D76)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| app-dictionary | app.connections.waAsked | new (sent by the member who asked) | مرحبًا {name}، معك {who}. تواصلنا عبر مشبك، وشكرًا على قبول طلب الدردشة. متى يناسبك أن نتحدث؟ | Hi {name}, this is {who}. We connected on Mashbak, and thank you for accepting my chat request. When would be a good time to talk? | היי {name}, כאן {who}. התחברנו דרך משבק, ותודה על אישור בקשת השיחה. מתי נוח לך שנדבר? |
| app-dictionary | app.connections.waAccepted | new (sent by the member who accepted) | مرحبًا {name}، معك {who}. تواصلنا عبر مشبك، وقبلت طلب الدردشة. متى يناسبك أن نتحدث؟ | Hi {name}, this is {who}. We connected on Mashbak, and I accepted your chat request. When would be a good time to talk? | היי {name}, כאן {who}. התחברנו דרך משבק, ואישרתי את בקשת השיחה. מתי נוח לך שנדבר? |
| app-dictionary | app.connections.waWhoWork | new | {me}، {role} في {company} | {me}, {role} at {company} | {me}, {role} ב-{company} |
| app-dictionary | app.connections.waWhoRole | new | {me}، {role} | {me}, {role} | {me}, {role} |
| app-dictionary | app.connections.waText | changed in en and he (no emoji); the fallback when a name is missing | مرحبًا، تواصلنا عبر مشبك | Hi, we connected on Mashbak | היי, התחברנו דרך משבק |

## Mashbakni: starter questions and "from my experience" (15 Nov 2026, PLAN D77)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| assistant | chat.suggestions.4 | new | كيف يبدو العمل في إدارة المنتج، ومن يعمل فيه من الأعضاء؟ | What is working in product management like, and which members do it? | איך נראית עבודה בניהול מוצר, ומי מהחברים עוסק בזה? |
| assistant | chat.suggestions.5 | new | أفكر في تغيير مجالي. من أين أبدأ، ومن سبقني إلى ذلك؟ | I am thinking of changing fields. Where do I start, and who has done it? | יש לי מחשבות על שינוי תחום. מאיפה מתחילים, ומי כבר עשה את זה? |
| guidance | next.insight.title | new | من تجربتي | From my experience | מהניסיון שלי |
| guidance | next.insight.label | new | من تجربتك: ما الذي تتمنى لو عرفته قبل دخول دورك أو مجالك؟ | From your experience: what do you wish you had known before starting your role or field? | מהניסיון שלך: מה היה טוב לדעת לפני הכניסה לתפקיד או לתחום? |
| guidance | next.insight.hint | new | اختياري. يظهر في ملفك، ويستعين به مشبكني مع ذكر اسمك عند سؤال عن دورك. | Optional. Shown on your profile, and Mashbakni may quote it with your name when someone asks about your role. | לא חובה. מופיע בפרופיל שלך, ומשבקני יכול לצטט אותו בשמך כששואלים על התפקיד שלך. |
| guidance | next.insight.ph | new | مثلًا: في إدارة المنتج، الإصغاء للعملاء أهم من أي أداة. | e.g. In product management, listening to customers matters more than any tool. | למשל: בניהול מוצר, הקשבה ללקוחות חשובה יותר מכל כלי. |

## One recommended job and a line to Mashbakni (15 Nov 2026, PLAN D78)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | rec.jobsMore | new (under the recommended job) | وظائف أخرى تناسبك؟ مشبكني يبحث معك في كل الوظائف المفتوحة. | More jobs like this? Mashbakni can look through every open job with you. | עוד משרות כאלה? משבקני יחפש איתך בכל המשרות הפתוחות. |
| guidance | rec.jobsNone | new (when no open job is close) | لا توجد الآن وظيفة مفتوحة قريبة من دورك. مشبكني يبحث معك في كل الوظائف المفتوحة. | No open job is close to your role right now. Mashbakni can look through every open job with you. | כרגע אין משרה פתוחה שקרובה לתפקיד שלך. משבקני יחפש איתך בכל המשרות הפתוחות. |
| guidance | rec.jobsAskButton | new | سؤال مشبكني | Ask Mashbakni | לשאול את משבקני |
| guidance | rec.jobsAsk | new (the question written in Mashbakni's box; the member sends it) | ما الوظائف المفتوحة الأقرب إلى دوري ومجالي؟ | Which open jobs are closest to my role and field? | אילו משרות פתוחות הכי קרובות לתפקיד ולתחום שלי? |
| guidance | rec.why.industry | new (reason on a job row) | في قطاع شركتك | Same industry as your company | באותו ענף כמו החברה שלך |
| guidance | rec.forYouSub | changed | بحسب ملفك: دورك، مجالك، شركتك والنبذة عنك. | Based on your profile: your role, field, company and "About you". | לפי הפרופיל שלך: התפקיד, התחום, החברה ו"קצת עליך". |

## CV in job matching and the profile completion bar (15 Nov 2026, PLAN D81)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | rec.why.cv | new (reason on a job row) | قريبة من خبرتك في سيرتك الذاتية | Close to the experience in your CV | קרוב לניסיון שבקורות החיים שלך |
| guidance | next.completion.title | new | إكمال الملف | Finish your profile | השלמת הפרופיל |
| guidance | next.completion.why | new | كلما اكتمل ملفك، كانت الوظائف والأشخاص المقترحون أقرب إليك. | The fuller your profile, the closer the jobs and people we suggest. | ככל שהפרופיל מלא יותר, המשרות והאנשים שנציע יתאימו לך יותר. |
| guidance | next.completion.missing | new | الناقص: {x} | Still missing: {x} | חסר: {x} |
| guidance | next.completion.done | new | ملفك مكتمل | Your profile is complete | הפרופיל שלך מלא |
| guidance | next.completion.items.role | new | دورك الحالي | Your current role | התפקיד הנוכחי |
| guidance | next.completion.items.field | new | مجالك | Your field | התחום שלך |
| guidance | next.completion.items.bio | new | نبذة عنك | About you | קצת עליך |
| guidance | next.completion.items.cv | new | السيرة الذاتية | Your CV | קורות חיים |
| guidance | next.completion.items.interests | new | اهتماماتك | Your interests | תחומי העניין שלך |
| guidance | next.completion.items.help | new | مجالات المساعدة | What you can help with | במה אפשר לעזור |
| guidance | next.completion.items.city | new | مدينتك | Your city | העיר שלך |
| guidance | next.completion.items.years | new | سنوات الخبرة | Years of experience | שנות ניסיון |
| guidance | next.completion.items.photo | new | صورتك | Your photo | התמונה שלך |
| guidance | next.completion.items.linkedin | new | LinkedIn | LinkedIn | LinkedIn |
| guidance | next.completion.items.companyLink | new | ربط ملفك بشركتك | Link your profile to your company | קישור הפרופיל לחברה שלך |

## 15 Nov 2026: phone-list WhatsApp campaign (D79)

A new tab on Notifications for the admin (حملة واتساب). Mostafa asked for it to send the Boost Up invitation to 68 people from partner companies.

| File | Key | Change | AR | EN | HE |
|---|---|---|---|---|---|
| admin | notifications.campaign.tab | new | حملة واتساب | WhatsApp campaign | קמפיין וואטסאפ |
| admin | notifications.campaign.title | new | رسالة واتساب لقائمة أرقام | WhatsApp message to a phone list | הודעת וואטסאפ לרשימת מספרים |
| admin | notifications.campaign.intro | new | إرسال قالب معتمد من Meta إلى قائمة أرقام، لأعضاء وغير أعضاء. الاسم الأول يملأ {{1}} في القالب. | Send an approved Meta template to a list of numbers, members or not. The first name fills {{1}} in the template. | שליחת תבנית מאושרת של Meta לרשימת מספרים, של חברות וחברים ושל מי שאינם חברים. השם הפרטי ממלא את {{1}} בתבנית. |
| admin | notifications.campaign.template | new | اسم القالب في Meta | Template name in Meta | שם התבנית ב-Meta |
| admin | notifications.campaign.templateHint | new | كما يظهر في WhatsApp Manager، مثلًا boost_up_registration. يجب أن يكون القالب معتمدًا. | As shown in WhatsApp Manager, for example boost_up_registration. The template must be approved. | כפי שמופיע ב-WhatsApp Manager, למשל boost_up_registration. התבנית צריכה להיות מאושרת. |
| admin | notifications.campaign.lang | new | لغة القالب | Template language | שפת התבנית |
| admin | notifications.campaign.image | new | صورة رأس الرسالة (اختياري) | Header image (optional) | תמונת כותרת (לא חובה) |
| admin | notifications.campaign.imageHint | new | فقط إذا كان رأس القالب صورة. JPEG أو PNG. | Only when the template's header is an image. JPEG or PNG. | רק כשהכותרת של התבנית היא תמונה. JPEG או PNG. |
| admin | notifications.campaign.imageUpload | new | رفع صورة | Upload image | העלאת תמונה |
| admin | notifications.campaign.imageUploading | new | جارٍ الرفع | Uploading | מעלה |
| admin | notifications.campaign.imageError | new | تعذّر رفع الصورة. | The image could not be uploaded. | לא ניתן היה להעלות את התמונה. |
| admin | notifications.campaign.imageRemove | new | إزالة الصورة | Remove image | הסרת התמונה |
| admin | notifications.campaign.list | new | قائمة الأرقام | Phone list | רשימת מספרים |
| admin | notifications.campaign.listHint | new | سطر لكل شخص: الرقم ثم الاسم الأول، بينهما فاصلة. يمكن لصق ملف CSV من Google Sheets أو Excel. | One line per person: the number, then the first name, separated by a comma. You can paste a CSV from Google Sheets or Excel. | שורה לכל אדם: המספר ואחריו השם הפרטי, מופרדים בפסיק. אפשר להדביק CSV מ-Google Sheets או מ-Excel. |
| admin | notifications.campaign.listFile | new | تحميل ملف CSV | Load a CSV file | טעינת קובץ CSV |
| admin | notifications.campaign.countValid | new | أرقام جاهزة للإرسال: {n} | Numbers ready to send: {n} | מספרים מוכנים לשליחה: {n} |
| admin | notifications.campaign.countInvalid | new | أسطر لم تُقرأ (رقم أو اسم ناقص): {lines} | Lines not read (number or name missing): {lines} | שורות שלא נקראו (חסר מספר או שם): {lines} |
| admin | notifications.campaign.countDup | new | أرقام مكررة لم تُضَف: {n} | Repeated numbers left out: {n} | מספרים כפולים שלא נוספו: {n} |
| admin | notifications.campaign.countTruncated | new | القائمة أطول من {max}، والباقي لن يُرسل. | The list is longer than {max}; the rest will not be sent. | הרשימה ארוכה מ-{max}, והשאר לא יישלח. |
| admin | notifications.campaign.testPhone | new | رقمك للتجربة | Your number for the test | המספר שלך לבדיקה |
| admin | notifications.campaign.testBtn | new | إرسال تجربة لرقمي | Send a test to my number | שליחת בדיקה למספר שלי |
| admin | notifications.campaign.confirm | new | تأكيد الإرسال إلى {n} من الأرقام | I confirm sending to {n} numbers | אישור שליחה ל-{n} מספרים |
| admin | notifications.campaign.sendBtn | new | إرسال للقائمة | Send to the list | שליחה לרשימה |
| admin | notifications.campaign.simWarn | new | واتساب في وضع المحاكاة: لن تُرسل أي رسالة فعليًا حتى تتم إضافة WHATSAPP_TOKEN و WHATSAPP_PHONE_NUMBER_ID. | WhatsApp is simulated: no message is really sent until WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are added. | וואטסאפ במצב הדמיה: שום הודעה לא נשלחת בפועל עד שיתווספו WHATSAPP_TOKEN ו-WHATSAPP_PHONE_NUMBER_ID. |
| admin | notifications.campaign.night | new | تُرسل رسائل القائمة بين 08:00 و 22:00، وما يُطلب ليلًا ينتظر الصباح. | List messages go out between 08:00 and 22:00; anything sent at night waits for the morning. | הודעות הרשימה נשלחות בין 08:00 ל-22:00, ומה שנשלח בלילה ממתין לבוקר. |
| admin | notifications.campaign.testResult.sent | new | أُرسلت التجربة إلى رقمك. | The test was sent to your number. | הבדיקה נשלחה למספר שלך. |
| admin | notifications.campaign.testResult.simulated | new | سُجّلت التجربة كمحاكاة، دون إرسال فعلي. | The test was recorded as simulated, not really sent. | הבדיקה נרשמה כהדמיה, בלי שליחה בפועל. |
| admin | notifications.campaign.testResult.failed | new | فشلت التجربة. التفاصيل في سجل الإرسال. | The test failed. Details are in the send log. | הבדיקה נכשלה. הפרטים ביומן השליחה. |
| admin | notifications.campaign.testResult.duplicate | new | أُرسلت هذه التجربة من قبل. | This test was already sent. | הבדיקה הזו כבר נשלחה. |
| admin | notifications.campaign.queued | new | أُضيفت رسائل إلى طابور الإرسال: {n}. الحالة في جدول الحملات أدناه. | Messages added to the send queue: {n}. Status in the campaigns table below. | הודעות שנוספו לתור השליחה: {n}. הסטטוס בטבלת הקמפיינים למטה. |
| admin | notifications.campaign.queuedSim | new | سُجّلت رسائل كمحاكاة، دون إرسال فعلي: {n} | Messages recorded as simulated, not really sent: {n} | הודעות שנרשמו כהדמיה, בלי שליחה בפועל: {n} |
| admin | notifications.campaign.duplicate | new | أُرسلت هذه الحملة من قبل. | This campaign was already sent. | הקמפיין הזה כבר נשלח. |
| admin | notifications.campaign.errors.template | new | اسم القالب غير صالح: أحرف إنجليزية صغيرة وأرقام و _ فقط. | Invalid template name: lowercase English letters, digits and _ only. | שם תבנית לא תקין: אותיות אנגליות קטנות, ספרות ו-_ בלבד. |
| admin | notifications.campaign.errors.lang | new | رمز اللغة غير صالح، مثلًا ar. | Invalid language code, for example ar. | קוד שפה לא תקין, למשל ar. |
| admin | notifications.campaign.errors.image | new | رابط الصورة غير صالح. يُرجى رفع الصورة من جديد. | Invalid image link. Please upload the image again. | קישור התמונה לא תקין. יש להעלות את התמונה שוב. |
| admin | notifications.campaign.errors.list | new | لا توجد في القائمة أرقام صالحة. | The list has no valid numbers. | אין ברשימה מספרים תקינים. |
| admin | notifications.campaign.errors.phone | new | رقم التجربة غير صالح. | The test number is not valid. | מספר הבדיקה לא תקין. |
| admin | notifications.campaign.errors.confirm | new | يُرجى تأكيد عدد المستلمين من جديد. | Please confirm the number of recipients again. | יש לאשר שוב את מספר הנמענים. |
| admin | notifications.campaign.errors.failed | new | حدث خطأ، ولم يُرسل شيء. | Something went wrong; nothing was sent. | משהו השתבש, ושום דבר לא נשלח. |
| admin | notifications.campaign.history | new | الحملات السابقة | Past campaigns | קמפיינים קודמים |
| admin | notifications.campaign.historyEmpty | new | لا حملات بعد. | No campaigns yet. | אין קמפיינים עדיין. |
| admin | notifications.campaign.cols.when | new | الوقت | When | מתי |
| admin | notifications.campaign.cols.template | new | القالب | Template | תבנית |
| admin | notifications.campaign.cols.total | new | المستلمون | Recipients | נמענים |
| admin | notifications.campaign.cols.sent | new | أُرسلت | Sent | נשלחו |
| admin | notifications.campaign.cols.delivered | new | وصلت | Delivered | נמסרו |
| admin | notifications.campaign.cols.read | new | قُرئت | Read | נקראו |
| admin | notifications.campaign.cols.failed | new | فشلت | Failed | נכשלו |
| admin | notifications.campaign.cols.pending | new | بالانتظار | Waiting | ממתינות |


## WhatsApp inbox in Admin (16 Nov 2026, PLAN D83)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | notifications.inbox.tab | new | المحادثات | Conversations | שיחות |
| admin | notifications.inbox.title | new | محادثات واتساب | WhatsApp conversations | שיחות וואטסאפ |
| admin | notifications.inbox.intro | new | ردود الناس وتفاعلاتهم على رسائل واتساب من مشبك، وردودك عليهم. | People's replies and reactions to Mashbak's WhatsApp messages, and your answers. | תגובות של אנשים להודעות הוואטסאפ של משבק, והתשובות שלך. |
| admin | notifications.inbox.empty | new | لا محادثات بعد. | No conversations yet. | עדיין אין שיחות. |
| admin | notifications.inbox.emptyHint | new | حين يرد أحد على رسالة واتساب من مشبك، تظهر رسالته هنا. | When someone replies to a WhatsApp message from Mashbak, it shows up here. | כשמישהו עונה להודעת וואטסאפ ממשבק, ההודעה מופיעה כאן. |
| admin | notifications.inbox.pick | new | اختر محادثة من القائمة. | Choose a conversation from the list. | בחירת שיחה מהרשימה. |
| admin | notifications.inbox.back | new | كل المحادثات | All conversations | כל השיחות |
| admin | notifications.inbox.reply | new | نص الرد | Write your reply | כתיבת תשובה |
| admin | notifications.inbox.send | new | إرسال | Send | שליחה |
| admin | notifications.inbox.failed | new | لم يُرسل الرد. حاول مرة أخرى بعد قليل. | The reply was not sent. Try again in a moment. | התשובה לא נשלחה. כדאי לנסות שוב בעוד רגע. |
| admin | notifications.inbox.window | new | مضى أكثر من 24 ساعة على آخر رسالة وصلت في هذه المحادثة، وواتساب لا يسمح بالرد بنص حر بعدها. يمكن إرسال قالب معتمد من تبويب حملة واتساب. | More than 24 hours have passed since the last message in this conversation, and WhatsApp does not allow a free-text reply after that. You can send an approved template from the WhatsApp campaign tab. | עברו יותר מ-24 שעות מההודעה האחרונה שהתקבלה בשיחה, ווואטסאפ לא מאפשר תשובה בטקסט חופשי אחרי זה. אפשר לשלוח תבנית מאושרת מלשונית קמפיין וואטסאפ. |
| admin | notifications.inbox.simulated | new | واتساب في وضع المحاكاة: حُفظ الرد ولم يُرسل. | WhatsApp is simulated: the reply was saved, not sent. | וואטסאפ במצב סימולציה: התשובה נשמרה ולא נשלחה. |
| admin | notifications.inbox.invalid | new | اكتب نص الرد. | Write the reply text. | יש לכתוב את נוסח התשובה. |
| admin | notifications.inbox.member | new | ملف في مشبك | Profile on Mashbak | פרופיל במשבק |
| admin | notifications.inbox.template | new | قالب: {name} | Template: {name} | תבנית: {name} |
| admin | notifications.inbox.reacted | new | تفاعل: {emoji} | Reaction: {emoji} | תגובה: {emoji} |
| admin | notifications.inbox.you | new | مشبك | Mashbak | משבק |
| admin | notifications.inbox.unread | new | غير مقروءة | unread | לא נקראו |
| admin | notifications.inbox.statuses.sent | new | أُرسلت | Sent | נשלחה |
| admin | notifications.inbox.statuses.delivered | new | وصلت | Delivered | נמסרה |
| admin | notifications.inbox.statuses.read | new | قُرئت | Read | נקראה |
| admin | notifications.inbox.statuses.failed | new | لم تصل | Not delivered | לא נמסרה |
| admin | notifications.inbox.statuses.simulated | new | محاكاة | Simulated | סימולציה |
| admin | notifications.inbox.statuses.pending | new | في الانتظار | Waiting | בהמתנה |
| admin | notifications.inbox.kinds.image | new | صورة | Photo | תמונה |
| admin | notifications.inbox.kinds.audio | new | رسالة صوتية | Voice message | הודעה קולית |
| admin | notifications.inbox.kinds.video | new | فيديو | Video | וידאו |
| admin | notifications.inbox.kinds.document | new | ملف | File | קובץ |
| admin | notifications.inbox.kinds.sticker | new | ملصق | Sticker | מדבקה |
| admin | notifications.inbox.kinds.location | new | موقع | Location | מיקום |
| admin | notifications.inbox.kinds.contacts | new | جهة اتصال | Contact | איש קשר |
| admin | notifications.inbox.kinds.other | new | رسالة | Message | הודעה |
| admin | notifications.inbox.kinds.text | new | رسالة | Message | הודעה |
| admin | notifications.inbox.kinds.reaction | new | تفاعل | Reaction | תגובה |
| admin | notifications.inbox.kinds.button | new | زر | Button | כפתור |
| admin | notifications.inbox.kinds.interactive | new | اختيار | Choice | בחירה |
| admin | notifications.inbox.mediaHint | new | الملفات تبقى لدى واتساب ولا تظهر هنا. | Files stay with WhatsApp and are not shown here. | הקבצים נשארים בוואטסאפ ולא מוצגים כאן. |

## Event attendance tab in Admin (16 Nov 2026, PLAN D84)

The WhatsApp acknowledgments sent after a button press are in `src/server/notify/event-wa-rules.ts` (`ACK_AR`, Arabic only, like the templates).

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | events.attendance.tab | new | الحضور | Attendance | נוכחות |
| admin | events.attendance.registered | new | مسجّلون | Registered | רשומים |
| admin | events.attendance.confirmed | new | تأكيد الحضور | Confirmed | אישורי הגעה |
| admin | events.attendance.declined | new | اعتذارات | Declined | ביטולים |
| admin | events.attendance.noAnswer | new | بلا رد | No answer | ללא מענה |
| admin | events.attendance.waitlist | new | قائمة الانتظار | Waitlist | רשימת המתנה |
| admin | events.attendance.came | new | حضروا | Came | הגיעו |
| admin | events.attendance.showRate | new | نسبة الحضور في هذه الفعالية: {n}% | Show rate for this event: {n}% | שיעור ההגעה לאירוע הזה: {n}% |
| admin | events.attendance.pastRate | new | في الفعاليات السابقة التي سُجّل فيها الحضور عند الباب، حضر {n}% ممن حجزوا مقعدًا. | At past events with check-in at the door, {n}% of those who held a seat came. | באירועים קודמים עם רישום נוכחות בכניסה הגיעו {n}% ממי ששמרו מקום. |
| admin | events.attendance.overbook | new | لامتلاء {cap} مقعدًا يمكن قبول نحو {n} تسجيلات إضافية، بعرض مقاعد على قائمة الانتظار. | To fill {cap} seats you could accept about {n} extra registrations, by offering seats to the waitlist. | כדי למלא {cap} מקומות אפשר לקבל כ-{n} הרשמות נוספות, בהצעת מקומות לרשימת ההמתנה. |
| admin | events.attendance.pastNone | new | لا توجد بعد فعاليات سابقة سُجّل فيها الحضور عند الباب، لذلك لا توجد نسبة للمقارنة. | No past event has check-in data yet, so there is no rate to compare with. | עדיין אין אירועים קודמים עם רישום נוכחות בכניסה, ולכן אין שיעור להשוואה. |
| admin | events.attendance.messagesTitle | new | رسائل واتساب مع أزرار | WhatsApp messages with buttons | הודעות וואטסאפ עם כפתורים |
| admin | events.attendance.messagesSub | new | كل رسالة تصل مرة واحدة لكل شخص. الرد بالأزرار يحدّث الأرقام هنا تلقائيًا، ويظهر أيضًا في المحادثات مع رد قصير. | Each message reaches each person once. Button answers update the numbers here automatically and also appear in Conversations with a short reply. | כל הודעה מגיעה פעם אחת לכל אדם. תשובה בכפתור מעדכנת את המספרים כאן אוטומטית ומופיעה גם בשיחות עם תשובה קצרה. |
| admin | events.attendance.templatesNote | new | الرسائل تستخدم قوالب Meta المعتمدة بالعربية. ما دام القالب قيد المراجعة لدى Meta لا تصل رسائله، ويظهر ذلك في سجل الإرسال. | The messages use the approved Arabic Meta templates. While a template is still in review at Meta its messages are not delivered, and the delivery log shows it. | ההודעות משתמשות בתבניות Meta מאושרות בערבית. כל עוד תבנית בבדיקה ב-Meta ההודעות שלה לא נמסרות, וזה מופיע ביומן השליחה. |
| admin | events.attendance.notPublished | new | الرسائل متاحة للفعاليات المنشورة فقط. | Messages are available for published events only. | ההודעות זמינות לאירועים שפורסמו בלבד. |
| admin | events.attendance.steps.confirm.title | new | طلب تأكيد الحضور | Ask to confirm | בקשת אישור הגעה |
| admin | events.attendance.steps.confirm.hint | new | للمسجّلين الذين لم يردّوا بعد. الأنسب قبل الفعالية بثلاثة أيام. | For registered members who have not answered yet. Best three days before the event. | לרשומים שעדיין לא ענו. עדיף שלושה ימים לפני האירוע. |
| admin | events.attendance.steps.tomorrow.title | new | تذكير قبل يوم مع الخريطة | Day-before reminder with the map | תזכורת יום לפני עם מפה |
| admin | events.attendance.steps.tomorrow.hint | new | لكل المسجّلين ما عدا من اعتذروا. | For everyone registered except those who declined. | לכל הרשומים חוץ ממי שביטלו. |
| admin | events.attendance.steps.seat_offer.title | new | عرض مقعد على قائمة الانتظار | Offer a seat to the waitlist | הצעת מקום לרשימת ההמתנה |
| admin | events.attendance.steps.seat_offer.hint | new | لأوائل المنتظرين. القبول يحجز المقعد حتى لو تجاوز السعة، وهكذا يُعوَّض من لا يحضرون. | For the first people waiting. Accepting books the seat even past the capacity, which makes up for no-shows. | לראשונים בהמתנה. קבלה שומרת את המקום גם מעבר לקיבולת, וכך מפצים על מי שלא מגיעים. |
| admin | events.attendance.steps.thanks.title | new | شكر وسؤال عن الرأي | Thanks and a feedback question | תודה ושאלת משוב |
| admin | events.attendance.steps.thanks.hint | new | لمن حضروا، بعد الفعالية. | For those who came, after the event. | למי שהגיעו, אחרי האירוע. |
| admin | events.attendance.steps.missed.title | new | سؤال من لم يحضروا | Ask those who did not come | שאלה למי שלא הגיעו |
| admin | events.attendance.steps.missed.hint | new | لمن حجزوا ولم يحضروا، بعد الفعالية. | For those who held a seat and did not come, after the event. | למי ששמרו מקום ולא הגיעו, אחרי האירוע. |
| admin | events.attendance.willGet | new | سيصل إلى: {n} | Will reach: {n} | יגיע אל: {n} |
| admin | events.attendance.sentStats | new | أُرسلت: {n}، وصلت: {d}، قُرئت: {r} | Sent: {n}, delivered: {d}, read: {r} | נשלחו: {n}, נמסרו: {d}, נקראו: {r} |
| admin | events.attendance.send | new | إرسال | Send | שליחה |
| admin | events.attendance.seats | new | عدد المقاعد | Seats | מספר מקומות |
| admin | events.attendance.hours | new | مدة حجز المقعد (ساعات) | Hold the seat for (hours) | שמירת המקום (שעות) |
| admin | events.attendance.queued | new | أُضيفت رسائل إلى قائمة الإرسال: {n}. تُرسل خلال دقائق، ما عدا بين 22:00 و08:00. | Messages added to the send queue: {n}. They go out within minutes, except between 22:00 and 08:00. | הודעות שנוספו לתור השליחה: {n}. הן יוצאות תוך דקות, חוץ מבין 22:00 ל-08:00. |
| admin | events.attendance.autoTitle | new | الإرسال التلقائي | Automatic sending | שליחה אוטומטית |
| admin | events.attendance.autoSub | new | عند تفعيله: طلب التأكيد قبل الفعالية بثلاثة أيام، والتذكير قبلها بيوم بدل تذكير واتساب العادي، وبعدها الشكر وسؤال من لم يحضروا إن سُجّل الحضور عند الباب. | When on: the confirmation request three days before, the reminder the day before instead of the usual WhatsApp reminder, and after the event the thanks and the question to those who did not come, if the door checked people in. | כשהיא פעילה: בקשת אישור שלושה ימים לפני, תזכורת יום לפני במקום תזכורת הוואטסאפ הרגילה, ואחרי האירוע תודה ושאלה למי שלא הגיעו, אם נרשמה נוכחות בכניסה. |
| admin | events.attendance.autoOn | new | الحالة: مفعّل | Status: on | מצב: פעיל |
| admin | events.attendance.autoOff | new | الحالة: متوقف | Status: off | מצב: כבוי |
| admin | events.attendance.autoStart | new | تفعيل الإرسال التلقائي | Turn on automatic sending | הפעלת שליחה אוטומטית |
| admin | events.attendance.autoStop | new | إيقاف الإرسال التلقائي | Turn off automatic sending | עצירת שליחה אוטומטית |
| admin | events.attendance.feedbackTitle | new | رأي الحضور | Feedback from those who came | משוב המשתתפים |
| admin | events.attendance.feedback.great | new | مفيد جدًا | Very useful | מועיל מאוד |
| admin | events.attendance.feedback.ok | new | مفيد إلى حد ما | Somewhat useful | מועיל במידה מסוימת |
| admin | events.attendance.feedback.improve | new | يحتاج تحسينًا | Needs improvement | דורש שיפור |
| admin | events.attendance.absenceTitle | new | أسباب الغياب | Reasons for missing it | סיבות להיעדרות |
| admin | events.attendance.absence.emergency | new | ظرف طارئ | Emergency | מקרה חירום |
| admin | events.attendance.absence.timing | new | الموعد لم يناسب | The time did not suit | המועד לא התאים |
| admin | events.attendance.absence.forgot | new | نسيان الموعد | Forgot | שכחה |
| admin | events.attendance.repeatTitle | new | حجزوا ولم يحضروا مرتين أو أكثر | Held a seat and did not come twice or more | שמרו מקום ולא הגיעו פעמיים או יותר |
| admin | events.attendance.repeatSub | new | قد يفيد اتصال قصير بهم قبل الفعالية. | A short call before the event may help. | שיחה קצרה לפני האירוע עשויה לעזור. |
| admin | events.attendance.repeatMissed | new | غياب عن {n} | Missed {n} | נעדרו {n} |
| admin | events.attendance.rsvp.confirmed | new | الحضور مؤكَّد | Confirmed | הגעה מאושרת |
| admin | events.attendance.rsvp.declined | new | اعتذار عن الحضور | Declined | ביטול הגעה |

## Calendar invites card in Admin > Events (16 Nov 2026, PLAN D85)

The text inside the Google Calendar invite is in `src/server/calendar/rules.ts` (`CALENDAR_TEXT`, Arabic): "التذكرة ورمز الدخول في صفحة الفعالية على مشبك:", "أونلاين", "لإلغاء التسجيل، من صفحة الفعالية على مشبك، فيتاح المقعد لمن ينتظر."

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | events.calendar.title | new | دعوات التقويم للفعاليات | Calendar invites for events | הזמנות יומן לאירועים |
| admin | events.calendar.connected | new | الربط فعّال منذ {date}، والدعوات تُرسل من | Connected since {date}; invites are sent from | מחובר מאז {date}, וההזמנות נשלחות מ- |
| admin | events.calendar.notConnected | new | لم يتم الربط بعد. الدعوات ستُرسل من | Not connected yet. Invites will be sent from | עדיין לא מחובר. ההזמנות יישלחו מ- |
| admin | events.calendar.lost | new | انقطع الاتصال بحساب Google، ويلزم الربط من جديد. | The connection to the Google account was lost; connect it again. | החיבור לחשבון Google נותק, ויש לחבר אותו מחדש. |
| admin | events.calendar.failing | new | تعذّر تحديث التقويم لفعاليات: {n}. المحاولة تتكرر كل دقيقة. | The calendar could not be updated for {n} events. It retries every minute. | לא ניתן היה לעדכן את היומן עבור {n} אירועים. ניסיון חוזר בכל דקה. |
| admin | events.calendar.setup | new | يحتاج إعداد Google في المشروع أولًا. | Google needs to be set up in the project first. | צריך להגדיר את Google בפרויקט קודם. |
| admin | events.calendar.connect | new | ربط حساب Google | Connect Google account | חיבור חשבון Google |
| admin | events.calendar.disconnect | new | إلغاء الربط | Disconnect | ניתוק |
| admin | events.calendar.disconnectConfirm | new | إلغاء الربط يوقف تحديث الدعوات، والدعوات المرسلة تبقى في تقاويم الأعضاء. المتابعة؟ | Disconnecting stops updating the invites; invites already sent stay in members' calendars. Continue? | ניתוק עוצר את עדכון ההזמנות, וההזמנות שכבר נשלחו נשארות ביומנים של החברות והחברים. להמשיך? |
| admin | events.calendar.results.ok | new | تم الربط. تصل الدعوات للمسجّلين خلال دقائق. | Connected. Registered members get their invites within minutes. | החיבור הצליח. הרשומים יקבלו הזמנות תוך דקות. |
| admin | events.calendar.results.wrong_account | new | تم الدخول بحساب Google آخر. الربط يتم بحساب التقويم المذكور هنا فقط. | You signed in with another Google account. Only the calendar account shown here can be connected. | הכניסה הייתה עם חשבון Google אחר. אפשר לחבר רק את חשבון היומן שמופיע כאן. |
| admin | events.calendar.results.no_calendar | new | لم تُمنح صلاحية التقويم. يلزم الربط من جديد مع الموافقة على التقويم. | Calendar access was not granted. Connect again and allow the calendar. | לא ניתנה הרשאה ליומן. יש לחבר מחדש ולאשר את היומן. |
| admin | events.calendar.results.failed | new | تعذّر الربط، ويمكن المحاولة من جديد. | Connecting failed; you can try again. | החיבור נכשל, ואפשר לנסות שוב. |
| admin | events.calendar.results.setup | new | يحتاج إعداد Google في المشروع أولًا. | Google needs to be set up in the project first. | צריך להגדיר את Google בפרויקט קודם. |
| admin | events.calendar.results.off | new | أُلغي الربط. | Disconnected. | החיבור נותק. |

## Send on WhatsApp in Admin > Notifications (16 Nov 2026, PLAN D86)

The tab "حملة واتساب" becomes "إرسال واتساب": the approved Meta templates in a dropdown, variables, recipients dropdown, preview and the replies count in the history.

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | notifications.campaign.tab | changed | إرسال واتساب | Send on WhatsApp | שליחה בוואטסאפ |
| admin | notifications.campaign.title | changed | رسالة واتساب من قالب معتمد | WhatsApp message from an approved template | הודעת וואטסאפ מתבנית מאושרת |
| admin | notifications.campaign.intro | changed | اختر قالبًا معتمدًا من Meta، ثم من يستلمه: قائمة أرقام أو أعضاء مشبك. جرّبه على رقمك أولًا، ثم أرسله. | Pick an approved Meta template, then who gets it: a phone list or Mashbak members. Try it on your number first, then send. | בחירת תבנית מאושרת של Meta, ואז מי יקבל אותה: רשימת מספרים או חברות וחברי משבק. כדאי לנסות קודם על המספר שלך ואז לשלוח. |
| admin | notifications.campaign.template | changed | القالب | Template | תבנית |
| admin | notifications.campaign.image | changed | صورة رأس الرسالة | Header image | תמונת כותרת |
| admin | notifications.campaign.confirm | changed | تأكيد الإرسال. عدد المستلمين: {n} | Confirm the send. Recipients: {n} | אישור השליחה. נמענים: {n} |
| admin | notifications.campaign.sendBtn | changed | إرسال | Send | שליחה |
| admin | notifications.campaign.errors.template | changed | اختر قالبًا من القائمة، أو اكتب اسمًا صالحًا: أحرف إنجليزية صغيرة وأرقام و _ فقط. | Pick a template from the list, or type a valid name: lowercase letters, digits and _ only. | יש לבחור תבנית מהרשימה, או להקליד שם תקין: אותיות אנגליות קטנות, ספרות ו-_ בלבד. |
| admin | notifications.campaign.errors.image | changed | هذا القالب يحتاج صورة رأس. يُرجى رفع صورة. | This template needs a header image. Please upload one. | התבנית הזו צריכה תמונת כותרת. יש להעלות תמונה. |
| admin | notifications.campaign.errors.list | changed | لا يوجد مستلمون. | There are no recipients. | אין נמענים. |
| admin | notifications.campaign.errors.params | new | أكمِل نص كل متغيّر ثابت. | Fill in the text of every fixed variable. | יש למלא את הטקסט של כל משתנה קבוע. |
| admin | notifications.campaign.errors.audience | new | اختر المستلمين. | Choose the recipients. | יש לבחור נמענים. |
| admin | notifications.campaign.history | changed | الرسائل السابقة | Earlier messages | הודעות קודמות |
| admin | notifications.campaign.historyEmpty | changed | لا رسائل بعد. | No messages yet. | אין הודעות עדיין. |
| admin | notifications.campaign.cols.replies | new | ردّوا | Replied | ענו |
| admin | notifications.campaign.stepTemplate | new | القالب | Template | תבנית |
| admin | notifications.campaign.stepAudience | new | المستلمون | Recipients | נמענים |
| admin | notifications.campaign.stepSend | new | التجربة والإرسال | Test and send | בדיקה ושליחה |
| admin | notifications.campaign.templatePick | new | اختر قالبًا | Pick a template | בחירת תבנית |
| admin | notifications.campaign.templateManual | new | اسم القالب في Meta | Template name in Meta | שם התבנית ב-Meta |
| admin | notifications.campaign.catalogDemo | new | قوالب تجريبية، لأن هذه البيئة لا تقرأ القوالب من Meta. | Sample templates, because this environment does not read the templates from Meta. | תבניות לדוגמה, כי הסביבה הזו לא קוראת את התבניות מ-Meta. |
| admin | notifications.campaign.catalogError | new | تعذّرت قراءة القوالب من Meta. اكتب اسم القالب ولغته يدويًا. | The templates could not be read from Meta. Type the template name and language. | לא ניתן היה לקרוא את התבניות מ-Meta. יש להקליד את שם התבנית ואת השפה. |
| admin | notifications.campaign.catalogNone | new | قائمة القوالب غير متاحة هنا. اكتب اسم القالب ولغته يدويًا. | The template list is not available here. Type the template name and language. | רשימת התבניות לא זמינה כאן. יש להקליד את שם התבנית ואת השפה. |
| admin | notifications.campaign.refresh | new | تحديث قائمة القوالب | Refresh the template list | רענון רשימת התבניות |
| admin | notifications.campaign.pendingNote | new | بانتظار موافقة Meta: {names} | Waiting for Meta's approval: {names} | ממתינות לאישור של Meta: {names} |
| admin | notifications.campaign.unsupportedNote | new | لا يمكن إرسالها من هنا (رأس فيديو أو ملف، أو متغيّر في رابط أو في العنوان): {names} | Cannot be sent from here (video or file header, or a variable in a link or the header): {names} | לא ניתן לשלוח מכאן (כותרת וידאו או קובץ, או משתנה בקישור או בכותרת): {names} |
| admin | notifications.campaign.categories.marketing | new | تسويق | Marketing | שיווק |
| admin | notifications.campaign.categories.utility | new | خدمة | Utility | שירות |
| admin | notifications.campaign.categories.authentication | new | تحقق | Authentication | אימות |
| admin | notifications.campaign.vars | new | المتغيّرات | Variables | משתנים |
| admin | notifications.campaign.varN | new | المتغيّر {n} | Variable {n} | משתנה {n} |
| admin | notifications.campaign.varName | new | الاسم الأول لكل مستلم | Each recipient's first name | השם הפרטי של כל נמען או נמענת |
| admin | notifications.campaign.varText | new | نص ثابت للجميع | The same text for everyone | אותו טקסט לכולם |
| admin | notifications.campaign.varTextPh | new | النص مكان المتغيّر {n} | Text for variable {n} | הטקסט במקום משתנה {n} |
| admin | notifications.campaign.noVars | new | هذا القالب بلا متغيّرات. | This template has no variables. | בתבנית הזו אין משתנים. |
| admin | notifications.campaign.pcount | new | عدد المتغيّرات في القالب | Number of variables in the template | מספר המשתנים בתבנית |
| admin | notifications.campaign.imageNeeded | new | هذا القالب يبدأ بصورة. ارفع صورة JPEG أو PNG. | This template starts with an image. Upload a JPEG or PNG. | התבנית הזו מתחילה בתמונה. יש להעלות JPEG או PNG. |
| admin | notifications.campaign.audienceType | new | إلى من | Send to | למי |
| admin | notifications.campaign.types.list | new | قائمة أرقام (لصق أو ملف) | A phone list (paste or file) | רשימת מספרים (הדבקה או קובץ) |
| admin | notifications.campaign.types.members | new | كل الأعضاء الفاعلين | All active members | כל החברות והחברים הפעילים |
| admin | notifications.campaign.types.event | new | المشاركون في فعالية | People of an event | משתתפי אירוע |
| admin | notifications.campaign.types.group | new | أعضاء مجموعة | Members of a group | חברות וחברי קבוצה |
| admin | notifications.campaign.types.pick | new | أعضاء أختارهم بالاسم | Members I pick by name | חברות וחברים שאבחר לפי שם |
| admin | notifications.campaign.event | new | الفعالية | Event | אירוע |
| admin | notifications.campaign.eventPick | new | اختر فعالية | Pick an event | בחירת אירוע |
| admin | notifications.campaign.eventSeats | new | {n} مقاعد | {n} seats | {n} מקומות |
| admin | notifications.campaign.subset | new | مَن منهم | Which of them | מי מהם |
| admin | notifications.campaign.subsets.seats | new | كل المسجّلين | Everyone registered | כל הנרשמים |
| admin | notifications.campaign.subsets.confirmed | new | أكّدوا الحضور | Confirmed they are coming | אישרו הגעה |
| admin | notifications.campaign.subsets.unanswered | new | لم يردّوا بعد | Have not answered yet | עוד לא ענו |
| admin | notifications.campaign.subsets.attended | new | حضروا | Came | הגיעו |
| admin | notifications.campaign.subsets.noshow | new | سجّلوا ولم يحضروا | Registered and did not come | נרשמו ולא הגיעו |
| admin | notifications.campaign.subsets.waitlist | new | قائمة الانتظار | Waiting list | רשימת המתנה |
| admin | notifications.campaign.group | new | المجموعة | Group | קבוצה |
| admin | notifications.campaign.groupPick | new | اختر مجموعة | Pick a group | בחירת קבוצה |
| admin | notifications.campaign.groupMembers | new | {n} أعضاء | {n} members | {n} חברות וחברים |
| admin | notifications.campaign.noEvents | new | لا فعاليات منشورة في آخر 60 يومًا. | No published events in the last 60 days. | אין אירועים שפורסמו ב-60 הימים האחרונים. |
| admin | notifications.campaign.noGroups | new | لا مجموعات. | No groups. | אין קבוצות. |
| admin | notifications.campaign.pickSearch | new | ابحث بالاسم أو الشركة | Search by name or company | חיפוש לפי שם או חברה |
| admin | notifications.campaign.picked | new | تم اختيار: {n} | Picked: {n} | נבחרו: {n} |
| admin | notifications.campaign.pickClear | new | إلغاء الاختيار | Clear | ניקוי הבחירה |
| admin | notifications.campaign.pickNone | new | لا نتائج. | No results. | אין תוצאות. |
| admin | notifications.campaign.pickMore | new | تظهر أول 50 نتيجة. اكتب للبحث عن المزيد. | The first 50 results are shown. Type to find more. | מוצגות 50 התוצאות הראשונות. אפשר להקליד כדי למצוא עוד. |
| admin | notifications.campaign.willGet | new | سيستلمها: {n} | Will get it: {n} | יקבלו: {n} |
| admin | notifications.campaign.skippedNote | new | بلا رقم أو أوقفوا واتساب، فلن يستلموها: {n} | No phone or WhatsApp turned off, so they will not get it: {n} | בלי מספר או שכיבו את וואטסאפ, ולכן לא יקבלו: {n} |
| admin | notifications.campaign.counting | new | جارٍ العد | Counting | סופר |
| admin | notifications.campaign.preview | new | معاينة | Preview | תצוגה מקדימה |
| admin | notifications.campaign.previewNote | new | هكذا تظهر الرسالة، مع اسم أول مستلم. | How the message looks, with the first recipient's name. | כך תיראה ההודעה, עם השם של הנמען או הנמענת הראשונים. |
| admin | notifications.campaign.previewImage | new | صورة الرأس هنا | Header image here | כאן תמונת הכותרת |
| admin | notifications.campaign.repliesHint | new | الردود في تبويب المحادثات. | Replies are in the Conversations tab. | התשובות בלשונית השיחות. |
| admin | notifications.campaign.optional | new | اختياري | optional | לא חובה |
| admin | notifications.inbox.window | changed | مضى أكثر من 24 ساعة على آخر رسالة وصلت في هذه المحادثة، وواتساب لا يسمح بالرد بنص حر بعدها. يمكن إرسال قالب معتمد من تبويب إرسال واتساب. | More than 24 hours have passed since the last message in this conversation, and WhatsApp does not allow a free-text reply after that. You can send an approved template from the Send on WhatsApp tab. | עברו יותר מ-24 שעות מההודעה האחרונה שהתקבלה בשיחה, ווואטסאפ לא מאפשר תשובה בטקסט חופשי אחרי זה. אפשר לשלוח תבנית מאושרת מלשונית שליחה בוואטסאפ. |

## Send on WhatsApp, member preferences (16 Nov 2026, PLAN D87)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | notifications.campaign.skippedNote | changed | بلا رقم، أو لم يختاروا هذه الرسائل على واتساب، فلن يستلموها: {n} | No phone, or they did not choose these messages on WhatsApp, so they will not get them: {n} | בלי מספר, או שלא בחרו לקבל הודעות כאלה בוואטסאפ, ולכן לא יקבלו: {n} |

## Full review round (17 Nov 2026, PLAN D88)

The strings of the five build packages of the 16 Nov review, as each builder logged them. Hebrew no longer uses slash forms (DOMAIN-RULES); the Hebrew lines still need a native read. The changed privacy policy paragraphs are listed under package B.

### Package A: messages and events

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

### Package B: wording in the app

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

#### Privacy policy paragraphs changed (SEC-04), for Mustafa's review

All in `site-pages.json` `policy.sections`, in ar, en and he:
1. **Service providers** (section 3): the Twilio line no longer says "once they launch" (Twilio Verify sends production sign-in codes since 12 Nov, D48); a new line for Google Workspace (Co-Impact's account, mashbak@co-impact.org.il): calendar invitations for the events a member registers for, and what Google receives (email address and event details).
2. **Mashbakni** (section 4): one sentence added on what is sent to Anthropic: the question, the member's profile and event registrations, a short CV excerpt if a CV was uploaded (1,500 characters, `src/server/ai/prompt.ts`), and the visible profiles of members who may fit; never phone numbers or emails.
3. **Sharing** (section 2): attendees see the other attendees for 14 days after an event (D50); "connection request" now "chat request" (en) and «בקשת השיחה» (he).
4. **Retention** (section 5): a new line for the WhatsApp inbox (D83). It says what is true today: the team reads the messages to answer them; there is no automatic deletion yet ("kept with no fixed end date"); a member's messages are deleted with the account. The last part depends on SEC-03 (package E, this round). When the retention job (SEC-02, not in this round) ships, replace "no fixed end date" with its period (the review suggested 12 months).
5. **Cookies** (section 9): one sentence: the sign-in page loads Google's sign-in button, which Google provides under its own policy.

### Package C: Admin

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

### Package D: member app, accessibility and speed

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

### Package E: Mashbakni, Google and privacy plumbing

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

### Main session follow-ups

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin-ops | events.changeHint | new | عند الإلغاء أو تغيير الموعد أو المكان، يصل إشعار بالبريد إلى المسجّلين وقائمة الانتظار. | Cancelling, or changing the time or place, emails everyone registered and on the waitlist. | ביטול, או שינוי של המועד או המקום, שולח מייל לכל הנרשמים ולרשימת ההמתנה. |
| site-pages | seo.home.description | changed | (unchanged) | Co-Impact's community of Arab professionals in Israel, from every field: events, programs, referrals from inside companies and a path to leadership. | משבק היא קהילת אנשי ונשות מקצוע ערבים מבית קו-אימפקט, מכל התחומים: מפגשים ותוכניות, המלצות מתוך החברות ודרך לתפקידי ניהול והובלה. |
| email footer (render.ts) | FOOTER.he | changed | (unchanged) | (unchanged) | ההודעה הזו נשלחה אליך כחלק מהקשר עם קהילת משבק. אפשר לשנות את העדפות ההתראות בפרופיל. |

## 17 Nov 2026 (PLAN D90)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | hub.newsWa.title | new | أخبار المجتمع على واتساب؟ | Community news on WhatsApp? | חדשות הקהילה בוואטסאפ? |
| guidance | hub.newsWa.body | new | إعلانات فريق مشبك تصل اليوم بالبريد الإلكتروني. هل نرسلها على واتساب أيضًا؟ | Announcements from the Mashbak team reach you by email today. Shall we send them on WhatsApp too? | ההודעות מצוות משבק מגיעות היום באימייל. לשלוח אותן גם בוואטסאפ? |
| guidance | hub.newsWa.yes | new | نعم، على واتساب | Yes, on WhatsApp | כן, בוואטסאפ |
| guidance | hub.newsWa.no | new | لا، البريد يكفي | No, email is enough | לא, אימייל מספיק |
| guidance | hub.newsWa.doneYes | new | تم. ستصل أخبار المجتمع على واتساب أيضًا. يمكن تغيير ذلك من إعدادات الإشعارات. | Done. Community news will also reach you on WhatsApp. You can change this in your notification settings. | בוצע. חדשות הקהילה יגיעו גם בוואטסאפ. אפשר לשנות את זה בהגדרות ההתראות. |
| guidance | hub.newsWa.doneNo | new | تم. تبقى أخبار المجتمع بالبريد الإلكتروني فقط. يمكن تغيير ذلك من إعدادات الإشعارات. | Done. Community news stays on email only. You can change this in your notification settings. | בוצע. חדשות הקהילה נשארות באימייל בלבד. אפשר לשנות את זה בהגדרות ההתראות. |
| admin-ops | members.page.manage | new | إدارة | Manage | ניהול |
| admin-ops | members.page.back | new | كل الأعضاء | All members | כל החברות והחברים |
| admin-ops | members.page.details | new | التفاصيل | Details | פרטים |
| admin-ops | members.page.nameAr | new | الاسم بالعربية | Name in Arabic | שם בערבית |
| admin-ops | members.page.nameEn | new | الاسم بالإنجليزية | Name in English | שם באנגלית |
| admin-ops | members.page.email | new | البريد الإلكتروني | Email | אימייל |
| admin-ops | members.page.emailHint | new | روابط الدخول تصل إلى العنوان الجديد. | Sign-in links go to the new address. | קישורי הכניסה יישלחו לכתובת החדשה. |
| admin-ops | members.page.phone | new | الهاتف | Phone | טלפון |
| admin-ops | members.page.phoneHint | new | بعد تغيير الرقم يجب تأكيده من جديد في التطبيق قبل أن تصل إليه رسائل SMS. | A changed number has to be confirmed again in the app before text messages reach it. | מספר שהשתנה צריך אישור מחדש באפליקציה לפני שיגיעו אליו הודעות SMS. |
| admin-ops | members.page.save | new | حفظ التغييرات | Save changes | שמירת השינויים |
| admin-ops | members.page.saved | new | تم حفظ التغييرات | Changes saved | השינויים נשמרו |
| admin-ops | members.page.emailTaken | new | هذا البريد مستخدم لحساب آخر | This email belongs to another account | האימייל הזה שייך לחשבון אחר |
| admin-ops | members.page.badPhone | new | رقم الهاتف غير صالح | The phone number is not valid | מספר הטלפון לא תקין |
| admin-ops | members.page.channels | new | قنوات الرسائل | Message channels | ערוצי הודעות |
| admin-ops | members.page.whatsapp | new | واتساب | WhatsApp | וואטסאפ |
| admin-ops | members.page.sms | new | SMS | SMS | SMS |
| admin-ops | members.page.on | new | مفعّل | On | פעיל |
| admin-ops | members.page.off | new | متوقف | Off | כבוי |
| admin-ops | members.page.verified | new | الرقم مؤكد | Number confirmed | המספר אושר |
| admin-ops | members.page.unverified | new | الرقم غير مؤكد | Number not confirmed | המספר לא אושר |
| admin-ops | members.page.groups | new | المجموعات | Groups | קבוצות |
| admin-ops | members.page.noGroups | new | خارج كل المجموعات | Not in any group | לא בשום קבוצה |
| admin-ops | members.page.events | new | الفعاليات | Events | אירועים |
| admin-ops | members.page.noEvents | new | لا تسجيلات في الفعاليات | No event registrations | אין הרשמות לאירועים |
| admin-ops | members.page.attended | new | حضور | Attended | השתתפות |
| admin-ops | members.page.registered | new | تسجيل | Registered | הרשמה |
| admin-ops | members.page.waitlist | new | قائمة انتظار | Waiting list | רשימת המתנה |
| admin-ops | members.page.cancelled | new | إلغاء | Cancelled | ביטול |
| admin-ops | members.page.messages | new | آخر الرسائل | Latest messages | ההודעות האחרונות |
| admin-ops | members.page.noMessages | new | لا رسائل بعد | No messages yet | אין הודעות עדיין |
| admin-ops | members.page.openProfile | new | عرض الملف في التطبيق | View profile in the app | צפייה בפרופיל באפליקציה |
| admin-ops | members.page.joined | new | تاريخ الانضمام | Joined | תאריך הצטרפות |
| admin-ops | auditActions.member.update | new | تعديل بيانات عضو | Member details changed | עדכון פרטים של חבר או חברת קהילה |
| site-pages | policy retention, item 1 (for Mostafa's review) | changed | نحتفظ بطلبات الانضمام المرفوضة لنتمكن من مراجعة طلب لاحق، ويمكن طلب حذف الطلب في أي وقت عبر صفحة التواصل | We keep rejected applications so we can look at a later application again; you can ask us to delete yours at any time through the contact page | Google Cloud באזור europe-west1 (בלגיה): אירוח, מסד נתונים וקבצים |
| site-pages | policy retention, item 3 (for Mostafa's review) | changed | نحتفظ بسجل إرسال الرسائل والإشعارات دون مدة محددة للتأكد من وصولها، ويُحذف ما يخص العضو مع حذف حسابه | Message and notification delivery logs are kept with no fixed end date, to check that messages arrived; a member's entries are deleted with their account | Microsoft 365: שליחת אימיילים |
| site-pages | policy.lastUpdated | changed | 2026-11-17 | 2026-11-17 | 2026-11-17 |

## 17 Nov 2026, afternoon (PLAN D91)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| tour | label | new | جولة في مشبك | Tour of Mashbak | סיור במשבק |
| tour | step | new | {n} من {total} | {n} of {total} | {n} מתוך {total} |
| tour | next | new | التالي | Next | הבא |
| tour | back | new | السابق | Back | הקודם |
| tour | skip | new | تخطّي الجولة | Skip tour | דילוג על הסיור |
| tour | start | new | بدء الجولة | Start the tour | התחלת הסיור |
| tour | finish | new | إنهاء | Finish | סיום |
| tour | profile | new | إكمال الملف الشخصي | Complete your profile | השלמת הפרופיל |
| tour | replay | new | جولة في مشبك | Tour of Mashbak | סיור במשבק |
| tour | steps.welcome.t | new | جولة سريعة في مشبك | A quick tour of Mashbak | סיור קצר במשבק |
| tour | steps.welcome.b | new | دقيقة واحدة للتعرّف على أهم الأماكن في التطبيق. يمكن تخطّي الجولة الآن وإعادتها لاحقًا من الحساب. | One minute to get to know the main places in the app. You can skip it now and replay it later from your account. | דקה אחת להכיר את המקומות החשובים באפליקציה. אפשר לדלג עכשיו ולחזור לסיור אחר כך מהחשבון. |
| tour | steps.home.b | new | الخطوة التالية في مكان واحد، وما يناسبك هذا الأسبوع من أعضاء وفعاليات ووظائف. | Your next step in one place, plus the members, events and jobs that fit you this week. | הצעד הבא במקום אחד, וחברי קהילה, אירועים ומשרות שמתאימים לך השבוע. |
| tour | steps.members.b | new | البحث عن أعضاء حسب الشركة أو المجال، وطلب توصية أو تشبيك 20 دقيقة. وهنا أيضًا أسئلة المجتمع. | Find members by company or field, and ask for a referral or a 20-minute chat. Community questions are here too. | חיפוש חברי קהילה לפי חברה או תחום, ובקשת המלצה או שיחה של 20 דקות. גם השאלות לקהילה נמצאות כאן. |
| tour | steps.mashbakni.b | new | مساعد مشبك بالذكاء الاصطناعي: يقترح أعضاء يمكنهم المساعدة، ويساعد في صياغة رسالة أو التحضير لمقابلة. | Mashbak's AI assistant: it suggests members who can help, and helps you write a message or prepare for an interview. | עוזר הבינה המלאכותית של משבק: מציע חברי קהילה שיכולים לעזור, ועוזר לנסח הודעה או להתכונן לראיון. |
| tour | steps.events.b | new | لقاءات مشبك القادمة: التسجيل بنقرة واحدة، وتذكير قبل الموعد. | Upcoming Mashbak events: register in one tap and get a reminder before it starts. | האירועים הקרובים של משבק: הרשמה בלחיצה אחת ותזכורת לפני המועד. |
| tour | steps.jobs.b | new | وظائف في شركات يعمل فيها أعضاء من مشبك، ومعها الأعضاء الذين يمكنهم التوصية. | Jobs at companies where Mashbak members work, together with the members who can refer you. | משרות בחברות שבהן עובדים חברי קהילת משבק, יחד עם מי שיכולים להמליץ. |
| tour | steps.activity.b | new | الطلبات التي وصلت، والردود والإشعارات. الرقم على الأيقونة يعني أن هناك جديدًا. | Requests you received, replies and notifications. A number on the icon means something new. | בקשות שהגיעו, תשובות והתראות. מספר על הסמל אומר שיש משהו חדש. |
| tour | steps.account.b | new | الملف الشخصي، وقنوات الإشعارات (البريد أو واتساب أو SMS)، والخصوصية. ومن هنا تُعاد هذه الجولة. | Your profile, notification channels (email, WhatsApp or SMS) and privacy. You can replay this tour from here. | הפרופיל, ערוצי ההתראות (אימייל, וואטסאפ או SMS) והפרטיות. מכאן אפשר גם לחזור לסיור. |
| tour | steps.done.t | new | هذا كل شيء | That's it | זהו |
| tour | steps.done.b | new | أفضل بداية: إكمال الملف الشخصي، ثم البحث عن عضو في شركة تهمّك. | A good start: complete your profile, then find a member at a company you care about. | התחלה טובה: להשלים את הפרופיל, ואז לחפש חבר או חברת קהילה בחברה שמעניינת אותך. |
| profile-edit | public | new | يراه الأعضاء | Members see this | חברי הקהילה רואים |
| profile-edit | private | new | لا يراه الأعضاء | Members don't see this | חברי הקהילה לא רואים |
| profile-edit | legend | new | علامة العين: يظهر للأعضاء في ملفك. علامة القفل: لا يظهر للأعضاء، يراه فريق مشبك ويستعمله مشبكني ليقترح عليك أشخاصًا وفعاليات ووظائف. | Eye: members see it on your profile. Lock: members don't see it; the Mashbak team sees it and Mashbakni uses it to suggest people, events and jobs for you. | עין: מופיע לחברי הקהילה בפרופיל. מנעול: לא מופיע לחברי הקהילה; צוות משבק רואה, ומשבקני משתמש בזה כדי להציע אנשים, אירועים ומשרות. |
| profile-edit | looking | new | الأهداف والبحث عن عمل | Goals and job search | מטרות וחיפוש עבודה |
| profile-edit | lookingSub | new | يستعمل مشبكني هذه الإجابات ليقترح أشخاصًا وفعاليات ووظائف تناسبك، حتى لو كانت سيرتك الذاتية في مجال آخر. | Mashbakni uses these answers to suggest people, events and jobs that fit you, even if your CV is in another field. | משבקני משתמש בתשובות האלה כדי להציע אנשים, אירועים ומשרות שמתאימים לך, גם אם קורות החיים בתחום אחר. |
| profile-edit | jobFields | new | مجالات العمل المطلوبة | Fields you want to work in | תחומים שבהם רוצים לעבוד |
| profile-edit | jobFieldsHint | new | الوظائف المقترحة تأتي من هذه المجالات أولًا، قبل السيرة الذاتية. | Suggested jobs come from these fields first, before your CV. | המשרות המוצעות מגיעות קודם מהתחומים האלה, לפני קורות החיים. |
| profile-edit | jobRoles | new | أدوار محددة، بكلماتك | Specific roles, in your own words | תפקידים מסוימים, במילים שלך |
| profile-edit | jobRolesPh | new | مثلًا: مدير مجتمع، شراكات | Example: Community manager, Partnerships | לדוגמה: ניהול קהילה, שותפויות |
| profile-edit | jobRolesHint | new | يمكن كتابة أكثر من دور، مع فاصلة بينها. | You can write more than one role, separated by commas. | אפשר לכתוב כמה תפקידים, עם פסיק ביניהם. |
| profile-edit | goals | new | الأهداف المهنية | Career goals | מטרות מקצועיות |
| profile-edit | challenges | new | التحديات الحالية | Current challenges | אתגרים נוכחיים |
| profile-edit | help | new | ما يمكنك المساعدة فيه | How you can help | במה אפשר לעזור |
| profile-edit | interests | new | الاهتمامات | Interests | תחומי עניין |
| profile-edit | other | new | غير ذلك، بكلماتك | Other, in your own words | משהו אחר, במילים שלך |
| profile-edit | otherHint | new | يمكن كتابة أكثر من واحد، مع فاصلة بينها. | You can write more than one, separated by commas. | אפשר לכתוב כמה, עם פסיק ביניהם. |
| profile-edit | cv | new | تصل فقط إلى الأعضاء الذين يُطلب منهم توصية، وإلى فريق مشبك. | Only the members you ask for a referral and the Mashbak team receive it. | רק חברי הקהילה שמבקשים מהם המלצה וצוות משבק מקבלים אותם. |
| profile-edit | interestOptions[0] | new | القيادة والإدارة | Leadership and management | מנהיגות וניהול |
| profile-edit | interestOptions[1] | new | الذكاء الاصطناعي | Artificial intelligence | בינה מלאכותית |
| profile-edit | interestOptions[2] | new | ريادة الأعمال | Entrepreneurship | יזמות |
| profile-edit | interestOptions[3] | new | المالية والاستثمار | Finance and investment | פיננסים והשקעות |
| profile-edit | interestOptions[4] | new | إدارة المنتجات | Product management | ניהול מוצר |
| profile-edit | interestOptions[5] | new | الموارد البشرية وتطوير الأفراد | HR and people development | משאבי אנוש ופיתוח אנשים |
| profile-edit | interestOptions[6] | new | التسويق والعلامة الشخصية | Marketing and personal brand | שיווק ומיתוג אישי |
| profile-edit | interestOptions[7] | new | التفاوض والتأثير | Negotiation and influence | משא ומתן והשפעה |
| profile-edit | interestOptions[8] | new | الإرشاد المهني | Career mentoring | חונכות מקצועית |
| profile-edit | interestOptions[9] | new | التأثير المجتمعي والتطوع | Social impact and volunteering | השפעה חברתית והתנדבות |
| profile-edit | interestOptions[10] | new | البيانات والتحليل | Data and analytics | דאטה ואנליטיקה |
| profile-edit | interestOptions[11] | new | التوظيف وبناء الفرق | Hiring and team building | גיוס ובניית צוותים |
| job-page | referral | new | طلب توصية من عضو في الشركة | Ask a member there for a referral | בקשת המלצה מחבר או חברת קהילה בחברה |
| job-page | askMashbakni | new | سؤال مشبكني عن الوظيفة | Ask Mashbakni about this job | לשאול את משבקני על המשרה |
| job-page | ask | new | حدّثني عن وظيفة {title} في {company}: هل تناسبني، ومن في مشبك يمكنه التوصية بي؟ | Tell me about the {title} job at {company}: does it fit me, and who in Mashbak could refer me? | ספר לי על משרת {title} ב{company}: האם היא מתאימה לי, ומי במשבק יכול להמליץ עליי? |
| job-page | noText | new | لم يصل نص هذه الوظيفة من موقع الشركة. التفاصيل الكاملة في موقع الشركة، ويمكن سؤال مشبكني أو عضو يعمل هناك. | The company's site didn't give us this job's text. The full details are on the company's site, or ask Mashbakni or a member who works there. | אתר החברה לא מסר את הטקסט של המשרה הזו. הפרטים המלאים באתר החברה, ואפשר לשאול את משבקני או מי שעובדים שם. |
| job-page | more | new | عرض النص كاملًا | Show the full text | הצגת הטקסט המלא |
| onboarding | hello | new | أهلًا {name} | Welcome, {name} | שלום {name} |
| onboarding | help.options[1] | changed (تشبيك) | لقاء تشبيك عن مجالي | | |
| member-community | prefs.waAlways | new | مفعّل دائمًا للرسائل المهمة | Always on for important messages | תמיד פעיל להודעות חשובות |
| member-community | prefs.waStopped | new | رسائل واتساب متوقفة | WhatsApp messages are off | הודעות הוואטסאפ כבויות |
| member-community | prefs.waOn | new | إعادة تشغيل واتساب | Turn WhatsApp back on | הפעלת וואטסאפ מחדש |
| all Arabic files | every دردشة | changed | تشبيك، طلب تشبيك، تشبيك 20 دقيقة (41 strings, list in PLAN D91) | unchanged | unchanged |
| all files | طلب مساعدة / Help request / בקשת עזרה | changed | سؤال للمجتمع، أسئلة للمجتمع | Ask the community, Community questions | שאלה לקהילה, שאלות לקהילה |
| site-pages | policy: collect[6], use[3], sharing, Meta, Mashbakni, rights[3] | changed (for Mostafa's review) | everyone can receive تشبيك requests; WhatsApp has no off switch, STOP stops it; job preferences and challenges private | same | same |

### D91 code review fixes (17 Nov 2026)
| File | Key | Status | ar | en | he |
|---|---|---|---|---|---|
| guidance | rec.why.target | new | ضمن المجالات والأدوار التي اخترتها | In the fields and roles you chose | בתחומים ובתפקידים שבחרת |
| profile-edit | connections | new | يظهر بعد الموافقة على التشبيك | Shown once a chat is accepted | מוצג אחרי ששיחה התקבלה |
| profile-edit | public, private, legend | changed (he only) | unchanged | unchanged | חברות וחברים רואים, חברות וחברים לא רואים, "מופיע לחברות ולחברים בפרופיל. מנעול: לא מופיע להם;" |
| templates | request_no_answer.cta.label (path now /app/members) | changed | تصفّح الأعضاء | Browse members | לרשימת החברות והחברים |
| guidance | farEventCta | changed | تصفّح الأعضاء | Browse members | לרשימת החברות והחברים |
| templates | monthly_thanks.cta.label | changed (ar, he) | أسئلة المجتمع | unchanged | השאלות של הקהילה |
| job-page | referral, noText | changed (ar) | طلب توصية من عضو أو عضوة في الشركة؛ "... أو من يعملون هناك." | unchanged | unchanged |
| tour | steps.done.b | changed (ar) | ... البحث عن عضو أو عضوة في شركة تهمّك. | unchanged | unchanged |
| tour | label, replay, steps.welcome.b | changed | جولة في مشبك؛ "... أهم الأماكن في مشبك." | Tour of Mashbak; "... the main places in Mashbak." | סיור במשבק; "... המקומות החשובים במשבק." |
| tour | replayHint | removed (unused) | | | |

### D92: the profile in parts, calmer onboarding (17 Nov 2026)
| File | Key | Status | ar | en | he |
|---|---|---|---|---|---|
| profile-edit | mine | new | ملفي الشخصي | My profile | הפרופיל שלי |
| profile-edit | groups.public.t / sub | new | ما يراه الأعضاء / يظهر في ملفك لكل عضو وعضوة في مشبك. | Members see this / Shown on your profile to every Mashbak member. | מה שחברות וחברים רואים / מופיע בפרופיל שלך לכל החברות והחברים במשבק. |
| profile-edit | groups.private.t / sub | new | معلومات خاصة / لا تظهر في ملفك. يراها فريق مشبك، ويستعملها مشبكني ليقترح عليك أشخاصًا وفعاليات ووظائف. | Private / Not shown on your profile. The Mashbak team sees it, and Mashbakni uses it to suggest people, events and jobs for you. | פרטי / לא מופיע בפרופיל שלך. צוות משבק רואה, ומשבקני משתמש בזה כדי להציע לך אנשים, אירועים ומשרות. |
| profile-edit | sections.* | new | الصورة والاسم، العمل، نبذة واهتمامات، كيف أساعد أعضاء آخرين، أهدافي المهنية، ما أبحث عنه، تحدياتي الحالية، السيرة الذاتية، الهاتف والخصوصية | Photo and name, Work, About me and interests, How I help other members, My career goals, What I'm looking for, My current challenges, CV, Phone and privacy | תמונה ושם, עבודה, עליי ותחומי עניין, העזרה שלי לחברות ולחברים, המטרות המקצועיות שלי, מה חשוב לי למצוא, האתגרים שלי כרגע, קורות חיים, טלפון ופרטיות |
| profile-edit | who.public / who.private | new | يظهر في ملفك للأعضاء. / لا يظهر في ملفك. يراه فريق مشبك ويستعمله مشبكني. | Members see this on your profile. / Not shown on your profile. The Mashbak team sees it and Mashbakni uses it. | מופיע בפרופיל שלך לחברות ולחברים. / לא מופיע בפרופיל שלך. צוות משבק רואה, ומשבקני משתמש בזה. |
| profile-edit | who.contact | new | رقمك لا يظهر في ملفك، ولا يصل إلى عضو أو عضوة إلا بعد الموافقة على التشبيك، ما دام الخيار أدناه مفعّلًا. | Your number is not on your profile. It shows only once a chat is accepted, while the option below is on. | המספר שלך לא מופיע בפרופיל. הוא מוצג רק אחרי ששיחה התקבלה, כל עוד האפשרות למטה פעילה. |
| profile-edit | add, cvOn, failed | new | إضافة؛ ملف PDF مرفوع؛ لم نتمكن من الحفظ. يمكن المحاولة مرة أخرى. | Add; PDF uploaded; We couldn't save. Please try again. | הוספה; קובץ PDF הועלה; לא הצלחנו לשמור. אפשר לנסות שוב. |
| profile-edit | public, private, connections, legend, looking, goals, help, challenges | removed (no label per field; the part titles replace the field labels) | | | |
| onboarding | card, about, jobs, save, skip, wizard.needText | removed (unused: the welcome page is gone, the job question left onboarding) | | | |
| onboarding | fit | new | إجابات تناسب هدفك. يمكن اختيار أكثر من إجابة. | Answers that fit your goal. You can choose more than one. | תשובות שמתאימות למטרה שבחרת. אפשר לבחור יותר מתשובה אחת. |
| guidance | next.hub.answers | removed (the welcome page opens the profile) | | | |

### D93: summary email in sections, every email's look, profile in five parts (22 Nov 2026)
| File | Key | Status | ar | en | he |
|---|---|---|---|---|---|
| templates | weekly_digest.subject | changed | {name}، جديدك في مشبك | {name}, new for you on Mashbak | {name}, מה חדש בשבילך במשבק |
| templates | weekly_digest.cta.label | changed (was فتح مشبك / Open Mashbak) | المزيد من الفرص في مشبك | More opportunities on Mashbak | עוד הזדמנויות במשבק |
| templates | broadcast.cta.label | changed (was فتح مشبك / Open Mashbak) | المزيد في مشبك | More on Mashbak | עוד במשבק |
| notify-vars | digest.waitingLink | new | الرد على الطلبات | Answer the requests | מענה לבקשות |
| notify-vars | digest.peopleTitle, person, personLink | new / changed | تعارف مقترح لك؛ تعارف مقترح: {p}؛ عرض الملف | People to meet; Someone to meet: {p}; View profile | היכרויות מוצעות; היכרות מוצעת: {p}; לפרופיל |
| notify-vars | digest.eventTitle, eventMineTitle, eventMine | new | فعالية قادمة؛ تذكير: فعاليتك القادمة؛ تذكير: فعاليتك القادمة {e} | Upcoming event; Reminder: your next event; Reminder: your next event, {e} | אירוע קרוב; תזכורת: האירוע הבא שלך; תזכורת: האירוע הבא שלך, {e} |
| notify-vars | digest.eventSeat, eventWait | new | مقعدك محجوز. / أنت في قائمة الانتظار. | Your seat is saved. / You are on the waitlist. | המקום שלך שמור. / יש לך מקום ברשימת ההמתנה. |
| notify-vars | digest.eventLink, eventMineLink, eventWaitLink | new | التفاصيل والتسجيل؛ عرض التذكرة؛ تفاصيل الفعالية | Details and registration; View ticket; Event details | פרטים והרשמה; לכרטיס; פרטי האירוע |
| notify-vars | digest.jobsTitle, jobFollowed, jobsLink | new | وظائف مفتوحة تناسبك؛ من الشركات المتابَعة؛ كل الوظائف | Open jobs that fit you; At a company you follow; All jobs | משרות פתוחות שמתאימות לך; בחברה שבמעקב שלך; לכל המשרות |
| notify-vars | digest.postTitle, postLink | new | سؤال قد تكون لديك إجابته؛ الرد على السؤال | A question you may be able to answer; Answer the question | שאלה שאולי יש לך תשובה עליה; מענה לשאלה |
| notify-vars | kind.* (label above each email's heading) | new | تشبيك؛ فعاليات؛ وظائف وتوصيات؛ أسئلة المجتمع؛ طلباتك؛ من فريق مشبك؛ طلب الانضمام؛ شكرًا لك؛ ملخص مشبك؛ رسالة | Chats; Events; Jobs and referrals; Community questions; Your requests; From the Mashbak team; Your application; Thank you; Your Mashbak summary; Message | שיחות; אירועים; משרות והמלצות; שאלות הקהילה; הבקשות שלך; מצוות משבק; בקשת ההצטרפות; תודה; הסיכום שלך במשבק; הודעה |
| notify-vars, member-community | unsubscribe.categories.digest; prefs digest title | changed (every two weeks) | الملخص كل أسبوعين والتذكيرات | the summary every two weeks and reminders; Summary every two weeks and reminders | הסיכום הדו-שבועי והתזכורות; סיכום דו-שבועי ותזכורות |
| admin | lastDigest, noDigest | changed | آخر ملخص: ...؛ لم يُرسل ملخص بعد | Last summary email: ... | הסיכום האחרון: ...; עוד לא נשלח סיכום |
| profile-edit | sections.* (five parts) | changed | الاسم والعمل؛ نبذة عني وخبرتي؛ كيف أساعد أعضاء آخرين؛ ما أبحث عنه؛ السيرة الذاتية والهاتف | Name and work; About me and my expertise; How I help other members; What I'm looking for; CV and phone | שם ועבודה; עליי והמומחיות שלי; העזרה שלי לחברות ולחברים; מה חשוב לי למצוא; קורות חיים וטלפון |
| profile-edit | expertise, expertisePh, expertiseHint | new | مجالات خبرتي؛ مثلًا: محاسبة، طاقة متجددة؛ تخصصك داخل مهنتك، بكلمات قصيرة. يمكن كتابة أكثر من مجال، مع فاصلة بينها. | My areas of expertise; Example: accounting, renewable energy; Your specialty within your profession, in a few words. You can write more than one, separated by commas. | תחומי המומחיות שלי; לדוגמה: ראיית חשבון, אנרגיה מתחדשת; ההתמחות שלך בתוך המקצוע, בכמה מילים. אפשר לכתוב כמה תחומים, עם פסיק ביניהם. |
| profile-edit | goals, challenges, jobs (headings inside "What I'm looking for") | new | أهدافي المهنية؛ تحدياتي الحالية؛ الوظائف | My career goals; My current challenges; Jobs | המטרות המקצועיות שלי; האתגרים שלי כרגע; משרות |
| profile-edit | who.contact | changed | رقمك لا يظهر في ملفك، ويصل إلى العضو أو العضوة فقط بعد الموافقة على التشبيك. السيرة الذاتية تصل فقط إلى الأعضاء الذين يُطلب منهم توصية، وإلى فريق مشبك. | Your number is not on your profile. A member sees it only once a chat between you is accepted. Your CV goes only to the members you ask for a referral and to the Mashbak team. | המספר שלך לא מופיע בפרופיל. הוא מוצג לחבר או לחברה רק אחרי ששיחה ביניכם התקבלה. קורות החיים מגיעים רק לחברי הקהילה שמבקשים מהם המלצה ולצוות משבק. |
| profile-edit | cv | removed (the CV sits with the phone; who.contact says who receives it) | | | |
| guidance | next.completion.items.expertise | new | مجالات خبرتك | Your areas of expertise | תחומי המומחיות שלך |
| guidance | profile.expertise | new | مجالات الخبرة | Areas of expertise | תחומי מומחיות |
| guidance | profile.given.title, chats, referrals, answers | new | مساهمة {name} في مشبك؛ لقاءات تشبيك؛ توصيات لوظائف؛ ردود على أسئلة المجتمع | What {name} gave on Mashbak; Chats with members; Job referrals; Replies to community questions | התרומה של {name} במשבק; שיחות עם חברות וחברים; המלצות למשרות; תגובות לשאלות הקהילה |
| guidance | rec.why.pExpert | new | خبرة في: {x} | Expertise in: {x} | מומחיות ב: {x} |
| guidance | rec.why.pInterest, gGoal | changed (names no private answer) | اهتمامات مشتركة؛ قد تفيد خبرتك هنا | Shared interests; Your experience may help here | תחומי עניין משותפים; הניסיון שלך יכול לעזור כאן |
| guidance | profile.since, sharedInterests, openTo, openChat, openReferral, openMentoring; next.openTo.* | removed (no longer shown) | | | |
| member-extra | profile.offerText | removed (the offer message no longer quotes the member's goal) | | | |
| app-dictionary, member-area, member-opportunities | profile.showPhone, profile.referrals, showPhoneHint | removed (the questions left the profile) | | | |
| site-pages | policy.sections[2].p, sections[8].p, lastUpdated | changed | see the file: goals and interests are private and used for suggestions; areas of expertise are shown; the phone after an accepted تشبيك for every member; every member at a company can be asked for a referral; links in emails are counted | same | same |
| notify-vars | kind.team (label on the two notices to the team) | new | لفريق مشبك | For the Mashbak team | לצוות משבק |

### D94: "From my experience" removed (22 Nov 2026)
| File | Key | Status | ar | en | he |
|---|---|---|---|---|---|
| guidance | next.insight.title, label, hint, ph | removed (the question is no longer asked or shown) | | | |
| site-pages | policy.sections[2].p | changed | «من تجربتي» removed from what members see | "From my experience" removed | «מהניסיון שלי» removed |

### D95: Mashbakni learns work preferences and suggests an About me (22 Nov 2026)
| File | Key | Status | ar | en | he |
|---|---|---|---|---|---|
| profile-edit | jobPrefsHint | new | بدون اختيار: كل الخيارات تناسبك. اقتراحات الوظائف تتبع هذه الاختيارات، ويمكن أيضًا قولها لمشبكني في المحادثة. | Leave a question empty when anything suits you. Job suggestions follow these choices, and you can also say them to Mashbakni in the chat. | אפשר להשאיר ריק כשהכול מתאים. הצעות המשרות יתאימו לבחירות האלה, ואפשר גם לומר אותן למשבקני בשיחה. |
| profile-edit | jobRegions | new | المنطقة | Region | אזור |
| profile-edit | jobModes | new | نمط العمل | Work mode | אופן עבודה |
| profile-edit | jobTypes | new | نوع التوظيف | Employment type | סוג העסקה |
| profile-edit | jobManage | new | دور فيه إدارة أشخاص | A role that manages people | תפקיד עם ניהול אנשים |
| profile-edit | jobManageOptions | new | نعم / لا / لا فرق | Yes / No / Either | כן / לא / לא משנה |
| guidance | rec.why.prefs | new | تناسب تفضيلاتك في العمل | Fits your work preferences | מתאימה להעדפות העבודה שלך |
| guidance | mashbakni.saved | new | حُفظ في ملفك: {what}{was}. اقتراحات الوظائف تتبع ذلك من الآن. | Saved to your profile: {what}{was}. Job suggestions follow this from now on. | נשמר בפרופיל שלך: {what}{was}. הצעות המשרות יתאימו לכך מעכשיו. |
| guidance | mashbakni.savedEdit | new | تعديل | Change | שינוי |
| guidance | mashbakni.manageYes | new | دور فيه إدارة أشخاص | a role that manages people | תפקיד עם ניהול אנשים |
| guidance | mashbakni.manageNo | new | دور بلا إدارة أشخاص | a role without managing people | תפקיד בלי ניהול אנשים |
| guidance | mashbakni.aboutSave | new | حفظ في ملفي | Save to my profile | שמירה בפרופיל שלי |
| guidance | mashbakni.aboutHint | new | تستبدل النبذة الحالية في ملفك، ويراها الأعضاء. يمكن تعديلها بعد الحفظ. | Replaces the About me on your profile, which members see. You can edit it after saving. | מחליף את התיאור הנוכחי בפרופיל שלך, שחברות וחברי משבק רואים. אפשר לערוך אותו אחרי השמירה. |
| guidance | mashbakni.aboutSaved | new | حُفظت النبذة في ملفك | Saved to your profile | התיאור נשמר בפרופיל שלך |
| guidance | mashbakni.aboutEdit | new | تعديل في ملفي | Edit in my profile | עריכה בפרופיל שלי |
| guidance | mashbakni.aboutFailed | new | لم نتمكن من الحفظ. يمكن المحاولة مرة أخرى. | We couldn't save it. Please try again. | לא הצלחנו לשמור. אפשר לנסות שוב. |
| guidance | mashbakni.aboutCopy | new | نسخ النبذة | Copy the text | העתקת התיאור |
| guidance | mashbakni.savedWas | new (review round; shown in brackets after what was saved) | بدلًا من {was} | instead of {was} | במקום {was} |
| guidance | mashbakni.undo | new (review round) | تراجع | Undo | ביטול |
| guidance | mashbakni.undone | new (review round) | أُلغي الحفظ، وعاد ملفك كما كان. | Undone. Your profile is as it was. | השמירה בוטלה, והפרופיל חזר למצבו הקודם. |
| guidance | mashbakni.undoFailed | new (review round) | لم نتمكن من التراجع. يمكن التعديل من ملفك. | We couldn't undo it. You can change it in your profile. | לא הצלחנו לבטל. אפשר לשנות זאת בפרופיל. |
| assistant | chat.suggestions[3] | new (a seventh starter question, fourth in the list) | اقتراح نبذة لملفي الشخصي | Suggest an About me for my profile | הצעה לתיאור בפרופיל שלי |
| assistant | writer.intro | new | ثلاثة أسئلة قصيرة، وكلها اختيارية. يكتب مشبكني الاقتراح من إجاباتك ومن ملفك. | Three short questions, all optional. Mashbakni writes the suggestion from your answers and your profile. | שלוש שאלות קצרות, כולן רשות. משבקני כותב את ההצעה מהתשובות ומהפרופיל שלך. |
| assistant | writer.q (label and example) | new, replaces writer.notes | عملك اليوم، بجملة واحدة (مثلًا: أقود فريق بيانات في شركة تأمين) / ما الذي يميّزك في مجالك؟ (مثلًا: محاسبة لشركات الطاقة المتجددة) / ما المهم أن يعرفه الأعضاء عنك؟ (مثلًا: يسعدني الحديث مع من يبدأ طريقه في المجال) | What you do today, in one sentence (e.g. I lead a data team at an insurance company) / What sets you apart in your field? (e.g. accounting for renewable energy companies) / What should members know about you? (e.g. happy to talk with people starting out in the field) | העבודה שלך היום, במשפט אחד (למשל: הובלת צוות דאטה בחברת ביטוח) / מה מייחד אותך בתחום? (למשל: חשבונאות לחברות אנרגיה מתחדשת) / מה חשוב שחברות וחברי משבק ידעו עליך? (למשל: אשמח לדבר עם מי שמתחילים בתחום) |
| assistant | writer.notes | removed (one empty box became three short questions) | | | |
| src/lib/drafts.ts | ABOUT_LEAD (the line Mashbakni introduces a suggested About me with) | new | نبذة مقترحة لملفك | Suggested About me for your profile | תיאור מוצע לפרופיל שלך |
| site-pages | policy, Mashbakni paragraph | changed | adds: what is saved when the wanted work is said to Mashbakni, and that a suggested About me is saved only on «حفظ في ملفي» | same, in English | same, in Hebrew |

### D96: audit of 22 Nov 2026, round 1 (22 Nov 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| ui-client | fieldRequired | new (the browser's "required" bubble, in the page's language) | هذا الحقل مطلوب. | This field is required. | שדה חובה. |
| ui-client | fieldEmail | new (the browser's "not an email" bubble, in the page's language) | يُرجى إدخال بريد إلكتروني صحيح. | Please enter a valid email address. | נא להזין כתובת אימייל תקינה. |
| error-page | notFound.title | new (replaces the one line in three languages «لم نجد هذه الصفحة · Page not found · העמוד לא נמצא»); also the tab title | لم نجد هذه الصفحة | We could not find this page | לא מצאנו את העמוד הזה |
| error-page | notFound.text | new | ربما تغيّر الرابط أو حُذف المحتوى. | The link may have changed or the content was removed. | ייתכן שהקישור השתנה או שהתוכן הוסר. |
| error-page | notFound.ask | new (second button, inside the member area only; the first button reuses `home`) | سؤال مشبكني | Ask Mashbakni | לשאול את משבקני |
| member-area | jobs.noMatch | new (a search word that matched no job; the button under it reuses guidance `find.clearSearch`) | لا نتائج لهذا البحث. يمكن تجربة كلمة بالإنجليزية مثل Engineer أو إزالة التصفية. | No results for this search. Try another word, such as Engineer, or clear the filters. | אין תוצאות לחיפוש הזה. אפשר לנסות מילה באנגלית כמו Engineer או להסיר את הסינון. |
| member-area | members.search | changed (the hint was cut on a phone; the search itself still covers the job title) | بحث بالاسم أو الشركة أو المهارة (was: بحث بالاسم، المسمى، الشركة أو المهارة) | Search name, company or skill (was: Search by name, title, company or skill) | חיפוש לפי שם, חברה או מיומנות (was: חיפוש לפי שם, תפקיד, חברה או מיומנות) |

### D97: the door scanner, the deletion email, the accept question (23 Nov 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | next.door.sub | changed (the page now has its own scanner) | "مسح التذاكر" يفتح الكاميرا ويبقيها مفتوحة من تذكرة إلى أخرى. يمكن أيضًا كتابة رمز التذكرة أو البحث بالاسم في القائمة. | "Scan tickets" opens the camera and keeps it open from one ticket to the next. You can also type a ticket code or search the list by name. | "סריקת כרטיסים" פותחת את המצלמה ומשאירה אותה פתוחה מכרטיס לכרטיס. אפשר גם להקליד קוד כרטיס או לחפש שם ברשימה. |
| guidance | next.door.scan | new (the button and the scanner's title) | مسح التذاكر | Scan tickets | סריקת כרטיסים |
| guidance | next.door.scanHint | new | توجيه الكاميرا إلى رمز QR في التذكرة | Point the camera at the QR code on the ticket | מכוונים את המצלמה אל קוד ה-QR שבכרטיס |
| guidance | next.door.scanStarting | new | جارٍ فتح الكاميرا | Opening the camera | המצלמה נפתחת |
| guidance | next.door.scanDenied | new | لم نتمكن من فتح الكاميرا. يمكن السماح بها من إعدادات المتصفح، أو كتابة رمز التذكرة، أو البحث بالاسم. | We could not open the camera. Allow it in the browser settings, type the ticket code, or search by name. | לא הצלחנו לפתוח את המצלמה. אפשר לאשר אותה בהגדרות הדפדפן, להקליד את קוד הכרטיס או לחפש לפי שם. |
| guidance | next.door.scanLooking | new | جارٍ البحث عن التذكرة | Looking up the ticket | מחפשים את הכרטיס |
| guidance | next.door.scanFailed | new | تعذّر التحقق من التذكرة. يمكن المحاولة مرة أخرى. | We could not check the ticket. Please try again. | לא הצלחנו לבדוק את הכרטיס. אפשר לנסות שוב. |
| guidance | next.door.scanAnother | new (back to the camera without confirming, and after a ticket that was refused) | تذكرة أخرى | Another ticket | כרטיס אחר |
| guidance | next.door.byName | new (the button in the scanner and the search field over the list) | بحث بالاسم | Search by name | חיפוש לפי שם |
| guidance | next.door.noMatch | new | لا اسم مطابق في القائمة. | No matching name in the list. | אין שם תואם ברשימה. |
| notify/templates | account_deletion_requested.subject | new email | استلمنا طلب حذف حسابك | We received your request to delete your account | קיבלנו את הבקשה למחיקת החשבון |
| notify/templates | account_deletion_requested.body | new email | أهلًا {name}، / سنحذف حسابك وبياناتك حتى {date}. إذا تغيّر رأيك، يمكن إلغاء الطلب من إعدادات الحساب قبل هذا التاريخ. / إذا لم يكن هذا الطلب منك، يمكن إلغاؤه من المكان نفسه. | Hi {name}, / We will delete your account and your data by {date}. If you change your mind, you can cancel the request in your account settings before that date. / If this request did not come from you, you can cancel it in the same place. | שלום {name}, / נמחק את החשבון ואת הנתונים שלך עד {date}. אם ההחלטה תשתנה, אפשר לבטל את הבקשה בהגדרות החשבון לפני התאריך הזה. / אם הבקשה לא הגיעה ממך, אפשר לבטל אותה באותו מקום. |
| notify/templates | account_deletion_requested.cta | new | إعدادات الحساب | Account settings | הגדרות החשבון |
| admin-ops | applications.approveTitle | new (the question before accepting) | قبول الطلب: {name} | Approve application: {name} | אישור הבקשה: {name} |
| admin-ops | applications.approveBody | new | سنرسل رسالة الترحيب الآن بالبريد وواتساب. | The welcome message is sent now by email and WhatsApp. | הודעת הברוכים הבאים תישלח עכשיו במייל ובוואטסאפ. |
| admin-ops | applications.approveSend | new | قبول وإرسال الترحيب | Approve and send the welcome | אישור ושליחת הודעת הברוכים הבאים |

### D99: the WhatsApp template list says where it comes from and when a refresh failed (25 Nov 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| admin | notifications.campaign.catalogFrom | new: under the template dropdown | القوالب الجاهزة للإرسال من هنا: {count}، من حساب واتساب {waba}، آخر قراءة {time}. | Templates you can send here: {count}, from WhatsApp account {waba}, read at {time}. | תבניות שאפשר לשלוח מכאן: {count}, מחשבון WhatsApp {waba}, נקראו ב-{time}. |
| admin | notifications.campaign.catalogStale | new: when reading the list from Meta failed and the page shows the last list it had | تعذّر تحديث القائمة من Meta الآن، فالمعروض هو القائمة من {time}. يمكن محاولة التحديث مرة أخرى بعد قليل. | The list could not be refreshed from Meta just now, so this is the list from {time}. Try refreshing again in a moment. | לא ניתן היה לרענן את הרשימה מ-Meta כרגע, ולכן מוצגת הרשימה מ-{time}. אפשר לנסות לרענן שוב בעוד רגע. |

### «تشبيك», not «لقاء تشبيك», for the talk between two members (28 Nov 2026)

Mustafa, 18 Nov 2026: networking between two members is «تشبيك», not a meeting. Arabic only; English and Hebrew unchanged. Not changed: the onboarding answer «لقاء تشبيك عن مجالي» (a saved answer value, needs a data migration), event titles (an event is a meeting) and the privacy policy (waits for Mustafa's review).

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | profile.given.chats | was «لقاءات تشبيك» | تشبيك مع أعضاء | (unchanged) | (unchanged) |
| notify-vars | monthly.chats | was «لقاءات تشبيك مع أعضاء: {n}» | تشبيك مع أعضاء: {n} | (unchanged) | (unchanged) |
| member-extra | profile.offerTextNoGoal | «في لقاء تشبيك قصير» became «في تشبيك قصير» | مرحبًا {first}، رأيت ملفك في مشبك. يسعدني أن أشاركك تجربتي في تشبيك قصير. | (unchanged) | (unchanged) |

### D100: pre-launch review of 28 Nov 2026 (28 Nov 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| tour | steps.welcome.t | changed (Mashbakni leads the tour in the first person) | أنا مشبكني (was: جولة سريعة في مشبك) | I'm Mashbakni | אני משבקני |
| tour | steps.welcome.b | changed | دقيقة واحدة وأعرّفك على أهم الأماكن في مشبك. يمكن تخطّي الجولة الآن وإعادتها لاحقًا من الحساب. | One minute and I'll show you the main places in Mashbak. You can skip the tour now and replay it later from your account. | דקה אחת ואראה לך את המקומות החשובים במשבק. אפשר לדלג עכשיו ולחזור לסיור אחר כך מהחשבון. |
| tour | steps.mashbakni.b | changed (first person; names what it does: people, jobs, programs, a message) | هذا مكاني. أنا مساعد مشبك بالذكاء الاصطناعي: يمكنك سؤالي عمّن يستطيع المساعدة، وعن الوظائف والبرامج التي تناسبك، أو نكتب معًا رسالة. | This is my spot. I'm Mashbak's AI assistant: ask me who can help, which jobs and programs fit you, or we can write a message together. | זה המקום שלי. אני עוזר הבינה המלאכותית של משבק: אפשר לשאול אותי מי יכול לעזור, אילו משרות ותוכניות מתאימות לך, או שננסח יחד הודעה. |
| tour | steps.jobs.b | changed (rule of 22 Nov: not every job has a member inside the company) | وظائف في شركات مختلفة. حيث يعمل أعضاء من مشبك، يمكن طلب توصية منهم. | Jobs at a range of companies. Where Mashbak members work, you can ask them for a referral. | משרות בחברות שונות. במקום שבו עובדים חברי קהילת משבק, אפשר לבקש מהם המלצה. |
| landing-page | hero.login | changed (one name for the same door as the header) | دخول الأعضاء (was: تسجيل الدخول) | Member sign-in | כניסת חברים |
| public-site | application.successBody | changed (the answer comes by email and WhatsApp, as the home page says) | ... خلال 5 إلى 7 أيام عمل عبر البريد الإلكتروني وواتساب. | ... by email and WhatsApp within 5 to 7 working days. | ... במייל ובוואטסאפ בתוך 5 עד 7 ימי עבודה. |
| public-site | reviews.body | changed (three verbs in a row read as a brochure) | أعضاء يحكون بكلماتهم ماذا تغيّر عندهم منذ دخلوا مشبك. | Members tell in their own words what changed for them since they joined Mashbak. | חברות וחברי קהילה מספרים במילים שלהם מה השתנה אצלם מאז שהצטרפו למשבק. |
| public-site | cta.a, cta.b, cta.c, cta.body | changed (the inner pages close with the home page's own line; b and c are empty now) | مجتمع يدفعك إلى الأمام / شبكة من المهنيين والمهنيات العرب، يدعم بعضهم بعضًا في الترقية والقيادة وتغيير المسار المهني. | A community that moves you forward / A network of Arab professionals committed to helping each other get promoted, lead and change direction. | קהילה שמקדמת אתכם / רשת של אנשי ונשות מקצוע ערבים שמחויבים לעזור זה לזה להתקדם, להוביל ולשנות כיוון. |
| public-site | about.cardTop | changed | ماذا يحدث في مشبك؟ (was: أكثر من مجتمع) | What happens in Mashbak | מה קורה במשבק? |
| public-site | about.body | changed ({companies} = the number from HERO_FACTS) | أعضاء مشبك يعملون اليوم في أكثر من {companies} شركة. يلتقون في قهوة مشبك وجلسات CEO والمؤتمر السنوي، ومن يحتاج توصية أو نصيحة يجد بينهم من يردّ. | Mashbak members work at more than {companies} companies today. They meet at Qahwa Mashbak, CEO sessions and the annual conference, and whoever needs a referral or advice finds someone among them who answers. | חברות וחברי משבק עובדים היום ביותר מ-{companies} חברות. הם נפגשים בקפה משבק, במפגשי CEO ובכנס השנתי, ומי שצריך המלצה או עצה מוצא ביניהם מי שיענה. |
| public-site | about.stations.title, sub | new (About page: the five stations) | محطات مشبك الخمس / كل برنامج في مشبك ينتمي إلى واحدة من خمس محطات. | Mashbak's five stations / Every Mashbak program belongs to one of five stations. | חמש התחנות של משבק / כל תוכנית במשבק שייכת לאחת מחמש תחנות. |
| public-site | about.stations.items | new, five rows (name / programs) | التموضع: «أنا من مشبك»، مقالات، بودكاست، محاضرات. تبادل الخبرات: قهوة مشبك، ملتقى المحاسبين، نادي الهايتك. التدريبات: Career Boost، ورشات. التشبيك: مشبك Connects، المؤتمر السنوي، مشبكني. القيادة: جلسة CEO، عَ قدّ التحدّي، الطاقم القيادي. | Positioning, Peer learning, Training, Networking, Leadership (programs as in the file) | מיצוב, למידת עמיתים, הכשרות, נטוורקינג, מנהיגות |
| notify/templates | application_approved.subject, body | changed (no exclamation mark, no form-letter opening) | أهلًا {name}، / قُبل طلبك وصرت من أعضاء مشبك. أنت الآن بين مهنيين ومهنيات عرب يدعم بعضهم بعضًا. / الخطوات التالية: ... (unchanged) | Welcome to Mashbak: your application was approved / Hi {name}, / Your application was approved and you are now a Mashbak member, among Arab professionals who support each other. | ברוכים הבאים למשבק: הבקשה שלך אושרה / שלום {name}, / הבקשה שלך אושרה, ומעכשיו יש לך מקום בקהילת משבק ... |
| notify/templates | admin_new_application.subject, body | changed (one alert an hour with the number waiting, {pending}, in place of one email per application) | طلبات انضمام بانتظار المراجعة: {pending} / عدد طلبات الانضمام بانتظار المراجعة: {pending} / آخر طلب وصل: ... / يصل هذا التنبيه مرة واحدة في الساعة على الأكثر. | Applications waiting for review: {pending} / ... The latest one: ... / This alert comes at most once an hour. | בקשות הצטרפות ממתינות לבדיקה: {pending} / ... ההתראה הזו נשלחת לכל היותר פעם בשעה. |
| admin | notifications.paused, pausedHint | changed (the Mashbakni budget warns, it no longer stops) | تجاوز الميزانية / تجاوز إنفاق هذا الشهر الميزانية المحددة. مشبكني يواصل العمل، ويصل الفريق تنبيه يومي حتى أول الشهر القادم. | Over budget / This month's spend is over the budget. Mashbakni keeps working, and the team gets one alert a day until the 1st of next month. | חריגה מהתקציב / ההוצאה החודשית עברה את התקציב. משבקני ממשיך לפעול, והצוות מקבל התראה אחת ביום עד ה-1 בחודש הבא. |
| seed/data/faqs | rows 9 to 13 | new (five questions members ask after they are in; inserted by the content seed on deploy) | من يرى رقم هاتفي؟ · كيف أطلب توصية لوظيفة؟ · ما هو مشبكني وماذا يعرف عني؟ · كيف أحذف حسابي؟ · أنا في مشبك من قبل، لماذا أسجّل من جديد؟ | Who sees my phone number? · How do I ask for a referral? · What is Mashbakni and what does it know about me? · How do I delete my account? · I am already in Mashbak. Why do I register again? | (in the file) |

No new string for the birth-date message: the join form now shows the existing `application.ageError` on the date field itself. The Admin applications search reuses `admin.members.searchPh` and `common.search`.


### D101: Terms of use and the station icons (28 Nov 2026)

Mustafa, 28 Nov 2026: "Terms of use, draft, do what's recommended, and make it live." The earlier draft (D90) was not in this repository, so the text was written again from the security review's list (SEC-08). It is not legal advice; Co-Impact's counsel may still revise it.

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| site-pages | terms.title, sub, sections (13) | new page `/terms` | شروط الاستخدام / قواعد واضحة تحفظ مشبك مجتمعًا مهنيًا يثق أعضاؤه ببعضهم | Terms of use / Clear rules that keep Mashbak a professional community whose members trust each other | תנאי שימוש / כללים ברורים ששומרים על משבק כקהילה מקצועית שהחברים בה סומכים זה על זה |
| site-pages | seo.terms, footer.terms | new (footer link next to the privacy policy) | شروط الاستخدام | Terms of use | תנאי שימוש |
| public-site | application.and, application.termsLink | new (join form consent now names both documents) | أوافق على سياسة الخصوصية وشروط الاستخدام | I agree to the privacy policy and terms of use | אישור מדיניות הפרטיות ותנאי השימוש |

No new string for the station icons: the About page's five stops now show the brand kit's pillar icons (`public/media/stations/*.webp`, from 03_Pillar_Icons on their colour circle) in place of plain colour dots.

### Home: "met members at <event>?" (28 Nov 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | hub.metAt.title | new: the card on Home from the day after an event the member came to, for 7 days | تعرّفت على أعضاء في «{event}»؟ | Met members at “{event}”? | הכרת חברות וחברים ב“{event}”? |
| guidance | hub.metAt.sub | new | طلب تشبيك الآن يكمل الحديث الذي بدأ في الفعالية. | A chat request now picks up the conversation you started at the event. | בקשה לשיחה עכשיו ממשיכה את השיחה שהתחילה באירוע. |
| guidance | hub.metAt.request | new: the button next to each person (opens the member's تشبيك form) | طلب تشبيك | Chat request | בקשה לשיחה |
| guidance | hub.metAt.all | new: the link to the event's "Who came" list | كل من حضر | Everyone who came | כל מי שהשתתף |

### D101: inside the platform, the emails and the home page (28 Nov 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| member-extra | accepted.conTitle, conBody, conNoPhone, profile | new (Activity, right after a yes to a تشبيك request, with the WhatsApp button) | موافقتك وصلت إلى {name} / الخطوة التالية رسالة قصيرة على واتساب للاتفاق على موعد. النص جاهز، ويمكن تعديله قبل الإرسال. / أصبحت طريقة التواصل معك ظاهرة في صفحتك، والخطوة التالية عند {name}. / صفحة {name} | You accepted {name}'s request / Next comes a short WhatsApp message to agree on a time. The text is ready, and you can change it before sending. / How to reach you now shows on your profile, and the next step is with {name}. / {name}'s profile | ההסכמה שלך נשלחה אל {name} / השלב הבא: הודעה קצרה בוואטסאפ לתיאום מועד. הנוסח מוכן, ואפשר לשנות אותו לפני השליחה. / דרך יצירת הקשר איתך מופיעה עכשיו בפרופיל שלך, והצעד הבא אצל {name}. / הפרופיל של {name} |
| member-extra | accepted.refTitle, refBody | new (the same after a yes to a referral request) | موافقتك على التوصية وصلت إلى {name} / الوظيفة والسيرة الذاتية هنا، لتقديم التوصية داخل شركتك. | You accepted {name}'s referral request / The job and the CV are here, for the referral inside your company. | ההסכמה שלך להמלצה נשלחה אל {name} / המשרה וקורות החיים כאן, להגשת ההמלצה בתוך החברה שלך. |
| member-extra | experience | new (a member's page and card: the years carry a label; «14 سنة» alone read as an age) | الخبرة: {x} | Experience: {x} | ניסיון: {x} |
| member-area | asks.formTitleAsk | changed (the form is a question, not a request for help) | ما سؤالك؟ (was: ما نوع المساعدة المطلوبة؟) | What is your question? | מה השאלה שלך? |
| member-area | asks.titlePh, bodyPh | changed | مثلًا: من جرّب الانتقال من الهندسة إلى إدارة المنتجات؟ / تفاصيل تساعد على إجابة دقيقة | e.g. Who has moved from QA to Product? / Details that help people give a precise answer | למשל: מי עבר מפיתוח לניהול מוצר? / פרטים שיעזרו לתת תשובה מדויקת |
| guidance | invite.* | removed (Account: "invite a colleague". Mashbak does not ask members to bring people in) | | | |
| notify-vars | email.signoff | new (the team's closing lines under an email it writes to one person) | مع التحية، / فريق مشبك | Best regards, / The Mashbak team | בברכה, / צוות משבק |
| notify-vars | email.footerMember, footerSettings | new (replace the one long underlined footer line) | تصلك هذه الرسالة لأنك عضو في مشبك. / إعدادات الإشعارات | You are receiving this email because you are a member of Mashbak. / Notification settings | המייל הזה נשלח אליך במסגרת החברות שלך במשבק. / הגדרות ההתראות |
| notify-vars | email.footerPublic, footerTeam | new (an applicant cannot open the settings; the team's own notices) | تصلك هذه الرسالة لأنك قدّمت طلب انضمام إلى مشبك أو راسلت فريقه. / رسالة داخلية لفريق مشبك. | You are receiving this email because you applied to join Mashbak or wrote to its team. / An internal message for the Mashbak team. | המייל הזה נשלח אליך בעקבות בקשת הצטרפות למשבק או פנייה לצוות. / הודעה פנימית לצוות משבק. |
| app-dictionary | login.code_email.lead, valid, ignore, why, body | new and changed (the sign-in code email in the same frame as every other email) | رمز دخولك إلى مشبك: / الرمز صالح لمدة 10 دقائق، ولمرة واحدة. / إذا لم تطلب هذا الرمز، يمكن تجاهل هذه الرسالة. لن يدخل أحد إلى حسابك من دونه. / تصلك هذه الرسالة لأن رمز دخول إلى مشبك طُلب لهذا البريد الإلكتروني. | Your sign-in code for Mashbak: / The code is valid for 10 minutes and works once. / If you did not ask for this code, you can ignore this email. Nobody can sign in to your account without it. / You are receiving this email because a Mashbak sign-in code was requested for this address. | קוד הכניסה שלך למשבק: / הקוד בתוקף למשך 10 דקות, לשימוש חד-פעמי. / אם לא ביקשת את הקוד, אפשר להתעלם מהמייל הזה. אי אפשר להיכנס לחשבון שלך בלעדיו. / המייל הזה נשלח כי התבקש קוד כניסה למשבק עבור הכתובת הזו. |
| notify/templates | application_received.body | changed (what happens next as three short lines) | شكرًا على طلب الانضمام إلى مشبك. وصلنا الطلب، وهذا ما يحدث بعده: • يراجع فريق مشبك الطلب خلال 5 إلى 7 أيام عمل. • قد تشمل المراجعة مقابلة هاتفية قصيرة. • يصلك القرار برسالة على هذا البريد الإلكتروني. إلى ذلك الحين، يمكنك التعرّف على برامج مشبك. | see templates.json | see templates.json |
| notify/templates | application_approved.subject, body | changed (a short welcome as the subject; the first steps as three lines) | أهلًا بك في مشبك / قُبل طلب انضمامك، وصرت من أعضاء مشبك: مجتمع من المهنيين والمهنيات العرب يدعم بعضهم بعضًا في العمل. للبدء: • الدخول إلى مشبك بهذا البريد الإلكتروني. • إكمال ملفك الشخصي، ليعرف الأعضاء بماذا يمكن سؤالك. • التعرّف على الأعضاء وطلب أول تشبيك. | Welcome to Mashbak / see templates.json | ברוכים הבאים למשבק / see templates.json |
| notify/templates | connection_accepted.body | changed (no "good news" opening; the next step named) | وصلت موافقة {from} على طلب التشبيك. طريقة التواصل ظاهرة الآن في صفحة {from}، والخطوة التالية رسالة قصيرة للاتفاق على موعد. | see templates.json | see templates.json |
| notify/templates | application_rejected, account_deletion_requested, contact_received, connection_request, request_waiting, request_no_answer, job_application, ask_reply, event_registered, event_waitlisted, event_promoted, event_reminder, event_survey, event_cancelled | changed (one idea per paragraph, no exclamation marks, موافقة and اعتذار between members, ردّ with its shadda, the ticket "on the event page") | see templates.json | see templates.json | see templates.json |
| landing-page | hero.sub | changed (two sentences in place of a five-line paragraph on a phone) | مجتمع كو-إمباكت للمهنيين والمهنيات العرب. أعضاء يفتح بعضهم لبعض أبواب الشركات، ويتبادلون الخبرة، ويتقدمون معًا نحو الإدارة والقيادة. | Co-Impact's community of Arab professionals. Members open doors into companies for each other, share what they have learned, and move together toward management and leadership. | הקהילה של קו-אימפקט לאנשי ונשות מקצוע ערבים. חברות וחברים שפותחים זה לזה דלתות בחברות, משתפים ניסיון, ומתקדמים יחד לתפקידי ניהול והובלה. |
| public-site | reviews.titleA (B and C empty), reviews.body | changed (was: قصص نجاح بدأت من هنا) | بكلمات الأعضاء / ماذا تغيّر عندهم منذ دخلوا مشبك. | In members' words / What changed for them since they joined Mashbak. | במילים של החברות והחברים / מה השתנה אצלם מאז שהצטרפו למשבק. |
| public-site | programs.titleA, titleB | changed (was: برامج صُمّمت لترفع السقف) | برامج مشبك | Mashbak programs | התוכניות של משבק |
| public-site | events.coming.badge, title, month, year, note | new (the "coming soon" card for the annual conference: no page, no registration; shown while the setting COMING_EVENT is true) | قريبًا / المؤتمر السنوي لمشبك / يناير / 2027 / التفاصيل قريبًا. التسجيل لم يُفتح بعد، وسيكون للأعضاء من هنا. | Coming soon / Mashbak annual conference / January / 2027 / Details soon. Registration is not open yet, and it will be for members, from here. | בקרוב / הכנס השנתי של משבק / ינואר / 2027 / הפרטים בקרוב. ההרשמה עדיין לא נפתחה, והיא תהיה לחברות ולחברים, מכאן. |
| admin-ops | settings.labels.COMING_EVENT | new (the setting's name in Admin) | بطاقة «قريبًا» للمؤتمر السنوي في صفحات الفعاليات (true للإظهار، false للإخفاء) | The "coming soon" card for the annual conference on the Events pages (true shows it, false hides it) | כרטיס «בקרוב» לכנס השנתי בעמודי האירועים (true מציג, false מסתיר) |

Not text: the WhatsApp messages are templates approved by Meta and live in the WhatsApp account, not in this repository. Their wording cannot change without a new approval, so none was touched here.

### D102: who the two clubs are for (28 Nov 2026, evening)

Program text lives in the `programs` table. The seed file changes for new databases; migration 0042 gives existing rows the new text, only while they still hold the seeded text (a program edited in Admin keeps the admin's text).

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| seed/data/programs + migration 0042 | accountnet-accounting-hub: summary, body (paragraphs 1, 2 and the joining sentence), target_audience, benefits[2] | changed (Mostafa: only accountants, five or more years of experience; finance roles outside accounting are no longer named) | ملتقى المحاسبين، بالشراكة مع نتAccount‏: مساحة مهنية ضمن مشبك لمحاسبين ومحاسبات ومدققي حسابات بخبرة خمس سنوات فأكثر. / لمن الملتقى؟ لمحاسبين ومحاسبات ومدققي حسابات بخبرة خمس سنوات فأكثر في المهنة، في مكاتب التدقيق أو في الأقسام المالية للشركات. الملتقى لأهل المحاسبة فقط. | The Accountants' Forum, in partnership with AccountNet: a professional space within Mashbak for accountants and auditors with five or more years of experience. | see programs.json |
| seed/data/programs + migration 0042 | leadtech-high-tech-club: title (en, he), summary, body (paragraphs 1, 2 and the joining sentence), target_audience | changed (Mostafa: technical roles in high-tech only, four or more years; the name is spelled LeadTek, with a K) | مساحة مهنية ضمن مشبك، بالشراكة مع Hasoub Labs، لمن يعملون في الأدوار التقنية في الهايتك بخبرة أربع سنوات فأكثر. / لمن النادي؟ لمن يعملون في الأدوار التقنية في الهايتك بخبرة أربع سنوات فأكثر في مجالهم: البرمجة، البيانات، الأمن السيبراني، إدارة المنتج والتصميم. النادي للأدوار التقنية فقط، ويناسب خصوصًا من يتجه إلى دور قيادي: قيادة فريق، إدارة مجموعة، أو دور تقني رفيع. | LeadTek, High-Tech Club / A professional space within Mashbak, in partnership with Hasoub Labs, for people in technical roles in high-tech with four or more years of experience. | LeadTek, מועדון ההייטק / see programs.json |

No other new string in D102 (the hero, the closing band, the fade above the tab bar and the motion are not text).

### D104: profile photo link, completion items, the middle answer on job offers (29 Nov 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | next.jobSearch.options[1] | new (the middle answer is back, between yes and no; D69 had removed it) | نعم، إذا كانت الفرصة استثنائية | Yes, if the opportunity is exceptional | כן, אם ההזדמנות יוצאת דופן |
| guidance | next.completion.pick | new (above the missing items, each a link) | اختاروا ما تضيفونه أولًا: | Pick what to add first: | בחרו מה להוסיף קודם: |
| guidance | next.completion.more | new (home page, after the first three items) | كل ما ينقص ملفك | Everything your profile is missing | כל מה שחסר בפרופיל |
| member-opportunities | profile.photoAdd | new (profile page, when there is no photo yet; «تغيير الصورة» when there is one) | إضافة صورة | Add photo | הוספת תמונה |

### D106: what your profile lacks, on the تشبيك request form (2 Dec 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | next.requestHint.text | new (in the request dialog, only while the asker's photo, current role or help offers are missing; {x} lists them with next.completion.items) | ملفك أول ما يُرى قبل الردّ على طلبك. ينقص ملفك: {x}. | Before replying, the member looks at your profile. Your profile is missing: {x}. | לפני שעונים לבקשה, מסתכלים על הפרופיל שלך. חסר בפרופיל: {x}. |
| guidance | next.requestHint.cta | new (opens the profile part that holds the first missing item) | إكمال الملف | Complete your profile | השלמת הפרופיל |

### D107: a second field, «تعارف هذا اليوم», one more reason for a suggested person, community insights (2 Dec 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | next.introTitle | changed (Mostafa: «تعارف هذا اليوم»; was «تعارف هذا الأسبوع»; the person now takes turns daily among the five best matches) | تعارف هذا اليوم | Today's introduction | היכרות היום |
| profile-edit | sector2 | new (profile, "Name and work", next to the field) | مجال ثانٍ (اختياري) | Second field (optional) | תחום נוסף (לא חובה) |
| profile-edit | sector2Hint | new | عند العمل في مجالين، يظهر ملفك في كليهما. | If you work across two fields, your profile appears in both. | למי שעובדים בשני תחומים: הפרופיל מופיע בשניהם. |
| guidance | rec.why.pTarget | new (why a person is suggested: their title is in the job field or role the member chose) | من المجال أو الدور الذي اخترته للبحث عن عمل | Works in a field or role you chose | מהתחום או מהתפקיד שבחרת |
| admin | overview.insights.* | new (admin overview, "Community insights": title, sub and the card titles and rows) | ملامح المجتمع / أرقام مجمّعة مما كتبه الأعضاء النشطون في ملفاتهم، دون أسماء. / see admin.json | Community insights / Totals from what active members wrote on their profiles. No names. / see admin.json | תמונת הקהילה / see admin.json |

### D108: "I'm looking for a mentor" on the profile (2 Dec 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| guidance | next.mentee.request | new (profile, the private part "What I'm looking for", a switch) | أبحث عن مرشد أو مرشدة | I'm looking for a mentor | מעניין אותי למצוא מנטורית או מנטור |
| guidance | next.mentee.hint | new | لا يراه الأعضاء. يظهر لفريق مشبك فقط، لمعرفة من يبحث عن إرشاد. | Members don't see this. Only the Mashbak team does, to know who is looking for mentoring. | חברות וחברי הקהילה לא רואים את זה. רק צוות משבק, כדי לדעת מי מחפשים מנטורינג. |
| guidance | next.mentee.adminTitle, adminSub, none | new (Admin, Members, under the mentor requests) | يبحثون عن إرشاد / أعضاء فعّلوا «أبحث عن مرشد أو مرشدة» في ملفهم، أو اختاروا ذلك هدفًا عند الانضمام. لا يراه الأعضاء الآخرون. / لا أحد حاليًا. | Looking for a mentor / see guidance.json / Nobody right now. | מחפשים מנטורינג / see guidance.json / אין כרגע. |
| guidance | next.mentee.more | new (Admin, Members: opens the rest of the list after the first eight) | عرض الكل ({n}) | Show all ({n}) | הצגת הכול ({n}) |
| admin | overview.insights.mentorsSeek | new (a row of the mentoring card in Community insights) | يبحثون عن مرشد أو مرشدة | Looking for a mentor | מחפשים מנטורינג |

### D109 to D113: decisions after the full analysis (2 Dec 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| onboarding | goals.options[6] | new (welcome question 1, seventh answer) | التطوّر في دوري الحالي | Growing in my current role | התפתחות בתפקיד הנוכחי |
| onboarding | saved | changed («صارت» to «أصبحت»; en and he unchanged) | شكرًا. أصبحت الاقتراحات أقرب إليك. | (unchanged) | (unchanged) |
| guidance | next.askGoal[6] | new (the question suggested for Mashbakni for the new goal) | كيف أتطوّر في دوري الحالي، ومن هنا في دور مشابه؟ | How do I grow in my current role, and who here is in a similar one? | איך להתפתח בתפקיד הנוכחי, ומי כאן בתפקיד דומה? |
| notify templates | application_approved.body | changed («وصرت» to «وأصبحت»; the sign-in line names the email or the phone number, true since D114) | قُبل طلب انضمامك، وأصبحت من أعضاء مشبك ... • الدخول إلى مشبك بالبريد الإلكتروني أو رقم الهاتف المسجَّل في طلبك. | • Sign in to Mashbak with the email address or phone number you registered with. | • כניסה למשבק עם כתובת המייל או מספר הטלפון שנרשמת איתם. |
| admin-ops | rejectBody | changed (the reject dialog: the notice goes the next working morning) | يُرسل الرفض صباح يوم العمل التالي بالبريد وواتساب. إعادة الطلب إلى «قيد المراجعة» قبل ذلك تلغي الإرسال. | The rejection is sent on the morning of the next working day, by email and WhatsApp. Moving the application back to pending before then cancels it. | הדחייה תישלח בבוקר יום העבודה הבא, במייל ובוואטסאפ. החזרת הבקשה למצב "ממתין" לפני כן מבטלת את השליחה. |
| admin-ops | rejectNoNotice | new (the reject dialog on an application already rejected with nothing planned) | لا إشعار مجدول لهذا الطلب. | No notice is planned for this application. | לא מתוכננת הודעה לבקשה הזו. |
| admin-ops | rejectNoticeDue, rejectNoticeSent | new (on a rejected application) | يُرسل إشعار الرفض في {when}. / أُرسل إشعار الرفض في {when}. | The rejection notice goes out on {when}. / The rejection notice went out on {when}. | הודעת הדחייה תישלח ב-{when}. / הודעת הדחייה נשלחה ב-{when}. |
| admin-ops | rejectSend | changed (the button no longer sends at once) | رفض الطلب | Reject application | דחיית הבקשה |
| app-dictionary | admin applications notifyHint | changed | عند القبول تصل رسالة بريد وواتساب فورًا إلى من قدّم الطلب، وعند الرفض صباح يوم العمل التالي. | The applicant gets an email and a WhatsApp message: at once on approval, on the morning of the next working day on rejection. | מייל והודעת וואטסאפ נשלחים למגישי הבקשה: מיד באישור, ובבוקר יום העבודה הבא בדחייה. |
| guidance | next.completion.hide | new (the X on the home profile bar, read by screen readers) | إخفاء لمدة أسبوعين | Hide for two weeks | הסתרה לשבועיים |
| app-shell-navigation | live.view, live.close | new (the toast of a new notification) | عرض / إغلاق | View / Close | לצפייה / סגירה |
| admin | overview.insights.topics, topicNames.* | new (admin overview card and its nine topic names) | مواضيع الأسئلة لمشبكني، آخر 4 أسابيع / وظائف وتوصيات، السيرة الذاتية والملف، مقابلات العمل، الراتب والتفاوض، المسار المهني والإدارة، أشخاص وتشبيك، فعاليات، استخدام مشبك، مواضيع أخرى | What members ask Mashbakni, last 4 weeks / Jobs and referrals, CV and profile, Job interviews, Salary and negotiation, Career path and management, People and networking, Events, Using Mashbak, Other topics | על מה שואלים את משבקני, 4 השבועות האחרונים / משרות והמלצות, קורות חיים ופרופיל, ראיונות עבודה, שכר ומשא ומתן, מסלול קריירה וניהול, אנשים ונטוורקינג, אירועים, שימוש במשבק, נושאים אחרים |
| site-pages | policy.sections[4].p, policy.lastUpdated | changed (privacy policy, Mashbakni: the topic of each question is counted; date 2 Dec 2026) | لا نحفظ محادثاتك معه. نعدّ فقط الموضوع العام لكل سؤال (مثل السيرة الذاتية أو مقابلات العمل)، دون نصّه ودون ربطه بك، لنعرف ما يحتاجه الأعضاء. | We only count the general topic of each question (for example CV or job interviews), without its text and without linking it to you, to learn what members need. | אנחנו סופרים רק את הנושא הכללי של כל שאלה (למשל קורות חיים או ראיונות עבודה), בלי הטקסט ובלי לקשר אותו אליכם, כדי לדעת מה החברות והחברים צריכים. |
| admin-ops | auditActions."account.open_by_phone" | new (audit log label, D114) | أول دخول برقم الهاتف | First sign-in by phone number | כניסה ראשונה עם מספר טלפון |

### D115: guards around the first sign-in by phone (3 Dec 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| notify templates | account_opened_by_phone.subject | new (email to the account's address when it is first opened by phone) | أول دخول إلى حسابك في مشبك برقم الهاتف | Your Mashbak account was opened by phone | החשבון שלך במשבק נפתח עם מספר טלפון |
| notify templates | account_opened_by_phone.body | new | أهلًا {name}، فُتح حسابك في مشبك لأول مرة برقم الهاتف المنتهي بـ {digits}. إذا كان هذا الدخول منك، فلا حاجة إلى أي خطوة. إذا لم يكن منك، يُرجى الردّ على هذه الرسالة وسنتحقّق من الأمر. | Hi {name}, Your Mashbak account was opened for the first time with the phone number ending in {digits}. If this was you, there is nothing to do. If it was not you, please reply to this email and we will look into it. | שלום {name}, החשבון שלך במשבק נפתח לראשונה עם מספר הטלפון שמסתיים ב-{digits}. אם הכניסה הזו שלך, אין צורך לעשות דבר. אם לא, אפשר להשיב למייל הזה ונבדוק את העניין. |
| admin-ops | members.page.emailCheck, emailVerified, emailUnverified | new (admin member page: row label and badge) | تأكيد البريد الإلكتروني / البريد مؤكد / البريد غير مؤكد | Email confirmation / Email confirmed / Email not confirmed | אישור המייל / המייל אושר / המייל לא אושר |

### D116: the UI and UX review (3 Dec 2026)

| File | Key | Change | ar | en | he |
|---|---|---|---|---|---|
| app-shell-navigation | loading | new (screen readers, while a member tab loads) | جارٍ التحميل | Loading | טוען |
| public-site | login.resendIn | new (the sign-in code step, before a new code may be sent) | إرسال رمز جديد بعد {t} | New code in {t} | קוד חדש בעוד {t} |
| member-area | requests.emptyUpdates, emptyUpdatesSub | new (Activity, Updates tab with nothing in it) | لا تحديثات بعد. / ستظهر هنا ردود الأعضاء على طلباتك وتذكيرات الفعاليات. | No updates yet. / Replies to your requests and event reminders will show here. | אין עדכונים עדיין. / כאן יופיעו תשובות לבקשות שלך ותזכורות לאירועים. |
| app-dictionary | events.goingCount | new (Events, the next event, from five registrations) | سجّل {n} من الأعضاء | {n} members registered | {n} חברים וחברות נרשמו |
| admin-ops | settings.switchOn, switchOff | new (admin Settings, an on/off setting) | مفعّل / متوقف | On / Off | פעיל / כבוי |
| admin | companies.howItWorks | new (admin Companies, opens the rest of the intro) | كيف تعمل المزامنة | How sync works | איך הסנכרון עובד |
| admin-ops | settings.labels.COMING_EVENT | changed (the true/false hint dropped: the setting is a switch now) | بطاقة «قريبًا» للمؤتمر السنوي في صفحات الفعاليات | The "coming soon" card for the annual conference on the Events pages | כרטיס «בקרוב» לכנס השנתי בעמודי האירועים |

### D117: privacy policy version 2.1 (7 Dec 2026)

| File | Key | Change |
|---|---|---|
| site-pages | policy.sections (ar, en, he) | rewritten to 15 sections after Co-Impact's policy 2.1 for Amendment 13: new "Who we are and who controls the database", "Giving information is voluntary", "Where the information is stored", "Contact us"; changed collect, use, sharing, providers (Dualhook), retention (three years), security, rights (30 days), changes. Full text in the file; for Mostafa and the data protection colleagues |
| site-pages | policy.version (ar, en, he) | new line under the date: الإصدار 2.1 · محدّثة وفق التعديل 13 لقانون حماية الخصوصية / Version 2.1 · updated for Amendment 13 to the Protection of Privacy Law / גרסה 2.1 · מעודכנת לתיקון 13 לחוק הגנת הפרטיות |
| site-pages | policy.lastUpdated | 2026-12-07 |
| site-pages | policy.sections (ar, en, he), 7 Dec update | added: Co-Impact's clause on passing a CV and contact details to a partner company or employer (sharing, uses, withdrawal), and the written security incident procedure with reporting when the law requires (security) |

### D118: CV consent asked once (7 Dec 2026)

| File | Key | Change |
|---|---|---|
| guidance | hub.cvShare.title, body, yes, no, doneYes, doneNo (ar, en, he) | new Home card: نمرّر سيرتك الذاتية لوظائف تناسبك؟ / Pass your CV on for jobs that fit you? / להעביר את קורות החיים שלך למשרות שמתאימות לך? with its body, the two answers and the two notices after an answer |
| member-area | profile.cvShare, profile.cvShareHint (ar, en, he) | new switch on the "CV and phone" part: يمكن لفريق مشبك تمرير سيرتي الذاتية لشركات شريكة / The Mashbak team may pass my CV to partner companies / צוות משבק רשאי להעביר את קורות החיים שלי לחברות שותפות, with the hint (one job, one employer at a time, never in lists, can be turned off) |
| profile-edit | who.contact (ar, en, he) | adds that the CV also goes to partner companies for a specific job, if the member agrees |
| admin-ops | members.page.cv, cvFile, cvOpen, cvNone, cvShare, cvShareYes, cvShareNo, cvShareNone, cvShareSince (ar, en, he) | new "CV" card on the admin member page: the CV link and the consent with its date |
| site-pages | policy.sections sharing (ar, en, he) | "told and asked before every transfer" replaced by: the consent is given or refused once in the app (Home or the CV part of the profile), can be changed there at any time, and a member can ask which employers received the CV |

### D119: safe items from Fadi's review (9 Dec 2026)

| File | Key | Change |
|---|---|---|
| public-site | about.transcriptTitle, about.transcriptNote, about.transcript (ar, en, he) | new: the intro video's full text under the video (نص الفيديو / Video transcript / תמליל הסרטון), 20 lines, Arabic as captioned, Hebrew and English translations |
| public-site | application.notice (ar, en, he) | new paragraph above the join form's submit button: giving the information is voluntary, without it the application cannot be reviewed, Co-Impact as controller uses it to review the application, run the membership and suggest people, events and jobs, approved members see the profile without email and date of birth, providers hold it for us, details in the policy |
| site-pages | accessibility.lastUpdated, a new section "فحص إمكانية الوصول / Accessibility check / בדיקת הנגישות", the video limitation, the contact reply time (ar, en, he) | dated 9 Dec 2026; the internal check described; video captions are Arabic only with the full text below; reply within 5 working days |
| site-pages | policy.lastUpdated, policy sections "Service providers" and "Your rights" (ar, en, he) | 9 Dec 2026; some providers process information outside Israel, including in the EU and the US; the right to complain to the Privacy Protection Authority at the Ministry of Justice |
| admin-ops | auditActions.cv.view (ar, en, he) | new audit label: فتح سيرة ذاتية لعضو / A member's CV opened / פתיחת קורות חיים מפרופיל בקהילה |

### D120: news consent optional, retention 12 months (9 Dec 2026)

| File | Key | Change |
|---|---|---|
| public-site | application.channels.consent (ar, en, he) | the join form's second box is optional and only about news: أرغب في تلقي الأخبار والملخصات وتذكيرات الطلبات من مشبك بالبريد الإلكتروني والواتساب (اختياري). الرسائل عن طلبي وعن الطلبات والفعاليات وتذكيراتها تصل في كل الأحوال. / I'd like news, summaries and request reminders from Mashbak by email and WhatsApp (optional). Messages about my application, requests and events, with event reminders, come either way. / אני רוצה לקבל ממשבק חדשות, סיכומים ותזכורות על בקשות במייל ובוואטסאפ (רשות). הודעות על הבקשה שלי, על בקשות ועל אירועים, כולל תזכורות לאירועים, יגיעו בכל מקרה. |
| site-pages | policy sections "Giving information voluntarily", "Service providers" (Meta line), "Keeping information" (ar, en, he) | the consent to messages is no longer essential; the date of birth is used only to check 18+ and never shown; service messages go to every member, news, summaries and reminders only with the optional consent, whose time is kept; rejected applications, the send log (with open and click data) and WhatsApp messages are kept 12 months and then deleted automatically |

### D121: «تحدّثتما؟» on Home (13 Dec 2026, live 14 Dec)

| File | Key | Change |
|---|---|---|
| guidance | hub.talked.title, sub, yes, notYet (ar, en, he) | new light card on Home for the member who sent an accepted تشبيك request, 7 to 21 days after the yes: هل تحدّثت مع {name}؟ / قُبل طلب التشبيك {when}. / نعم / ليس بعد; Did you talk with {name}? / Your chat request was accepted {when}. / Yes / Not yet; דיברת עם {name}? / הבקשה לשיחה התקבלה {when}. / כן / עוד לא |
| guidance | hub.talked.remindTitle, remindSub, talkedNow, profile (ar, en, he) | after «ليس بعد», for a week: رسالة قصيرة إلى {name}؟ / الرسالة الأولى جاهزة، ويمكن تعديلها قبل الإرسال. / تحدّثنا / صفحة {name} (when the member does not share a phone); A short message to {name}? / The first message is ready, and you can change it before you send it. / We talked / {name}'s page; הודעה קצרה אל {name}? / ההודעה הראשונה מוכנה, ואפשר לשנות אותה לפני השליחה. / דיברנו / הדף של {name} |
| guidance | hub.talked.doneYes (ar, en, he) | notice after «نعم»: سجّلنا ذلك، شكرًا. / Noted, thank you. / נרשם, תודה. |

### D122: «قدّم طلبًا وسجّل للمؤتمر» (14 Dec 2026, Mostafa's yes, live 14 Dec)

| File | Key | Change |
|---|---|---|
| public-site | events.coming.apply, applyHint (ar, en, he) | on the public «قريبًا» conference card: تقديم طلب انضمام / لغير الأعضاء: بعد قبول طلب الانضمام يمكن التسجيل للمؤتمر من هنا.; Apply to join / Not a member yet? Once your application is accepted, you can register for the conference here.; הגשת בקשת הצטרפות / עדיין לא חברות או חברים? אחרי שהבקשה מתקבלת אפשר להירשם לכנס מכאן. |
| guidance | hub.conference.title, sub, book, events (ar, en, he) | Home card for a member approved from the conference card: المؤتمر السنوي لمشبك / العضوية فعّالة الآن. التسجيل للمؤتمر من صفحة الفعاليات، وفيها تظهر التفاصيل عند نشرها. / حجز مقعد / صفحة الفعاليات; Mashbak annual conference / Your membership is active. Conference registration is on the events page, where the details appear once published. / Book a seat / Events page; הכנס השנתי של משבק / החברות פעילה. ההרשמה לכנס בעמוד האירועים, ושם יופיעו הפרטים כשיתפרסמו. / שריון מקום / עמוד האירועים |
| app-dictionary | apply.cameFor (ar, en, he) | Admin > Applications, one application: جاء الطلب من بطاقة المؤتمر / Came from the conference card / הבקשה הגיעה מכרטיס הכנס |
| app-dictionary | apply.cameForLabel (ar, en, he) | screen reader label of that row: مصدر الطلب / Where the application came from / מקור הבקשה |

### D123: auto-accept list (14 Dec 2026, Mostafa's yes, live 14 Dec)

| File | Key | Change |
|---|---|---|
| public-site | application.acceptedTitle, acceptedBody, acceptedCta (ar, en, he) | confirmation page when the application was accepted at once: تمّ قبول طلبك / أهلًا وسهلًا في مشبك. الدخول يكون بالبريد الإلكتروني الذي قُدّم به الطلب. / تسجيل الدخول; Your application is accepted / Welcome to Mashbak. Sign in with the email you applied with. / Sign in; הבקשה אושרה / ברוכים הבאים למשבק. הכניסה היא עם המייל שאיתו הוגשה הבקשה. / כניסה (shown only for an email match; it does not claim the welcome was sent, since the daily mail cap may hold it) |
| admin-ops | applications.autoAccept.* (ar, en, he) | admin page and link: قائمة القبول التلقائي / كل من يقدّم طلبًا بهذا البريد أو الهاتف يُقبل فورًا. يبقى كل عنوان في القائمة 30 يومًا من إضافته، ويُستعمل مرة واحدة. / بريد إلكتروني أو رقم هاتف في كل سطر / ملاحظة (اختياري) / مثلًا: مدعوّو المؤتمر / إضافة إلى القائمة / أُضيف إلى القائمة: {n} / أسطر لم تُحفظ لأنها ليست بريدًا ولا هاتفًا: {n} / قُبل الآن من الطلبات المنتظرة: {n} / في القائمة الآن: {n} / القائمة فارغة. / حذف / قُبل الطلب / حتى {when}; English and Hebrew equivalents |
| admin-ops | auditActions preapproved.add, preapproved.remove, application.auto_approve (ar, en, he) | audit log labels: إضافة إلى قائمة القبول التلقائي / حذف من قائمة القبول التلقائي / قبول تلقائي لطلب |

### D124: who's coming on an event (14 Dec 2026, Mostafa approved the mock-up; not live until his yes on the PR)

| File | Key | Change |
|---|---|---|
| guidance | hub.going.count, with, and, field (ar, en, he) | card under the date and place, from the 3rd registration: سجّل حتى الآن {n} من الأعضاء / بينهم {names} / « و» / {n} من مجالك; {n} members registered so far / Including {names} / " and " / {n} from your field; עד עכשיו נרשמו {n} חברים וחברות / ביניהם {names} / « ו» / {n} מהתחום שלך. The count line also shows on the Home event row |
| guidance | hub.going.title, sub (ar, en, he) | full list page: من سيحضر / أعضاء سجّلوا لهذه الفعالية وأظهروا أسماءهم. طلب تشبيك 20 دقيقة يبدأ من ملف العضو.; Who's coming / Members who registered for this event and show their name. A 20-minute chat request starts from the member's profile.; מי מגיע לאירוע / חברים וחברות שנרשמו לאירוע והשם שלהם מוצג. בקשת שיחה של 20 דקות מתחילה בפרופיל. |
| guidance | hub.going.note (ar, en, he) | under every booking button: عند الحجز يظهر اسمك وصورتك للأعضاء ضمن المسجّلين.; When you book, other members see your name and photo among those registered.; בהרשמה, השם והתמונה שלך יוצגו לחברי וחברות הקהילה ברשימת הנרשמים. |
| guidance | hub.going.shown, hide, hidden, show (ar, en, he) | for a member with a seat: يظهر اسمك ضمن المسجّلين. / إخفاء اسمي / اسمك مخفي عن قائمة المسجّلين. / إظهار اسمي; Your name shows among those registered. / Hide my name / Your name is hidden from the list. / Show my name; Hebrew equivalents |

### Hebrew split headings keep the prefix joined (16 Dec 2026, Platform Studio wording fix)

| File | Key | Change |
|---|---|---|
| public-site | he.application.titleA, titleB | the apply page heading read «בקשת הצטרפות ל משבק» (a space after the prefix ל); now «בקשת הצטרפות למשבק» in titleA and titleB empty |
| public-site | he.join.titleA, titleB | «איך מצטרפים ל משבק» becomes «איך מצטרפים למשבק» |
| public-site | he.contact.titleA, titleB | «הישארו ב קשר עם הצוות שלנו» becomes «הישארו בקשר עם הצוות שלנו» (titleC unchanged) |

## D125 (21 Dec 2026): up to three fields of work

### `public-site.json`, `application`

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `application.sector2` | مجال ثانٍ (اختياري) | Second field (optional) | תחום נוסף (לא חובה) | D125: optional second field in the join form, label |
| `application.sector3` | مجال ثالث (اختياري) | Third field (optional) | תחום שלישי (לא חובה) | D125: optional third field, label |
| `application.addSector` | إضافة مجال آخر | Add another field | הוספת תחום | D125: opens the next field |
| `application.sectorsHint` | يمكنك اختيار حتى ثلاثة مجالات. | You can choose up to three fields. | אפשר לבחור עד שלושה תחומים. | D125: hint once a second field is open |

### `profile-edit.json`

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `sector2Hint` (changed) | يمكنك اختيار حتى ثلاثة مجالات، ويظهر ملفك في كل واحد منها. | You can choose up to three fields, and your profile appears in each of them. | אפשר לבחור עד שלושה תחומים, והפרופיל מופיע בכל אחד מהם. | D125: one hint under the three fields (was about two) |
| `sector3` | مجال ثالث (اختياري) | Third field (optional) | תחום שלישי (לא חובה) | D125: third field in the profile, label |

## «كم كبسة لتكتب اسمك؟» at /how-many-clicks (21 Dec 2026, Mustafa's request; not live until his yes on the PR)

The conference campaign's keypad page as a site page. The campaign version was in dialect with commands («اكتب اسمك وشوف كم كبسة بدّه», «امسح حرف»); here it follows the site's Arabic rules (standard Arabic, buttons as nouns, no gendered commands). The headline and the lockup «الشبكة FULL بناسها» stay as images from the campaign.

### `site-pages.json`

| Key | ar | en | he |
|---|---|---|---|
| `seo.clicks.title` | كم كبسة لتكتب اسمك؟ | How many presses to type your name? | כמה לחיצות צריך כדי לכתוב את השם שלך? |
| `seo.clicks.description` | اسمك على هاتف زمان: كم كبسة يحتاج؟ تجربة صغيرة من مؤتمر مشبك السنوي، الجمعة 15.1.27 في فندق جولدن كراون، الناصرة. | Your name on an old phone: how many presses does it take? A small game from the Mashbak annual conference, Friday 15.1.27 at the Golden Crown Hotel, Nazareth. | השם שלך בטלפון של פעם: כמה לחיצות זה דורש? משחק קטן מהכנס השנתי של משבק, יום שישי 15.1.27 במלון גולדן קראון, נצרת. |
| `clicks.title` | كم كبسة لتكتب اسمك؟ (the headline image's alt) | How many presses to type your name? | כמה לחיצות צריך כדי לכתוב את השם שלך? |
| `clicks.wordmark` | مشبكني | Mashbakni | مشبكني (image alt) |
| `clicks.prompt` | اسمك على هاتف زمان: كم كبسة يحتاج؟ | Your name on an old phone: how many presses does it take? | השם שלך בטלפון של פעם: כמה לחיצות זה דורש? |
| `clicks.yourTurn` | والآن دورك. | Now it's your turn. | עכשיו תורך. |
| `clicks.hint` | الأزرار مثل هاتف زمان: على كل رقم بضعة أحرف، وكل كبسة إضافية على الرقم نفسه تنتقل إلى الحرف التالي. الهمزات والألف المقصورة (أ إ آ ى ؤ ئ ء) على الرقم 3، والصفر مسافة. أرقام لوحة المفاتيح تعمل أيضًا. | The keys work like an old phone: ... The keypad writes in Arabic: ... The number keys on a keyboard work too. | המקשים עובדים כמו בטלפון של פעם: ... המקלדת כותבת בערבית: ... |
| `clicks.del`, `clear`, `demo` | حذف حرف / بداية جديدة / عرض «مشبكني» | Delete a letter / Start over / Show «مشبكني» | מחיקת אות / להתחיל מחדש / הדגמה: «مشبكني» |
| `clicks.key`, `keyPlain`, `space` | الرقم {n}: {letters} / الزر {n} / مسافة (screen readers) | Key {n}: {letters} / Key {n} / space | מקש {n}: {letters} / מקש {n} / רווח |
| `clicks.phoneAlt` | هاتف محمول قديم بأزرار عليها أحرف عربية | An old mobile phone with Arabic letters on its keys | טלפון נייד ישן עם אותיות ערביות על המקשים |
| `clicks.confTitle`, `confDate`, `confTime`, `confWhere` | مؤتمر مشبك السنوي / الجمعة {date} / من {from} حتى {to} / فندق جولدن كراون، الناصرة | Mashbak annual conference / Friday {date} / {from} to {to} / Golden Crown Hotel, Nazareth | הכנס השנתי של משבק / יום שישי {date} / {from} עד {to} / מלון גולדן קראון, נצרת |
| `clicks.lockupAlt` | الشبكة FULL بناسها | same, with "(the network is full with its people)" | same, with «(הרשת מלאה באנשים שלה)» |
| `clicks.cta` | حجز مكان في المؤتمر (campaign: «احجز مكانك», a command) | Book a seat at the conference | הזמנת מקום בכנס |

### `counts.json`

| Key | ar | en | he |
|---|---|---|---|
| `press` | كبسة واحدة / كبستان / {n} كبسات / {n} كبسة | 1 press / {n} presses | לחיצה אחת / {n} לחיצות |

### /how-many-clicks for phone, tablet and desktop (21 Dec 2026, Mustafa's request)

| File | Key | Change |
|---|---|---|
| site-pages | clicks.hint (ar, en, he) | the last sentence about the keyboard moves to its own key, shown only where a mouse or trackpad is used |
| site-pages | clicks.keyboard (ar, en, he) | أرقام لوحة المفاتيح تعمل أيضًا، والحذف بزر Backspace.; The number keys on your keyboard work too, and Backspace deletes.; גם מקשי המספרים במקלדת עובדים, ו־Backspace מוחק. |

### /how-many-clicks: share your own name and result (22 Dec 2026, Mustafa's request)

The result line now compares presses on the old phone with touches on today's keyboard (one per character), and a visitor can share the result as a link that opens the page with their name, an image or a video with the key tones.

| File | Key | ar | en | he |
|---|---|---|---|---|
| site-pages | clicks.compare | {then} زمان، {now} اليوم | {then} then, {now} today | {then} פעם, {now} היום |
| site-pages | clicks.then, now | زمان / اليوم | Then / Today | פעם / היום |
| site-pages | clicks.shareTitle (title of a shared link) | {name}: {then} على هاتف زمان، {now} اليوم. وكم كبسة يحتاج اسمك؟ | {name}: {then} on an old phone, {now} today. How many for your name? | {name}: {then} בטלפון של פעם, {now} היום. וכמה לחיצות לשם שלך? |
| site-pages | clicks.shareText (message with the link) | same as shareTitle + « التجربة من هنا:» | + " Try it here:" | + « לנסות כאן:» |
| site-pages | clicks.share, shareImage, shareVideo, shareWhatsapp, shareCopy | مشاركة النتيجة / مشاركة صورة / مشاركة فيديو مع الصوت / إرسال في واتساب / نسخ الرابط | Share my result / Share an image / Share a video with sound / Send on WhatsApp / Copy link | שיתוף התוצאה / שיתוף תמונה / שיתוף סרטון עם קול / שליחה בוואטסאפ / העתקת הקישור |
| site-pages | clicks.copied, making, shareFailed | نُسخ الرابط / جارٍ تجهيز الفيديو… / لم تنجح المشاركة. يمكن نسخ الرابط بدلًا منها. | Link copied / Making the video… / Sharing did not work. You can copy the link instead. | הקישור הועתק / מכינים את הסרטון… / השיתוף לא הצליח. אפשר להעתיק את הקישור במקום. |
| site-pages | clicks.cardAsk, cardTry (on the image and video) | وكم كبسة يحتاج اسمك؟ / التجربة على | How many for your name? / Try it at | וכמה לחיצות לשם שלך? / לנסות ב־ |
| site-pages | clicks.ready (when a phone needs a second tap to open the share sheet) | جاهز للمشاركة: لمسة أخرى على الزر نفسه. | Ready to share: tap the same button again. | מוכן לשיתוף: עוד לחיצה על אותו הכפתור. |
| counts | touch | لمسة واحدة / لمستان / {n} لمسات / {n} لمسة | 1 touch / {n} touches | נגיעה אחת / {n} נגיעות |

### /how-many-clicks: conference button wording (22 Dec 2026, Mustafa)
Mustafa: «حجز مكان» is not correct Arabic; use the campaign's wording. Same words as the reel's end card.

| Key | Arabic | English | Hebrew |
|---|---|---|---|
| site-pages `clicks.cta` (was حجز مكان في المؤتمر) | سجّل للمؤتمر واحجز مقعدك | Register and book your seat | להירשם לכנס ולשריין מקום |


## «لعبة الأفعى» at /snake (21 Dec 2026, Mustafa's idea; not live until his yes on the PR)

Snake on the old phone of the conference campaign, with a members' scoreboard: anyone can play, a member's best run goes on the board, and the top score by 14.1.27 wins a prize at the conference. Standard Arabic, buttons as nouns, no gendered commands; the screen's own words (`lcd*`) are short so they fit the phone's screen. The prize itself is not named yet (Mustafa decides). The board shows the first name and the first letter of the last name.

### `site-pages.json`

| Key | ar | en | he |
|---|---|---|---|
| `seo.snake.title` | لعبة الأفعى على هاتف زمان | Snake on an old phone | הנחש בטלפון של פעם |
| `seo.snake.description` | لعبة الأفعى على شاشة هاتف زمان. أعلى نتيجة بين أعضاء مشبك تفوز بجائزة في المؤتمر السنوي، الجمعة 15.1.27 في الناصرة. | Snake on an old phone's screen. The highest score among Mashbak members wins a prize at the annual conference, Friday 15.1.27 in Nazareth. | משחק הנחש על המסך של טלפון של פעם. התוצאה הגבוהה ביותר בין חברי משבק זוכה בפרס בכנס השנתי, יום שישי 15.1.27 בנצרת. |
| `snake.title` | لعبة الأفعى | Snake | הנחש |
| `snake.lead` | لعبة هاتف زمان، على شاشته. أعلى نتيجة بين أعضاء مشبك تفوز بجائزة في المؤتمر السنوي. | The old phone's game, on its own screen. The highest score among Mashbak members wins a prize at the annual conference. | המשחק של הטלפון של פעם, על המסך שלו. התוצאה הגבוהה ביותר בין חברי משבק זוכה בפרס בכנס השנתי. |
| `snake.how` | الأرقام 2 و4 و6 و8 تحرّك الأفعى، والرقم 5 يبدأ اللعبة ويوقفها. على شاشة اللمس يكفي السحب بإصبع في الاتجاه المطلوب. | 2, 4, 6 and 8 move the snake, and 5 starts and pauses. On a touch screen, swipe in the direction you want. | 2, 4, 6 ו־8 מזיזים את הנחש, ו־5 מתחיל ועוצר. במסך מגע מספיק להחליק עם האצבע לכיוון הרצוי. |
| `snake.keyboard` | على لوحة المفاتيح: الأسهم للحركة، والمسافة للبدء والإيقاف. | On a keyboard: the arrows move, Space starts and pauses. | במקלדת: החיצים להזזה, ורווח להתחלה ולעצירה. |
| `snake.rules` | كل لقمة 10 نقاط، والأفعى تسرع بعد كل لقمة. بعد كل خمس لقمات تظهر علامة الإشارة لوقت قصير، وكلما كان الوصول إليها أسرع زادت نقاطها. | Each bite is 10 points, and the snake speeds up after every bite. After every fifth bite a signal sign appears for a short time: the sooner it is reached, the more it is worth. | כל ביס שווה 10 נקודות, והנחש מאיץ אחרי כל ביס. אחרי כל ביס חמישי מופיע סימן קליטה לזמן קצר: ככל שמגיעים אליו מהר יותר, הוא שווה יותר. |
| `snake.start` | بدء اللعبة | Start | התחלת משחק |
| `snake.again` | لعبة جديدة | New game | משחק חדש |
| `snake.pause` | إيقاف مؤقت | Pause | עצירה |
| `snake.resume` | متابعة | Resume | המשך |
| `snake.lcdStart` | 5 للبدء | 5 to start | 5 להתחלה |
| `snake.lcdPaused` | توقف مؤقت | Paused | עצירה |
| `snake.lcdOver` | انتهت اللعبة | Game over | המשחק נגמר |
| `snake.lcdWait` | لحظة | Wait | רגע |
| `snake.score` | النتيجة: {score} | Score: {score} | תוצאה: {score} |
| `snake.newBest` | أفضل نتيجة لك حتى الآن. | Your best score so far. | התוצאה הטובה ביותר שלך עד עכשיו. |
| `snake.boardTitle` | لوحة النتائج | Scoreboard | לוח התוצאות |
| `snake.boardEmpty` | لا نتائج على اللوحة بعد. | No scores on the board yet. | עדיין אין תוצאות בלוח. |
| `snake.you` | أنت | You | שלך |
| `snake.prize` | أعلى نتيجة حتى {date} تفوز بجائزة تُسلَّم في مؤتمر مشبك السنوي. | The highest score by {date} wins a prize, handed over at the Mashbak annual conference. | התוצאה הגבוהה ביותר עד {date} זוכה בפרס שיוענק בכנס השנתי של משבק. |
| `snake.closed` | المنافسة أُغلقت، والفائز أو الفائزة يُعلَن في المؤتمر. اللعب ما زال مفتوحًا. | The contest has closed; the winner is named at the conference. You can still play. | התחרות נסגרה, ושם הזוכה יוכרז בכנס. עדיין אפשר לשחק. |
| `snake.guest` | اللعب مفتوح للجميع، واللوحة لأعضاء مشبك فقط. | Anyone can play; the board is for Mashbak members only. | כולם יכולים לשחק, והלוח לחברי משבק בלבד. |
| `snake.login` | تسجيل الدخول | Sign in | כניסה |
| `snake.join` | طلب انضمام | Apply to join | בקשת הצטרפות |
| `snake.pending` | طلب الانضمام قيد المراجعة. بعد القبول تدخل النتائج اللوحة. | Your application is being reviewed. Once accepted, your scores go on the board. | בקשת ההצטרפות בבדיקה. אחרי האישור התוצאות ייכנסו ללוח. |
| `snake.member` | نتائج الأعضاء تدخل اللوحة تلقائيًا. | Members' scores go on the board automatically. | התוצאות של החברים נכנסות ללוח אוטומטית. |
| `snake.myBest` | أفضل نتيجة لك: {score}، المكان {place}. | Your best score: {score}, place {place}. | התוצאה הטובה ביותר שלך: {score}, מקום {place}. |
| `snake.notCounted` | هذه الجولة لم تُحتسب: مدتها لا تطابق سرعة اللعبة. | This round was not counted: its length does not match the game's speed. | הסיבוב הזה לא נספר: האורך שלו לא מתאים למהירות המשחק. |
| `snake.notSaved` | تعذّر حفظ هذه النتيجة. | This score could not be saved. | לא ניתן לשמור את התוצאה הזאת. |
| `snake.unranked` | هذه الجولة خارج اللوحة. | This round is not on the board. | הסיבוב הזה מחוץ ללוח. |
| `snake.key` | الرقم {n}: {dir} | Key {n}: {dir} | מקש {n}: {dir} |
| `snake.keyPlain` | الزر {n} | Key {n} | מקש {n} |
| `snake.up` | أعلى | up | למעלה |
| `snake.down` | أسفل | down | למטה |
| `snake.left` | يسار | left | שמאלה |
| `snake.right` | يمين | right | ימינה |
| `snake.startKey` | بدء أو إيقاف | start or pause | התחלה או עצירה |
| `snake.boardPlace` | المكان | Place | מקום |
| `snake.boardName` | الاسم | Name | שם |
| `snake.boardScore` | النتيجة | Score | תוצאה |

### Round 2 (21 Dec 2026, Mustafa: play only after registering for the event, harder to cheat, better game)

The game opens only for members registered for the event that has it (the conference); others see a demo and a way to the event. Ranked runs are limited per day, after that play is practice. Admins can replay any run. Same voice rules as above.

#### `site-pages.json`, `snake`

| Key | ar | en | he | Change |
|---|---|---|---|---|
| `snake.lead` | لعبة هاتف زمان، على شاشته. كل شخص تجمعه الأفعى تشبيك جديد. اللعبة مفتوحة لمن سجّل في مؤتمر مشبك السنوي، وأعلى نتيجة تفوز بجائزة في المؤتمر. | The old phone's game, on its own screen. Every person the snake collects is a new contact. The game is open to those registered for the Mashbak annual conference, and the highest score wins a prize there. | המשחק של הטלפון של פעם, על המסך שלו. כל אדם שהנחש אוסף הוא קשר חדש. המשחק פתוח לרשומים לכנס השנתי של משבק, והתוצאה הגבוהה ביותר זוכה בפרס בכנס. | changed |
| `snake.rules` | كل شخص على الشاشة 10 نقاط، والأفعى تسرع بعد كل واحد. بعد كل خمسة تظهر علامة الإشارة لوقت قصير، وكلما كان الوصول إليها أسرع زادت نقاطها. في المستوى الثالث والرابع تظهر جدران. | Each person on the screen is 10 points, and the snake speeds up after each one. After every fifth a signal sign appears for a short time: the sooner it is reached, the more it is worth. Walls rise at levels 3 and 4. | כל אדם על המסך שווה 10 נקודות, והנחש מאיץ אחרי כל אחד. אחרי כל חמישה מופיע סימן קליטה לזמן קצר: ככל שמגיעים אליו מהר יותר, הוא שווה יותר. ברמות 3 ו־4 מופיעים קירות. | changed |
| `snake.guest` | اللعبة لأعضاء مشبك المسجّلين في المؤتمر. بعد تسجيل الدخول والتسجيل في المؤتمر تُفتح اللعبة. | The game is for Mashbak members registered for the conference. It opens once you sign in and register. | המשחק לחברי משבק שרשומים לכנס. הוא נפתח אחרי כניסה והרשמה לכנס. | changed |
| `snake.pending` | طلب الانضمام قيد المراجعة. بعد القبول والتسجيل في المؤتمر تُفتح اللعبة. | Your application is being reviewed. The game opens once you are accepted and register for the conference. | בקשת ההצטרפות בבדיקה. המשחק נפתח אחרי האישור וההרשמה לכנס. | changed |
| `snake.fair` | اللعبة عادلة للجميع: الموقع يعرف مكان الشخص التالي فقط حين يصل إليه اللاعب، ويتحقق من كل جولة وهي تُلعب. أفضل الجولات يراجعها فريق مشبك قبل إعلان الفائز. | The game is fair for everyone: the site reveals where the next person is only when the player gets there, and checks every round as it is played. The Mashbak team reviews the best rounds before the winner is named. | המשחק הוגן לכולם: האתר חושף איפה האדם הבא רק כשמגיעים אליו, ובודק כל סיבוב בזמן המשחק. צוות משבק בודק את הסיבובים הטובים ביותר לפני הכרזת הזוכה. | new |
| `snake.notRegistered` | اللعبة تُفتح بعد التسجيل في مؤتمر مشبك السنوي. التسجيل من صفحة المؤتمر. | The game opens once you register for the Mashbak annual conference, on the conference page. | המשחק נפתח אחרי ההרשמה לכנס השנתי של משבק, בעמוד הכנס. | new |
| `snake.lockedTitle` | اللعبة للمسجّلين في المؤتمر | For those registered for the conference | לרשומים לכנס | new |
| `snake.toEvent` | صفحة المؤتمر | Conference page | עמוד הכנס | new |
| `snake.lcdLocked` | للمسجّلين | Registered only | לרשומים | new |
| `snake.triesLeft` | المحاولات المتبقية للوحة اليوم: {n} | Scoreboard tries left today: {n} | ניסיונות ללוח שנותרו היום: {n} | new |
| `snake.limit` | انتهت محاولات اللوحة لهذا اليوم. اللعب للتمرين مفتوح، والمحاولات تتجدد غدًا. | No scoreboard tries left today. Practice is open, and the tries come back tomorrow. | לא נותרו היום ניסיונות ללוח. אפשר להתאמן, והניסיונות מתחדשים מחר. | new |
| `snake.practice` | جولة تمرين: لا تدخل اللوحة. | Practice round: not on the board. | סיבוב אימון: לא נכנס ללוח. | new |
| `snake.closedShort` | المنافسة أُغلقت. اللعب للتمرين مفتوح. | The contest has closed. Practice is open. | התחרות נסגרה. אפשר להתאמן. | new |
| `snake.rankedTag` | جولة للوحة | Scoreboard round | סיבוב ללוח | new |
| `snake.practiceTag` | تمرين | Practice | אימון | new |
| `snake.quit` | خروج | Exit | יציאה | new |
| `snake.swipeHint` | السحب على الشاشة يحرّك الأفعى. | Swipe on the screen to steer. | החלקה על המסך מזיזה את הנחש. | new |
| `snake.review` | مراجعة | Review | בדיקה | new |
| `snake.phoneAlt` | هاتف محمول قديم، على شاشته لعبة الأفعى | An old mobile phone with Snake on its screen | טלפון נייד ישן ועליו משחק הנחש | new |
| `snake.cardTitle` | لعبة الأفعى | Snake | הנחש | new |
| `snake.cardOpen` | التسجيل فتح لك لعبة الأفعى على هاتف زمان. أعلى نتيجة حتى {date} تفوز بجائزة في المؤتمر. | Your registration opens Snake on the old phone. The highest score by {date} wins a prize at the conference. | ההרשמה פתחה לך את משחק הנחש בטלפון של פעם. התוצאה הגבוהה ביותר עד {date} זוכה בפרס בכנס. | new |
| `snake.cardLocked` | مع التسجيل في هذه الفعالية تُفتح لعبة الأفعى على هاتف زمان، وأعلى نتيجة تفوز بجائزة في المؤتمر. | Registering for this event opens Snake on the old phone, and the highest score wins a prize at the conference. | ההרשמה לאירוע הזה פותחת את משחק הנחש בטלפון של פעם, והתוצאה הגבוהה ביותר זוכה בפרס בכנס. | new |
| `snake.cardButton` | لعب الأفعى | Play Snake | משחק הנחש | new |
| `snake.reviewTitle` | مراجعة جولة | Run review | בדיקת סיבוב | new |
| `snake.reviewNote` | إعادة الجولة كما لُعبت، خطوة بخطوة. الإيقاع هو الوقت الفعلي مقارنة بأقل وقت تسمح به سرعة اللعبة؛ إيقاع ثابت جدًا أو قريب جدًا من الحد يستحق نظرة ثانية، ونهائي مباشر في المؤتمر يحسم. | The run replayed as it was played, step by step. Pace is the real time against the shortest time the game's speed allows; a very even pace, or one very close to the limit, is worth a second look, and a live final at the conference settles it. | הסיבוב מוצג שוב כפי ששוחק, צעד אחר צעד. הקצב הוא הזמן בפועל מול הזמן הקצר ביותר שמהירות המשחק מאפשרת; קצב אחיד מדי, או קרוב מדי לגבול, שווה מבט נוסף, וגמר חי בכנס יכריע. | new |
| `snake.reviewSteps` | الخطوات | Steps | צעדים | new |
| `snake.reviewTook` | المدة | Time | זמן | new |
| `snake.reviewPace` | الإيقاع | Pace | קצב | new |
| `snake.reviewRuns` | كل جولات العضو | The member's runs in all | כל הסיבובים של אותו חבר במשבק | new |
| `snake.reviewPlay` | تشغيل | Play | הפעלה | new |
| `snake.reviewPause` | إيقاف | Pause | עצירה | new |
| `snake.reviewSpeed` | السرعة | Speed | מהירות | new |
| `snake.reviewBack` | لعبة الأفعى | Snake | הנחש | new |
| `snake.reviewGaps` | الوقت بين كل شخص والذي بعده (ثوانٍ) | Time from each person to the next (seconds) | הזמן מכל אדם לבא אחריו (שניות) | new |
| `snake.member` | | | | removed |
| `snake.unranked` | | | | removed |

#### `admin.json`

| Key | ar | en | he | Change |
|---|---|---|---|---|
| `events.snakeGame` | لعبة الأفعى لمن سجّل | Snake game for those registered | משחק הנחש לרשומים | new: event form checkbox |

#### Round 3 (21 Dec 2026, Mustafa: aligned Arabic, sounds)

| Key | ar | en | he | Change |
|---|---|---|---|---|
| `snake.sound` | الصوت | Sound | צליל | new: label of the sound switch (speaker icon, `aria-pressed`) |

#### Round 4 (22 Dec 2026, Mustafa: the prize is a surprise; anyone can play, only those registered compete)

| Key | ar | en | he | Change |
|---|---|---|---|---|
| `snake.lead` | لعبة هاتف زمان، على شاشته. كل شخص تجمعه الأفعى تشبيك جديد. اللعب مفتوح للجميع، والمنافسة لمن سجّل في مؤتمر مشبك السنوي: أعلى نتيجة تفوز بجائزة مفاجئة تُكشف في المؤتمر. | The old phone's game, on its own screen. Every person the snake collects is a new contact. Anyone can play; the contest is for those registered for the Mashbak annual conference, and the highest score wins a surprise prize revealed there. | המשחק של הטלפון של פעם, על המסך שלו. כל אדם שהנחש אוסף הוא קשר חדש. כולם יכולים לשחק, והתחרות פתוחה לרשומים לכנס השנתי של משבק: התוצאה הגבוהה ביותר זוכה בפרס הפתעה שייחשף בכנס. | changed |
| `snake.prize` | أعلى نتيجة حتى {date} تفوز بجائزة مفاجئة، تُكشف وتُسلَّم في مؤتمر مشبك السنوي. | The highest score by {date} wins a surprise prize, revealed and handed over at the Mashbak annual conference. | התוצאה הגבוהה ביותר עד {date} זוכה בפרס הפתעה, שייחשף ויוענק בכנס השנתי של משבק. | changed |
| `snake.lockedTitle` | للمنافسة على الجائزة المفاجئة | To compete for the surprise prize | כדי להתחרות על פרס ההפתעה | changed |
| `snake.guest` | اللعب مفتوح للجميع، والنتائج تدخل اللوحة فقط لأعضاء مشبك المسجّلين في المؤتمر. بعد تسجيل الدخول والتسجيل في المؤتمر تُحتسب كل جولة. | Anyone can play, but only Mashbak members registered for the conference get on the board. Once you sign in and register, every round counts. | כולם יכולים לשחק, אבל רק חברי משבק שרשומים לכנס נכנסים ללוח. אחרי כניסה והרשמה לכנס, כל סיבוב נספר. | changed |
| `snake.pending` | طلب الانضمام قيد المراجعة. بعد القبول والتسجيل في المؤتمر تدخل نتائجك اللوحة. | Your application is being reviewed. Once you are accepted and register for the conference, your scores go on the board. | בקשת ההצטרפות בבדיקה. אחרי האישור וההרשמה לכנס, התוצאות שלך נכנסות ללוח. | changed |
| `snake.notRegistered` | نتائجك لا تدخل اللوحة بعد. بعد التسجيل في مؤتمر مشبك السنوي تُحتسب كل جولة وتدخل المنافسة على الجائزة. | Your scores do not go on the board yet. Once you register for the Mashbak annual conference, every round counts and competes for the prize. | התוצאות שלך עדיין לא נכנסות ללוח. אחרי ההרשמה לכנס השנתי של משבק, כל סיבוב נספר ומתחרה על הפרס. | changed |
| `snake.tryout` | جولة تجربة: لم تدخل اللوحة. | Tryout round: not on the board. | סיבוב ניסיון: לא נכנס ללוח. | new |
| `snake.cardOpen` | التسجيل أدخلك المنافسة في لعبة الأفعى على هاتف زمان. أعلى نتيجة حتى {date} تفوز بجائزة مفاجئة في المؤتمر. | Your registration puts you in the Snake contest on the old phone. The highest score by {date} wins a surprise prize at the conference. | ההרשמה הכניסה אותך לתחרות הנחש בטלפון של פעם. התוצאה הגבוהה ביותר עד {date} זוכה בפרס הפתעה בכנס. | changed |
| `snake.cardLocked` | مع التسجيل في هذه الفعالية تدخل المنافسة في لعبة الأفعى على هاتف زمان، وأعلى نتيجة تفوز بجائزة مفاجئة في المؤتمر. | Registering for this event puts you in the Snake contest on the old phone, and the highest score wins a surprise prize at the conference. | ההרשמה לאירוע הזה מכניסה אותך לתחרות הנחש בטלפון של פעם, והתוצאה הגבוהה ביותר זוכה בפרס הפתעה בכנס. | changed |
| `seo.snake.description` | لعبة الأفعى على شاشة هاتف زمان، مفتوحة للجميع. أعلى نتيجة بين المسجّلين في مؤتمر مشبك السنوي تفوز بجائزة مفاجئة، الجمعة 15.1.27 في الناصرة. | Snake on an old phone, open to all. The top score among those registered for the Mashbak annual conference wins a surprise prize, Friday 15.1.27 in Nazareth. | משחק הנחש על המסך של טלפון של פעם, פתוח לכולם. התוצאה הגבוהה ביותר בין הרשומים לכנס השנתי של משבק זוכה בפרס הפתעה, יום שישי 15.1.27 בנצרת. | changed |
| `snake.lcdLocked` | | | | removed: the screen no longer locks |

#### Round 5 (22 Dec 2026, Mustafa: keep it simple, «سجّل للمؤتمر الآن», no "surprise prize")

Mustafa asked for this wording, so the call to action is an imperative here, unlike the site's usual noun buttons. Headings are drawn in the old phone's pixel letters (the real words stay in the page for screen readers).

| Key | ar | en | he | Change |
|---|---|---|---|---|
| `snake.lead` | لعبة الأفعى على هاتف زمان. أعلى نتيجة تفوز بجائزة في مؤتمر مشبك السنوي. | Snake on an old phone. The highest score wins a prize at the Mashbak annual conference. | משחק הנחש בטלפון של פעם. התוצאה הגבוהה ביותר זוכה בפרס בכנס השנתי של משבק. | changed |
| `snake.how` | الأرقام 2 و4 و6 و8 للحركة، و5 للبدء. على شاشة اللمس: السحب بالإصبع. | 2, 4, 6 and 8 to move, 5 to start. On a touch screen: swipe. | 2, 4, 6 ו־8 לתנועה, 5 להתחלה. במסך מגע: החלקה. | changed |
| `snake.keyboard` | على لوحة المفاتيح: الأسهم للحركة، والمسافة للبدء. | On a keyboard: arrows to move, Space to start. | במקלדת: חיצים לתנועה, רווח להתחלה. | changed |
| `snake.rules` | كل شخص 10 نقاط. الأفعى تسرع مع كل شخص، ومن المستوى 3 تظهر جدران. | Each person is 10 points. The snake speeds up with each one, and walls appear from level 3. | כל אדם שווה 10 נקודות. הנחש מאיץ עם כל אחד, ומרמה 3 מופיעים קירות. | changed |
| `snake.fair` | كل جولة تُفحص وهي تُلعب، وأفضل الجولات تُراجَع قبل إعلان الفائز. | Every round is checked as it is played, and the best rounds are reviewed before the winner is named. | כל סיבוב נבדק בזמן המשחק, והסיבובים הטובים ביותר נבדקים לפני הכרזת הזוכה. | changed |
| `snake.prize` | أعلى نتيجة حتى {date} تفوز بجائزة في المؤتمر. | The highest score by {date} wins a prize at the conference. | התוצאה הגבוהה ביותר עד {date} זוכה בפרס בכנס. | changed |
| `snake.lockedTitle` | المنافسة للمسجّلين في المؤتمر | The contest is for those registered | התחרות לרשומים לכנס | changed |
| `snake.guest` | اللعب مفتوح للجميع، واللوحة لأعضاء مشبك المسجّلين في المؤتمر. | Anyone can play; the board is for Mashbak members registered for the conference. | כולם יכולים לשחק, והלוח לחברי משבק שרשומים לכנס. | changed |
| `snake.pending` | طلب الانضمام قيد المراجعة. بعد القبول والتسجيل للمؤتمر تدخل نتائجك اللوحة. | Your application is being reviewed. Once accepted and registered for the conference, your scores go on the board. | בקשת ההצטרפות בבדיקה. אחרי האישור וההרשמה לכנס, התוצאות שלך נכנסות ללוח. | changed |
| `snake.notRegistered` | بعد التسجيل للمؤتمر تدخل كل جولة اللوحة. | Once you register for the conference, every round goes on the board. | אחרי ההרשמה לכנס, כל סיבוב נכנס ללוח. | changed |
| `snake.toEvent` | سجّل للمؤتمر الآن | Register for the conference now | להרשמה לכנס עכשיו | changed |
| `snake.tryout` | هذه الجولة لم تدخل اللوحة. | This round is not on the board. | הסיבוב הזה לא נכנס ללוח. | changed |
| `snake.practice` | جولة تمرين، لم تدخل اللوحة. | Practice round, not on the board. | סיבוב אימון, לא נכנס ללוח. | changed |
| `snake.triesLeft` | محاولات اليوم: {n} | Tries today: {n} | ניסיונות היום: {n} | changed |
| `snake.limit` | انتهت محاولات اليوم، وتتجدد غدًا. التمرين مفتوح. | No tries left today; they come back tomorrow. Practice is open. | נגמרו הניסיונות להיום, והם מתחדשים מחר. אפשר להתאמן. | changed |
| `snake.closed` | المنافسة انتهت، والفائز أو الفائزة يُعلَن في المؤتمر. | The contest has ended; the winner is named at the conference. | התחרות נגמרה, ושם הזוכה יוכרז בכנס. | changed |
| `snake.closedShort` | المنافسة انتهت. التمرين مفتوح. | The contest has ended. Practice is open. | התחרות נגמרה. אפשר להתאמן. | changed |
| `snake.notCounted` | هذه الجولة لم تُحتسب. | This round was not counted. | הסיבוב הזה לא נספר. | changed |
| `snake.cardOpen` | تسجيلك يفتح لك منافسة الأفعى. أعلى نتيجة حتى {date} تفوز بجائزة في المؤتمر. | Your registration opens the Snake contest. The highest score by {date} wins a prize at the conference. | ההרשמה פותחת לך את תחרות הנחש. התוצאה הגבוהה ביותר עד {date} זוכה בפרס בכנס. | changed |
| `snake.cardLocked` | مع التسجيل تدخل منافسة الأفعى على هاتف زمان. أعلى نتيجة تفوز بجائزة في المؤتمر. | Registering puts you in the Snake contest on the old phone. The highest score wins a prize at the conference. | ההרשמה מכניסה אותך לתחרות הנחש בטלפון של פעם. התוצאה הגבוהה ביותר זוכה בפרס בכנס. | changed |
| `seo.snake.description` | لعبة الأفعى على هاتف زمان. أعلى نتيجة بين المسجّلين في مؤتمر مشبك السنوي تفوز بجائزة، الجمعة 15.1.27 في الناصرة. | Snake on an old phone. The top score among those registered for the Mashbak annual conference wins a prize, Friday 15.1.27 in Nazareth. | משחק הנחש בטלפון של פעם. התוצאה הגבוהה ביותר בין הרשומים לכנס השנתי של משבק זוכה בפרס, יום שישי 15.1.27 בנצרת. | changed |

### /how-many-clicks: the shared video is the website story (22 Dec 2026, Mustafa: "make the video come out of the website the same as these")
Written on the share video only (canvas), in the campaign story's own wording (social voice, as the posted stories). `{count}` uses counts.json `press`.

| Key | Arabic | English | Hebrew |
|---|---|---|---|
| site-pages `clicks.storyAsk` | كم كبسة لتكتب / «{name}»؟ | How many presses / to type “{name}”? | כמה לחיצות / כדי לכתוב «{name}»? |
| site-pages `clicks.storyResult` | {name} / {count}! | {name} / {count}! | {name} / {count}! |
| site-pages `clicks.storyYou` | وإنتو؟ / كم كبسة لاسمكم؟ | And you? / How many for your name? | ואתם? / כמה לחיצות לשם שלכם? |
| site-pages `clicks.storyTry` | جرّبوا هلّق وشاركوا الفيديو | Try it now and share the video | נסו עכשיו ושתפו את הסרטון |

### Table numbers at an event (23 Dec 2026, D127)
Admin, the event, Tables (`admin`); the ticket, the door page and the scanner (`door`). File `event-tables.json`.

| Key | ar | en | he |
|---|---|---|---|
| `admin.tab` | الطاولات | Tables | שולחנות |
| `admin.setup` | توزيع المسجّلين على الطاولات | Seat registrants at tables | חלוקת הנרשמים לשולחנות |
| `admin.setupSub` | المسجّلون الآن: {n}. التوزيع يمزج المجالات والشركات، ويقرّب عدد النساء والرجال على كل طاولة. يظهر رقم الطاولة لكل شخص عند تسجيل حضوره، لا قبل ذلك. | Registered now: {n}. People are mixed by field and company, with women and men as even as possible at every table. Each person's table number appears when they are checked in, not before. | נרשמו עד עכשיו: {n}. החלוקה מערבבת תחומים וחברות, עם מספר נשים וגברים קרוב ככל האפשר בכל שולחן. מספר השולחן מופיע לכל אחד ואחת בסימון ההגעה, ולא לפני כן. |
| `admin.seats` | مقاعد كل طاولة | Seats per table | מקומות בכל שולחן |
| `admin.count` | عدد الطاولات (اختياري) | Number of tables (optional) | מספר שולחנות (לא חובה) |
| `admin.preview` | عرض النتيجة | Show the result | הצגת התוצאה |
| `admin.plan` | عدد الطاولات: {n} | Tables: {n} | שולחנות: {n} |
| `admin.planLine` | طاولات من {people}: {tables} | Tables of {people}: {tables} | שולחנות של {people}: {tables} |
| `admin.noGender` | بدون جنس محدّد في الملف: {n}. يدخلون التوزيع، ولا يُحتسبون في توازن النساء والرجال. | No gender in the profile: {n}. They are seated, and not counted in the balance of women and men. | ללא מגדר בפרופיל: {n}. הם נכללים בחלוקה, ולא נספרים באיזון בין נשים לגברים. |
| `admin.assign` | توزيع على الطاولات | Assign tables | חלוקה לשולחנות |
| `admin.tooMany` | هذا يحتاج أكثر من {n} طاولة. يمكن رفع عدد المقاعد. | This needs more than {n} tables. Try more seats per table. | זה דורש יותר מ־{n} שולחנות. אפשר להגדיל את מספר המקומות. |
| `admin.empty` | لا مسجّلين لتوزيعهم بعد. | Nobody has registered yet. | עדיין אין נרשמים לחלוקה. |
| `admin.again` | إعادة التوزيع | Assign again | חלוקה מחדש |
| `admin.againBody` | تتغيّر الطاولات للجميع، ما عدا المثبّتين ومن سُجّل حضورهم. | Everyone may change tables, except people who are locked or already checked in. | השולחן יכול להשתנות לכולם, חוץ ממי שננעלו במקומם או שהגעתם כבר סומנה. |
| `admin.layout` | تغيير حجم الطاولات | Change table sizes | שינוי גודל השולחנות |
| `admin.layoutHint` | يعيد ترتيب الطاولات كلها ويوزّع من جديد. المثبّتون ومن سُجّل حضورهم يبقون في طاولاتهم. | Lays out all the tables again and assigns everyone afresh. People who are locked or already checked in stay at their tables. | מסדר מחדש את כל השולחנות ומחלק שוב. מי שננעלו במקומם או שהגעתם סומנה נשארים בשולחן שלהם. |
| `admin.csv` | تنزيل القائمة حسب الطاولة | Download the list by table | הורדת הרשימה לפי שולחן |
| `admin.none` | بدون طاولة | No table yet | עדיין בלי שולחן |
| `admin.noneSub` | من سجّل بعد التوزيع أو أُزيل من طاولته. | People who registered after tables were assigned, or were taken off their table. | מי שנרשמו אחרי החלוקה או הוסרו מהשולחן. |
| `admin.rest` | توزيعهم على المقاعد الفارغة | Seat them in the free places | חלוקה למקומות הפנויים |
| `admin.table` | طاولة {n} | Table {n} | שולחן {n} |
| `admin.women` | نساء: {n} | Women: {n} | נשים: {n} |
| `admin.men` | رجال: {n} | Men: {n} | גברים: {n} |
| `admin.unknown` | غير محدّد: {n} | Not known: {n} | לא ידוע: {n} |
| `admin.add` | إضافة طاولة | Add a table | הוספת שולחן |
| `admin.remove` | حذف الطاولة | Remove the table | מחיקת השולחן |
| `admin.resize` | مقاعد الطاولة | Seats at this table | מקומות בשולחן |
| `admin.move` | نقل | Move | העברה |
| `admin.moveTo` | الطاولة | Table | שולחן |
| `admin.free` | مقاعد فارغة: {n} | free places: {n} | מקומות פנויים: {n} |
| `admin.full` | مكتملة | full | מלא |
| `admin.off` | إزالة من الطاولة | Take off the table | הסרה מהשולחן |
| `admin.lock` | تثبيت في هذه الطاولة | Lock at this table | נעילה בשולחן הזה |
| `admin.unlock` | إلغاء التثبيت | Unlock | ביטול הנעילה |
| `admin.locked` | مثبّت | Locked | נעול |
| `admin.checkedIn` | حضر | Checked in | הגעה סומנה |
| `admin.lockHint` | النقل يدويًا يثبّت المكان، فلا تغيّره إعادة التوزيع. | Moving someone by hand locks the place, so assigning again does not change it. | העברה ידנית נועלת את המקום, וחלוקה מחדש לא משנה אותו. |
| `admin.done` | عدد من حصلوا على طاولة: {n} | People given a table: {n} | קיבלו שולחן: {n} |
| `admin.left` | بقي بدون طاولة: {n}. لا مقاعد فارغة كافية، ويمكن إضافة طاولة أو رفع عدد المقاعد. | Still without a table: {n}. There are not enough free places; add a table or more seats. | נשארו בלי שולחן: {n}. אין מספיק מקומות פנויים; אפשר להוסיף שולחן או מקומות. |
| `admin.errFull` | الطاولة مكتملة. | That table is full. | השולחן מלא. |
| `admin.errTaken` | على الطاولة أشخاص أكثر من هذا العدد. | More people than that already sit at this table. | כבר יושבים בשולחן יותר אנשים מזה. |
| `admin.err` | لم يُحفظ التغيير. يمكن المحاولة مرة أخرى. | The change was not saved. Please try again. | השינוי לא נשמר. אפשר לנסות שוב. |
| `admin.state` | رقم الطاولة يظهر لكل شخص عند تسجيل حضوره. من يصل بدون طاولة يحصل على مقعد فارغ. | Each person's table number appears when they are checked in. Someone who arrives without a table gets a free place. | מספר השולחן מופיע לכל אחד ואחת בסימון ההגעה. מי שמגיעים בלי שולחן מקבלים מקום פנוי. |
| `door.label` | رقم الطاولة | Table number | מספר שולחן |
| `door.table` | طاولة {n} | Table {n} | שולחן {n} |
| `door.none` | بدون طاولة بعد | No table yet | עדיין בלי שולחן |
| `door.give` | إعطاء طاولة | Give a table | שיבוץ לשולחן |
| `door.full` | لا مقاعد فارغة على الطاولات | No free places at the tables | אין מקומות פנויים בשולחנות |
| `door.later` | يظهر هنا عند تسجيل الحضور في الفعالية | Appears here once you are checked in at the event | יופיע כאן אחרי סימון ההגעה באירוע |
| admin-ops `auditActions.event.tables` | تعديل طاولات فعالية | Event tables changed | עדכון שולחנות של אירוע |

## The "I'll be there" card (`/attending`, 29 Dec 2026)

Written by Claude for the conference campaign, for Mustafa's review. The words on the card itself («رح أكون هناك», «أول تلفون إلي كان») are the campaign's dialect and are the same in every language. The conference block reuses the `clicks` strings.

| Key | ar | en | he |
|---|---|---|---|
| site-pages `attending.title` | بطاقة «رح أكون هناك» | The “I’ll be there” card | הכרטיס «אני אהיה שם» |
| site-pages `attending.lead` | صورتك على شاشة أول هاتف كان معك، في بطاقة جاهزة للستوري. | Your photo on the screen of the first phone you had, on a card ready for your story. | התמונה שלך על המסך של הטלפון הראשון שהיה לך, בכרטיס מוכן לסטורי. |
| site-pages `attending.cardAlt` | بطاقة «رح أكون هناك» لمؤتمر مشبك السنوي | The “I’ll be there” card for the Mashbak annual conference, in Arabic | הכרטיס «אני אהיה שם» לכנס השנתי של משבק, בערבית |
| site-pages `attending.cardButton` (1 Jan 2027: the card on the conference event page, for registered members) | تجهيز البطاقة | Make the card | הכנת הכרטיס |
| site-pages `attending.photoTitle` | الصورة | Photo | תמונה |
| site-pages `attending.addPhoto` | إضافة صورة | Add a photo | הוספת תמונה |
| site-pages `attending.changePhoto` | تغيير الصورة | Change the photo | החלפת התמונה |
| site-pages `attending.movePhoto` | تحريك الصورة داخل الشاشة | Move the photo inside the screen | הזזת התמונה בתוך המסך |
| site-pages `attending.zoom` | تكبير الصورة | Zoom | הגדלת התמונה |
| site-pages `attending.privacy` | الصورة تبقى على جهازك ولا تُرفع إلى أي مكان. يمكن سحبها داخل شاشة الهاتف لتغيير موضعها. | The photo stays on your device and is not uploaded anywhere. Drag it inside the phone screen to move it. | התמונה נשארת במכשיר שלך ולא מועלית לשום מקום. אפשר לגרור אותה בתוך מסך הטלפון כדי להזיז אותה. |
| site-pages `attending.phoneTitle` | أول هاتف كان معك | The first phone you had | הטלפון הראשון שהיה לך |
| site-pages `attending.save` | حفظ البطاقة | Save the card | שמירת הכרטיס |
| site-pages `attending.share` | مشاركة | Share | שיתוף |
| site-pages `attending.needPhoto` | البطاقة تحتاج إلى صورة أولًا. | The card needs a photo first. | קודם צריך להוסיף תמונה לכרטיס. |
| site-pages `attending.done` | البطاقة جاهزة. نلتقي في المؤتمر. | The card is ready. See you at the conference. | הכרטיס מוכן. ניפגש בכנס. |
| site-pages `attending.saved` | البطاقة جاهزة. إذا لم تُحفظ على جهازك، يمكن حفظها بضغطة مطوّلة على صورتها هنا في الصفحة. | The card is ready. If it was not saved on your device, press and hold its picture on this page to save it. | הכרטיס מוכן. אם הוא לא נשמר במכשיר, אפשר לשמור אותו בלחיצה ארוכה על התמונה שלו כאן בעמוד. |
| site-pages `attending.shareSaved` | المشاركة المباشرة غير متاحة هنا. البطاقة جاهزة، ويمكن حفظها بضغطة مطوّلة على صورتها في الصفحة، ثم مشاركتها. | Direct sharing is not available here. The card is ready: press and hold its picture on this page to save it, then share it. | אי אפשר לשתף ישירות מכאן. הכרטיס מוכן: אפשר לשמור אותו בלחיצה ארוכה על התמונה שלו בעמוד, ואז לשתף. |
| site-pages `attending.shareAgain` | البطاقة جاهزة للمشاركة: لمسة أخرى على زر المشاركة. | The card is ready to share: tap the share button again. | הכרטיס מוכן לשיתוף: נגיעה נוספת בכפתור השיתוף. |
| site-pages `attending.photoFailed` | تعذّر فتح الصورة. يمكن تجربة صورة أخرى. | The photo could not be opened. You can try another one. | לא הצלחנו לפתוח את התמונה. אפשר לנסות תמונה אחרת. |
| site-pages `attending.phoneFailed` | تعذّر تحميل صورة الهاتف. يمكن المحاولة مرة أخرى. | The phone picture could not be loaded. You can try again. | לא הצלחנו לטעון את תמונת הטלפון. אפשר לנסות שוב. |
| site-pages `attending.cardFailed` | تعذّر تجهيز البطاقة. يمكن المحاولة مرة أخرى. | The card could not be made. You can try again. | לא הצלחנו להכין את הכרטיס. אפשר לנסות שוב. |
| site-pages `attending.loadFailed` | تعذّر تحميل البطاقة. يمكن تحديث الصفحة. | The card could not be loaded. You can refresh the page. | לא הצלחנו לטעון את הכרטיס. אפשר לרענן את הדף. |
| site-pages `seo.attending.title` | بطاقة «رح أكون هناك» | The “I’ll be there” card | הכרטיס «אני אהיה שם» |
| site-pages `seo.attending.description` | صورتك على أول هاتف كان معك، في بطاقة للستوري قبل مؤتمر مشبك السنوي، الجمعة 15.1.27 في فندق جولدن كراون، الناصرة. | Your photo on the first phone you had, on a story card for the Mashbak annual conference, Friday 15.1.27 at the Golden Crown Hotel, Nazareth. | התמונה שלך על הטלפון הראשון שהיה לך, בכרטיס לסטורי לקראת הכנס השנתי של משבק, יום שישי 15.1.27 במלון גולדן קראון, נצרת. |

## Home titles and FAQ reply time (D128, 23 Dec 2026)

| Key | ar | en | he |
|---|---|---|---|
| site-pages `seo.home.title` | مشبك \| مجتمع كو-إمباكت للمهنيين والمهنيات العرب | Mashbak \| Co-Impact's community of Arab professionals | משבק \| קהילת אנשי ונשות מקצוע ערבים מבית קו-אימפקט |
| FAQ "Is joining automatic", reply time (database, migration 0059) | يصل الرد خلال 5 إلى 7 أيام عمل. | You will hear back within 5 to 7 working days. | תשובה תתקבל בתוך 5 עד 7 ימי עבודה. |
| FAQ "How will I know the result", reply time (database, migration 0059) | خلال 5 إلى 7 أيام عمل | within 5 to 7 working days | בתוך 5 עד 7 ימי עבודה |

### `site-pages.json`, `snake`: the card on member Home (29 Dec 2026)
Mustafa asked for the Snake game as its own card on member Home, with a better button than «لعب الأفعى», which is not correct Arabic. A member registered for the conference gets the button to the game. Any other member gets `snake.toEvent` («سجّل للمؤتمر الآن», his own wording from 22.12), which leads to the conference page. The card text reuses `snake.cardOpen` and `snake.cardLocked`.

| Key | ar | en | he | Reason |
|---|---|---|---|---|
| `snake.cardButton` | دخول المنافسة | Enter the contest | כניסה לתחרות | Changed from «لعب الأفعى» / "Play Snake" / «משחק הנחש». A noun phrase in standard Arabic that fits everyone, and it says what the button does. Shown on member Home and on the event page |

## One account per phone number (D129, 29 Dec 2026)

| Key | ar | en | he |
|---|---|---|---|
| public-site `application.errors.phone` | رقم الهاتف هذا مسجّل لدينا مع بريد إلكتروني آخر. يمكنك تسجيل الدخول بذلك البريد، أو التواصل معنا إذا لم يكن لديك حساب. | This phone number is already registered with a different email. You can sign in with that email, or contact us if you don't have an account. | מספר הטלפון הזה כבר רשום אצלנו עם כתובת מייל אחרת. אפשר להיכנס עם אותה כתובת, או לפנות אלינו אם אין לך חשבון. |
| admin-ops `members.page.phoneTaken` | رقم الهاتف هذا مستخدم لحساب آخر | This phone number belongs to another account | מספר הטלפון הזה שייך לחשבון אחר |
| channels `status.taken` | رقم الهاتف هذا موثّق في حساب آخر. إذا كان الرقم لك، يمكنك التواصل معنا. | This phone number is already confirmed on another account. If it is yours, please contact us. | מספר הטלפון הזה כבר מאומת בחשבון אחר. אם המספר שלך, אפשר לפנות אלינו. |

## Photos and videos at events (D130, 1 Jan 2027)
Mustafa asked that registering for an event lets Mashbak use photos and videos from it in marketing. Nothing on the site said so.

| Key | ar | en | he |
|---|---|---|---|
| site-pages `policy.sections` new section 6, heading | الصور والفيديو في الفعاليات | Photos and videos at events | צילום ווידאו באירועים |
| same section, line 1 | نصوّر فعاليات مشبك ولقاءاته وبرامجه، صورًا وفيديو، وقد يظهر فيها من يشارك. | We take photos and videos at Mashbak events, meetups and programs, and people who take part may appear in them. | אנחנו מצלמים תמונות וסרטונים באירועים, במפגשים ובתוכניות של משבק, ומי שמשתתפים בהם עשויים להופיע בצילומים. |
| same section, line 2 | التسجيل لفعالية أو المشاركة فيها يعني الموافقة على التصوير، وعلى أن يستعمل مشبك وكو-إمباكت الصور والفيديو في صفحات التواصل الاجتماعي والموقع والرسائل والإعلانات وسائر المواد التسويقية، دون مقابل مادي. | Registering for an event or taking part in it means you agree to be photographed and filmed, and that Mashbak and Co-Impact may use the photos and videos on social media, on the website, in messages, in advertising and in other marketing material, without payment. | הרשמה לאירוע או השתתפות בו הן הסכמה להצטלם, ולכך שמשבק וקו-אימפקט ישתמשו בתמונות ובסרטונים ברשתות החברתיות, באתר, בהודעות, בפרסום ובחומרי שיווק אחרים, ללא תשלום. |
| same section, line 3 | من يفضّل عدم الظهور يمكنه إبلاغ فريق مشبك في الفعالية، أو مراسلتنا على info@mashbak.org قبلها أو بعدها. عند طلب إزالة صورة أو فيديو بعد النشر، نزيله من صفحاتنا ولا نستعمله في مواد جديدة. ما طُبع أو شاركه آخرون قد لا يمكن استرجاعه. | If you prefer not to appear, tell the Mashbak team at the event, or write to info@mashbak.org before or after it. If you ask us to remove a photo or video after it was published, we take it off our pages and do not use it in new material. What was already printed, or shared by others, may not be possible to take back. | מי שמעדיפים לא להופיע יכולים לומר זאת לצוות משבק באירוע, או לכתוב לנו אל info@mashbak.org לפניו או אחריו. אם תבקשו להסיר תמונה או סרטון אחרי הפרסום, נסיר אותם מהעמודים שלנו ולא נשתמש בהם בחומרים חדשים. ייתכן שלא יהיה אפשר להשיב מה שכבר הודפס או שותף על ידי אחרים. |
| same section, line 4 | يسري هذا البند على التصوير في الفعاليات فقط، ولا يشمل صورة ملفك الشخصي. | This section covers photos and videos from events only, not your profile photo. | הסעיף הזה חל על צילום באירועים בלבד, ולא על תמונת הפרופיל שלכם. |
| site-pages `policy.sections` Information we collect, new line | صور وفيديو من الفعاليات التي تشارك فيها | Photos and videos from events you take part in | תמונות וסרטונים מאירועים שאתם משתתפים בהם |
| site-pages `policy.sections` Sharing, the marketing sentence | لا نبيع بياناتك ولا نشاركها لأغراض تسويقية؛ أما الصور والفيديو من الفعاليات فيوضّحها البند التالي. | We never sell your data or share it for marketing; photos and videos from events are covered in the next section. | איננו מוכרים מידע ואיננו משתפים אותו לשיווק; צילומים וסרטונים מאירועים מפורטים בסעיף הבא. |
| site-pages `policy.version` | الإصدار 2.2 · محدّثة وفق التعديل 13 لقانون حماية الخصوصية | Version 2.2 · updated for Amendment 13 to the Protection of Privacy Law | גרסה 2.2 · מעודכנת לתיקון 13 לחוק הגנת הפרטיות |
| site-pages `terms.sections` new section 5 | التصوير في الفعاليات: نصوّر فعالياتنا، والتسجيل لفعالية أو المشاركة فيها يعني الموافقة على استعمال الصور والفيديو في منشورات مشبك وكو-إمباكت وموادهما التسويقية. التفاصيل، ومنها كيفية طلب عدم الظهور أو إزالة صورة، في سياسة الخصوصية. | Photos and videos at events: We photograph and film our events. Registering for an event or taking part in it means you agree that the photos and videos may be used in Mashbak's and Co-Impact's posts and marketing material. The details, including how to ask not to appear or to have a photo removed, are in the privacy policy. | צילום באירועים: אנחנו מצלמים את האירועים שלנו. הרשמה לאירוע או השתתפות בו הן הסכמה לשימוש בתמונות ובסרטונים בפרסומים ובחומרי השיווק של משבק ושל קו-אימפקט. הפרטים, כולל איך לבקש לא להופיע או להסיר תמונה, נמצאים במדיניות הפרטיות. |
| guidance `hub.photos.consent` | التسجيل يعني الموافقة على التصوير في الفعالية واستعمال الصور والفيديو في منشورات مشبك ومواده التسويقية. | By registering you agree to photos and videos at the event being used in Mashbak's posts and marketing. | ההרשמה היא הסכמה לצילום באירוע ולשימוש בתמונות ובסרטונים בפרסומים ובחומרי השיווק של משבק. |
| guidance `hub.photos.note` | نصوّر الفعالية، وقد نستعمل الصور والفيديو في منشورات مشبك ومواده التسويقية. | We photograph and film this event, and may use the photos and videos in Mashbak's posts and marketing. | אנחנו מצלמים את האירוע, וייתכן שנשתמש בתמונות ובסרטונים בפרסומים ובחומרי השיווק של משבק. |
| guidance `hub.photos.more` | التفاصيل وكيفية طلب عدم الظهور | Details, and how to ask not to appear | פרטים, ואיך לבקש לא להופיע |
