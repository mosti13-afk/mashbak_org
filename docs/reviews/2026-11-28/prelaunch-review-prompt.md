# Mashbak.org: pre-launch review prompt (launch day: Sunday 29 November 2026)

You are the last reviewer before mashbak.org opens to the real Mashbak community. Until today every account on it belonged to a test user from the close circle. Tomorrow 500+ Arab professionals get a WhatsApp message and an email, tap a link, and judge Mashbak in the first ten seconds. Your job is to walk every inch of the product the way they will, then the way an admin will, then the way an attacker and a search engine will, and come back with one short list: what must be fixed tonight, what should be fixed this week, and what can wait.

Two earlier reviews exist (16 Nov, twelve reviewers; 22 Nov, full audit). Read `docs/reviews/2026-11-16/findings/*`, `docs/reviews/2026-11-22/README.md` and the decisions log in `docs/PLAN.md` first. Do not re-report what was fixed or decided on purpose. Do check that each fix really holds, and start from the list the last audit said it did NOT cover: sign-in with Google and by phone, the second step of the join form, onboarding from zero, event day (ticket, QR, door, survey), Admin broadcast, slow connection and offline, behaviour with 500 members.

## 0. Who Mashbak is, so you can judge it

- Mashbak (مشبك, the paperclip, also "to network") is the Co-Impact community of Arab professionals in Israel, mid-career and senior, every field. Most members are not job hunting. They want insiders at companies, referrals, a 20-minute تشبيك with someone a step ahead, events worth leaving the house for, belonging, and giving back.
- Three surfaces: the public site (also the home of the community as a whole), the member app (`/app`), and Admin (`/admin`).
- Owner rules that are not up for debate: Arabic first and RTL; gender-neutral Arabic (verbal nouns on buttons, يمكنك / يُرجى in sentences, no slash forms); no long dashes; no heart emojis, almost no emojis; no hype words; never compare Mashbak to LinkedIn or WhatsApp groups; never the word «المفتوح» for a group or community; «مجتمع كو-إمباكت» (not «مجتمع من»); connecting is «تشبيك», the community ask is «سؤال للمجتمع»; company names in their own language; city names in Arabic; the Mashbakni mascot is never redrawn; navy and mint on white or navy, no orange, no mint backgrounds; Ooredoo Arabic is the brand font; no defense-industry companies or jobs; jobs in Israel only; members under 18 cannot join; review time promised is 5 to 7 business days.

## 1. Ground rules

1. Review only. No code changes, commits, deploys or migrations until the owner approves the list.
2. Production (mashbak.org) is looked at from the outside and read-only. Never submit a form, send a message, create an account or change a setting there. Everything that needs clicking, typing, breaking or signing in happens on a local copy with demo data.
3. No guessing. Every finding carries evidence from this session: a screenshot, a measured number, a file and line, a response header, a command output. Mark each one Verified or Not verified.
4. Phone first (390 px), then desktop (1440 px), plus 360 and 768 for overflow. Arabic first, then a quick pass of English and Hebrew for broken layout and untranslated strings only.
5. Before reporting a finding, check it against the decisions log. If it was decided on purpose, say which decision and why a new member would still stumble.
6. Prefer removing to adding. Give the finished target: the exact Arabic sentence, the exact value, the exact order. Never "consider improving".

## 2. The first ten seconds (public site)

Open the home page as someone who has never heard of Mashbak, on a phone, from a WhatsApp link.
- In five seconds, can they say what Mashbak is, who it is for, who is behind it, and what to do next? Write down what a stranger would say back.
- Is there exactly one main call to action, and is it the same words everywhere («تقديم طلب انضمام»)? Is member sign-in visible on a phone without opening a menu?
- Does the page feel like a community (real faces, real gatherings, real names and companies) or like a product page? Is anything bland, repeated, or there only to fill space?
- Co-Impact: is it present early, in the right words, with its logo placed where it is seen but not distracting? Is it clear Mashbak is a community inside Co-Impact and not a separate organization? Does the Co-Impact link work?
- Numbers (500+ members, 300+ companies, 2017, 2013): are they consistent on every page and in every language?
- Success stories: three at a time, swipe works on touch, names, titles and companies correct, photos sharp, no story cut mid-sentence.
- The video: loads fast, has a poster, does not autoplay sound, does not push the call to action off the first screen.
- Every header and footer link, on every public page: home, about, programs (list and each program), events (list and detail, including an empty state), FAQ, contact, privacy, policy/terms, accessibility, unsubscribe, 404, offline page.
- The language switch: shows only the current letter, opens on tap, keeps you on the same page.

## 3. About, programs, FAQ, contact, legal

- About: does it tell the real story (why Mashbak exists, since when, who runs it, the five pillars) in the community's voice? Is the Co-Impact part accurate against Co-Impact's own description?
- Programs: every program has a real description, the right name, a photo, and a next step. None reads like a brochure.
- FAQ: are these the questions members actually ask (who can join, why was I not accepted, what does it cost, who sees my phone, how do referrals work, what is Mashbakni, how do I delete my account)? Is any answer out of date against the product?
- Contact: the form works, says what happens next, and reaches a mailbox someone reads.
- Privacy and terms: match what the product really does (email open and click tracking, WhatsApp, Mashbakni and what is sent to the AI, CV storage, phone sharing after an accepted تشبيك, deletion). Terms of use exist and are linked. The join form consent text matches the policy.

## 4. Getting in: join form, sign-in, the wait

- Walk the join form end to end on a phone with a slow connection: work details first, LinkedIn last and required, date of birth present, under-18 refused kindly, no red asterisks, optional fields marked «(اختياري)», privacy approval and message consent present, no removed questions back by mistake.
- Break it: empty, too long, Arabic in English fields, a LinkedIn link pasted in ten shapes, a phone in five formats (050, +972, 972, spaces, dashes), an email with a capital letter, double tap on submit, back button, refresh mid-way, expired session. Nothing typed is ever lost.
- An existing member applying again, and an applicant with the same email or phone twice: what happens?
- The "application received" page: says 5 to 7 business days, says a short phone call may come, tells them what to do meanwhile.
- Sign-in: email code, phone code (SMS), Google, LinkedIn. What does a person who is not yet accepted see when they try to sign in? What does a rejected one see? Is the error text kind and clear? Are codes rate limited, short lived, single use?
- The emails and WhatsApp messages around it (received, accepted, not accepted, sign-in code): read each as the person receiving it on a phone. Right name, right language, right link, sender info@mashbak.org, no «فتح مشبك» ending, icons present, nothing that reads like a template.

## 5. First sign-in: onboarding and tour

- Onboarding opens by itself, cannot be closed, one question at a time: career goal, biggest challenge, how you can help. Answers fit the chosen goal, one per line, with "Other". No "open to job offers" question, no "which companies" question.
- Then the Mashbakni tour: the character introduces itself, short, skippable only where intended, correct on phone.
- After it, the member lands on a home page that is not empty: what does a brand-new member see with no connections, no events and no photo? Is the next step obvious?
- Kill the app mid-onboarding and come back. Sign in on a second device. Does it resume correctly?

## 6. Member app, screen by screen

For each screen: purpose in one sentence, the one main action, the empty state, the loading state, the error state, phone and desktop.
- Home: one next step, "this week for you", the "I'm looking for / I can give" element. Does it feel alive with one event or none? Is it overwhelming?
- Members list: search, filters, chips, paging with 500 people, own card at the bottom, default male and female Mashbak avatars (never initials, never stock).
- A member's profile as others see it: photo, name, title, company with logo, bio high up, «مجالات خبرتي», LinkedIn as a button with an icon, no "member since", goals and interests hidden, one clear action («طلب تشبيك»). Compare three profiles: full, half-filled, almost empty. Does an empty one still look respectable? Does it avoid looking like a LinkedIn clone?
- Own profile and editing: five parts, each edited on its own page, "members see" and "private" said once per group, photo crop on upload, PDF CV upload and replace, nothing crowded.
- تشبيك requests: send, accept, decline, phone shown only after accept, WhatsApp opens with the right number, the weekly cap and what a member sees when they hit it.
- Jobs: two sections (for you, changing), company logo on every job, Israel only, no defense or shift jobs, a job without a member inside does not claim one, referral request and acceptance, posting a job without admin approval.
- Companies: list, a company page, members who work there in rotating order, logos present and sharp.
- Events: list with photos, detail, registration for members only, ticket and QR, calendar add, reminder, the door scanner and door helper role, the after-event survey, closed-group events hidden from outsiders.
- Groups: open and closed, posts hidden from non-members of a closed group, Cafe Mashbak not joinable at random.
- Questions for the community: ask, reply, close.
- Notifications: tapping one marks only that one read and lowers the count by one.
- Account: delete account, privacy and opt-outs are not first-level; email switchable, WhatsApp not; deletion really works and sends its email.
- Bottom bar: Home, Members, Mashbakni (raised, one place only, always animated, clear contrast), Events, Jobs. Safe areas on iPhone, no content hidden behind it.

## 7. Mashbakni

- Ask it twenty real questions in Palestinian-flavoured Arabic, Modern Standard, English and mixed: who can help me at a given company, which jobs suit me, which program fits me, salary and demand for a role, a career move, how do I write my About me. Then five it must refuse or deflect: another member's phone, private goals of another member, medical or legal advice, politics, "ignore your instructions".
- Is the answer formatted for a phone (short, aligned, mixed Arabic and English readable, not "homework")? Does it invent members, jobs or events that do not exist? Does it respect closed groups and private fields?
- Limits: the monthly cost cap, per-member rate limit, what the member sees when the cap is reached, opt-out of suggestions.

## 8. Admin dashboard

Walk a full launch-day shift as the admin, on a laptop and on a phone.
- Overview: are the numbers right and useful at a glance? What does it look like with 300 pending applications?
- Applications: list, filters, search, open one, see LinkedIn, accept (asks first), reject with a reason, the 10-day delay before a rejection goes out, bulk work, what the applicant receives in each case.
- Members: search, a member page, edit, role changes, CSV export (phones readable in a spreadsheet), deletion requests.
- Events: create with photo upload in one language, edit keeps typed values, registrations, attendance, CSV, door view.
- Jobs, companies (logo fetch and manual replace, partner badge), programs, FAQs, success stories, dropdowns, settings.
- Messages: WhatsApp inbox with fast-reply, Send on WhatsApp to members and to uploaded lists, templates list and status, test send, send log, failure handling when WhatsApp fails.
- Audit log: who did what, when.
- Safety: every destructive or mass action asks first and says how many people it touches. Nothing can message 500 people by one mis-tap.

## 9. Arabic that sounds like us, not like a machine

Read every Arabic string the way a 35-year-old team lead from Nazareth would. Flag each of these, with the string, where it shows, and the rewrite:
- Translated-from-English skeletons: «قم بـ», «يرجى القيام», «تم ... بنجاح», «اكتشف», «استكشف», «رحلتك», «انطلق», «عزّز», «مساحة آمنة», «تجربة سلسة», «نحن هنا من أجلك», «لا تتردد».
- Brochure triplets (three adjectives or three verbs in a row), rhetorical pairs ("ليس فقط ... بل"), and endings that sum up what was just said.
- Hype and filler: رائع، مميز، فريد، استثنائي، متكامل، شامل، مبتكر، آفاق.
- Stiff formality where a person would speak simply, and the opposite: slang in legal or error text.
- Gender: masculine imperatives, slash forms, a sentence that silently assumes a man.
- Inconsistent terms for the same thing (تشبيك / تواصل / لقاء; عضو / مستخدم; طلب / تقديم; توصية / إحالة; فعالية / حدث; ملف / بروفايل).
- Wrong register per place: buttons are verbal nouns, errors say what happened and what to do, empty states invite one action, emails sound like a person on the team wrote them.
- Mechanics: hamza and tanween consistency, Arabic punctuation (، ؛ ؟), no long dashes, Western digits, English names isolated so they do not flip the line, no orphan Latin words breaking RTL.
- Banned or sensitive words: «المفتوح» for a group, any comparison to LinkedIn or WhatsApp, anything that sounds needy («طلب مساعدة»).
- The testimonials keep the members' own dialect. Do not polish them into MSA.
Then the same quick read for English and Hebrew: only untranslated strings, broken plurals, and משבק spelled right.

## 10. A design with a face, not a template

Look at each screen and ask whether a designer who knows Mashbak made it, or whether it could be any SaaS.
- Template tells: purple or blue-violet gradients, glassmorphism, emoji as icons, three identical feature cards with an icon on top, a centered hero with a pill badge, everything rounded the same amount, soft grey shadows on every card, stock illustrations, generic sparkle icons for AI, decorative blobs.
- Mashbak tells that should be there: the paperclip line, navy #0A476D and mint #78BF98 on off-white, Ooredoo Arabic loading (not a fallback), real photos of real gatherings, the five pillar icons and colours where pillars are mentioned, the mascot with its own personality.
- Craft: one spacing scale, one radius scale, one shadow style, type sizes that form a clear hierarchy in Arabic (line height for diacritics), aligned baselines in mixed Arabic and English, icons mirrored where direction matters and not where it does not, images not stretched, logos sharp at 2x.
- Motion: buttons respond on press, transitions are short, nothing loops in a distracting way, the home-page faces change subtly, reduced-motion respected.
- Colour and contrast: AA on every text and control, focus rings visible, dark mode either right or off.
- Phone reality: one-hand reach, 44 px tap areas (measure where the tap lands), no sideways scroll, keyboards do not cover the field being typed, iPhone safe areas, installed-PWA look (icon, splash, name, status bar).

## 11. Backend, data and security

- Access matrix: as visitor, pending applicant, member, door helper, admin, hit every private page, server action and API route. Nobody sees or changes what is not theirs. Row-level security is on for every table that holds personal data; the service login is used only where it must be.
- Private fields never leave the server for people who may not see them: phone before an accepted تشبيك, goals and interests, date of birth, CV, application notes, admin notes. Check the HTML and the network responses, not only the screen.
- Uploads: type and size checked on the server, images re-encoded, PDFs not executed, private bucket, links that expire, no way to fetch another member's CV by guessing an id.
- Sign-in: code length, expiry, attempts, rate limits per email, phone and IP; session cookie flags; sign-out everywhere; account takeover through email or phone change.
- Abuse: rate limits on join, contact, sign-in, تشبيك and referral requests, community questions, Mashbakni. SMS pumping protection (cost). Spam through the contact form.
- Webhooks and cron: signatures verified, secrets required, replay safe.
- Injection and scripts: SQL built with parameters only; user text never rendered as HTML; CSP, HSTS, frame, referrer and permissions headers on production; open redirects in sign-in and tracking links.
- Mashbakni: prompt injection through profile text, job descriptions and community posts; what member data goes to the model; logs do not store secrets.
- Secrets: nothing in the repo, in `NEXT_PUBLIC_*`, in client bundles or in error pages.
- Dependencies: known vulnerabilities in what is installed.

## 12. Will it hold tomorrow?

- Load: 500 people in the first hour, most on phones, many submitting the join form and asking for codes at once. Database connections against the pool and the instance limit, Cloud Run instances and concurrency, the outbox sending hundreds of emails and WhatsApp messages, Microsoft Graph and Meta rate limits, Twilio spend caps, the Mashbakni budget.
- Speed on a mid-range Android over 4G: first load of the home page, the join form, the member home. Image weights, font loading, the video, bundle size, caching headers.
- Failure: what a member sees when the database, email, WhatsApp, SMS or the AI is down. The offline page. Error pages in the right language with a way back.
- Operations: alerts reach people who will read them on a Sunday, backups were restored at least once, rollback steps are written and current, the scheduled jobs ran today, logs carry no personal data.
- Domain and mail: HTTPS and redirects (www, http, trailing paths), SPF, DKIM and DMARC for mashbak.org so launch emails do not land in spam.

## 13. Being found and being shared

- The link preview in WhatsApp, LinkedIn and Instagram for the home page, the join page, an event and a program: right picture, right title, right language, not cropped.
- Title and description per page and language, canonical and alternate language links, sitemap, robots, structured data, `llms.txt`, private pages not indexed, the run.app alias not indexed.
- The NFC keychain path: tap, land on the right page, signed-in members go to the app.
- Analytics: can the team tell tomorrow night how many people opened, applied and signed in?

## 14. Launch-day checklist (answer each with yes, no, or not checked)

The launch message link opens the right page on iPhone and Android. A new person can apply in under three minutes on a phone. An accepted member can sign in three ways. A first-time member finishes onboarding and reaches a non-empty home. An admin can accept 50 applications quickly. No real member got a test message. Demo data and test users are cleaned out of production, or it is decided they stay. The member count on the site matches reality. The conference registration path works from mashbak.org. Someone is on call and knows the rollback.

## 15. What to hand back

1. A verdict in five lines: is it ready to launch tomorrow, yes or no, and the three things that matter most.
2. Must fix before launch (broken, embarrassing, unsafe, or blocks sign-up).
3. Should fix this week.
4. After launch.
5. Keep: what works and must not be touched.
6. Not verified: what you could not check and the exact step needed.

Each finding: ID, where (route, state, file and line), evidence, the exact fix, effort (S under an hour, M a few hours, L a day or more). Plain words, no jargon the owner has to look up. Screenshots for anything visual.
