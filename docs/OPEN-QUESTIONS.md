# Mashbak V2: open questions for Mostafa

Nov 8, 2026 · @mohammad · answered by Mustafa Bakri (items marked [Mustafa to fill] still need a name or number)

> **Status (2026-11-08):** answers received from Mustafa; this file is his answered copy. Technical decisions belong to Mohammad and override technical answers here (see `docs/PLAN.md` section 6):
> - Q7: production and staging run in the matchbak GCP project `project-d78ee403-2765-46a1-96a` (europe-west1) for now; a dedicated Co-Impact project is deferred (D6).
> - Q9: lowest cost kept, but Mashbak gets its own small Cloud SQL instance `mashbak-pg` (D11).
> - Q21: Mashbakni runs on Claude through Vertex AI in the GCP project, billed on the GCP bill, instead of a separate Anthropic account; Sonnet 5.5; monthly cap enforced in the app (D12).
> - Q32: cookieless analytics stored in our own database (D13).
> - Q16: email is sent directly from the Microsoft 365 mailbox info@mashbak.org through Microsoft Graph instead of Resend (D17). Needs a Microsoft 365 admin to approve one app registration; no DNS records.
>
> **Follow-up from Mustafa (WhatsApp, 8 Nov, 18:53 to 19:09):**
> - All his accounts are on mosti13@gmail.com, so he owns the GoDaddy account (Q15). **Q15 done (checked 8 Nov, read-only):** Mohammad's delegate access to that GoDaddy account covers mashbak.org with DNS edit rights.
> - Notifications come from info@mashbak.org, as planned (Q16, Q17). No mailbox password is needed: the app registration (D17) sends on behalf of info@mashbak.org.
> - **Mohammad's decision (8 Nov, PLAN D16): nothing migrates from the current platform.** Members come only from the spreadsheet and the Monday.com export; applications, events, avatars and media are not moved (content and media come from the handoff). Q10 is dropped; Q13 narrows to members from the list.
> - He offered the Twilio account and the WhatsApp API. Twilio is not needed before launch (Q19 A, simulated until then). WhatsApp details are still owed (Q18), including a payment method on the WhatsApp Business account: template messages fail without one.
>
> **Answers from Mustafa, 8 Nov evening (relayed by the requirements session; the two conflicts were decided by Mohammad the same evening, D18 and D19):**
> - Launch, decided by Mohammad 8 Nov (PLAN D19): launch as soon as V2 is fully ready, Tue 1 Dec at the latest (Mostafa had written "launch today, Sun 8 Nov").
> - Q18, decided by Mohammad 8 Nov (PLAN D18): automated WhatsApp sends from the number Mostafa shared, +972 50 441 1004 (production); staging uses Meta's test number. Still to confirm with Mostafa: does the team keep using that number in the WhatsApp Business app (coexistence)? If not, member replies reach no one, because we build no inbox.
> - Q18 account (checked 8 Nov, read only): direct Meta Cloud API. Business portfolio "Mashbak" (business_id 901819998950856, verified as The Collective Impact Initiative since 26 Apr 2026, 2FA required, 2 admins). WABA "Mashbak" 2115618739265289, number +972 50-441-1004, phone number ID 1176186188912998, Connected, display name "Mashbak" live, category Non-profit, no profile picture, quality not rated, limit 2,000 business-initiated conversations per 24 h. Payment method attached later on 8 Nov (alert gone). **Still blocked: Mohammad has no role on the Mashbak Meta app and the Business settings SMS code does not arrive, so no system-user token or test recipients yet (fix: app Administrator role from Mostafa, or an authenticator app).** Templates present: only `connect` and `hello_world`; none of the 12 `mashbak_*` exist yet (submit early). Test WABA 1673702466982218 (test number +1 555 171 0010, phone number ID 1052308371306414, unverified), test recipients not added yet. Ignore the other WABAs, including the Twilio one (+1 555 956 8020). Mohammad accepted the portfolio invite; the system-user token is not created yet and goes to Secret Manager only. Suggested: staging sends from the test number, production from 1176186188912998 (Mohammad's call).
> - Q11: a 20-member sample arrived (columns: status, names ar/en/he, email, phone in +972 format, company, job title, LinkedIn, LinkedIn match note, city in Hebrew, sector as "Hebrew / English", years, manager; preferred language and WhatsApp consent empty). The full merged list (about 750 people) is due by Tue 24 Nov per the sample's notes. Open: whether all 750 may sign in (hero says 500+), WhatsApp consent, job titles.
> - Q5: Mostafa reviews copy in all three languages for now. Launch admins: Mustafa Bakri (m.bakri@co-impact.org.il) and info@mashbak.org.
> - Q20: Mostafa is the LinkedIn page admin and creates the developer app; redirect URLs sent (https://mashbak.org/auth/callback?provider=linkedin and the staging URL with the same path).
> - Q21: $50 monthly cap, 30 Mashbakni messages per member per day. Q23: 300+ companies, 500+ members.
> - Q30: Mostafa approves the privacy policy and accessibility statement; accessibility contact Mustafa Bakri, m.bakri@co-impact.org.il.
> - Q19 unchanged: Twilio and SMS simulated after launch until Mostafa decides.
>
> **Still needed from Mustafa (deadlines in `docs/PLAN.md` section 3):** Q5 copy reviewers and admin names; Q11 member spreadsheet and Monday.com sample with the requested columns (PLAN section 3); Q18 Meta Business admin access, direct or through a provider, the connected number, verification and display name status, a payment card, 2 or 3 team numbers for the staging allow-list; Q20 LinkedIn page admin; Q21 monthly cap; Q23 companies count; Q30 legal approver and accessibility contact.

We need your answers to 33 questions before and during the Mashbak V2 build; each one has a default that we use if its milestone arrives without an answer. They come from a review of the V2 handoff package, the current site (mashbak.org) and the reference build. Answer in the Answer column of the summary, or under each question, with the option letter (for example "A") or your own words. Questions marked Now block the start or take long to arrange.

## Summary

Milestones: M1 foundation; M2 public site, application form, sign-in, admin; M3 member area (profiles, companies, jobs, referrals, chats, events); M4 asks and offers, careers import, weekly digest; M5 WhatsApp and SMS, Mashbakni, app install; M6 full testing, data migration, launch.

| # | Topic | Needed by | Default | Answer |
| --- | --- | --- | --- | --- |
| Q1 | Scope of the rebuild | Now | Everything in the V2 spec, production-ready, no extras | A |
| Q2 | Launch approach | Now | One launch after staging review | A |
| Q3 | Target date | Now | Schedule after the Now answers | As soon as fully ready, 1 December 2026 at the latest (D19) |
| Q4 | Move mashbak.org to the reference build meanwhile | Now | No | A |
| Q5 | Approvers, copy reviewers, admins | M2 | Mostafa approves; names needed | Mustafa approves; names **[Mustafa to fill]** |
| Q6 | Ownership of accounts and code | Now | Co-Impact owns everything | A |
| Q7 | Google Cloud project and region | Now | New Co-Impact project, europe-west1 | A |
| Q8 | Supabase | Now | Not needed after launch; test data only | As suggested: test data only, shut down after launch |
| Q9 | Running budget | Now | Small setup; estimate follows | B, lowest cost |
| Q10 | Export from the current platform | Now | Full export plus media bucket access | Dropped 8 Nov: nothing migrates (PLAN D16) |
| Q11 | Where the real member list is | Now | Platform plus your spreadsheet | A: spreadsheet and Monday.com |
| Q12 | Sign-in for existing members | M3 | Email required; phone code later | A |
| Q13 | Which data moves | M6 | Members, applications, upcoming events, media | Narrowed 8 Nov: members from the list only (PLAN D16) |
| Q14 | Current platform after launch | M6 | Read-only 30 days, then off | A |
| Q15 | DNS access (GoDaddy) | Now | Delegate access for Mohammad | A; done 8 Nov: delegate access covers mashbak.org (owner mosti13@gmail.com) |
| Q16 | How the platform sends email | Now | Resend, signed for mashbak.org | A |
| Q17 | Contact email and alert recipients | M2 | info@mashbak.org | A |
| Q18 | WhatsApp setup | Now (long lead) | Meta Cloud API, new dedicated number | Changed 8 Nov: Meta Cloud API from +972 50 441 1004 (D18); WABA set up by Mustafa |
| Q19 | SMS and phone verification | M5 | After launch | A |
| Q20 | Google and LinkedIn sign-in | M2 | Google at launch, LinkedIn when approved | Default; LinkedIn admin **[Mustafa to fill]** |
| Q21 | Mashbakni account and budget | M5 | Co-Impact account, monthly cap, 30 messages a day | A with a cap **[Mustafa to fill]** |
| Q22 | Mashbakni privacy | M5 | Allowed, disclosed, conversations not stored | B |
| Q23 | Landing page facts and photos | M2 | Numbers edited in admin; testimonial photos | A; 500+ members; companies **[Mustafa to fill]** |
| Q24 | Events for non-members | M3 | Members only | A, members only |
| Q25 | Profile photo and CV | M3 | Photo upload, CV link | B |
| Q26 | Phone sharing default | M3 | On | A, on for all |
| Q27 | Moderation and busy insiders | M3 | Publish immediately; no hard limit | Default |
| Q28 | Programs content | M2 | As provided | A, as provided |
| Q29 | Small copy and format fixes | M2 | Apply all three fixes | Agree to all three |
| Q30 | Privacy policy and accessibility statement | M2 | We draft, Co-Impact approves | Default; approver **[Mustafa to fill]** |
| Q31 | Data retention and account deletion | M6 | 12 months; deletion on request | A |
| Q32 | Website analytics | M2 | Cookieless analytics | A |
| Q33 | Weekly digest and reminder timing | M4 | Sunday 09:00; 24 h and 2 h before events | A |

## A. Scope, launch and people

### Q1. What should the rebuild deliver? (Now)

The handoff describes V2 completely, and the reference build already implements most of it.

- **A (default):** everything in the V2 specification (user stories, features, acceptance checklist), built production-ready (automated tests, security review, monitoring, backups), no new features before launch.
- **B:** the V2 specification plus extra features (please list them).
- **C:** a smaller first release (see Q2, option C).

**Answer:** A. Everything in the V2 specification, production-ready, no new features before launch.

### Q2. How do we launch? (Now)

- **A (default):** we build on a private staging site that you review milestone by milestone, then launch once on mashbak.org when everything passes. The current site stays live until then.
- **B:** early launch after the member area (M3). Mashbakni, WhatsApp and SMS, careers import, and asks and offers follow shortly after; the landing page hides what is not live yet.
- **C:** launch the public site and application form first, the member area later.

**Answer:** A. Private staging reviewed milestone by milestone, then one launch on mashbak.org. The current site stays live until then.

### Q3. Target date and fixed deadlines? (Now)

Is there a date we must hit (an event, the annual conference, funder reporting)? Default: no fixed date; we send a schedule once the Now questions are answered.

**Answer:** Target date: 1 December 2026 (01/12/2026). Please plan the schedule backwards from this date and tell us early if anything puts it at risk.

### Q4. Should mashbak.org move to the reference build in the meantime? (Now)

The spec's open items mention moving the domain to the reference build when approved.

- **A (default):** no. Keep the current site until our launch, so members move only once.
- **B:** yes, move now as an interim, and move again at our launch.

**Answer:** A. No. Keep the current site until your launch so members move only once.

### Q5. Who approves, who reviews copy, who are the admins? (M2)

Default: Mostafa approves each milestone and the launch; Mostafa's team reviews the Arabic, Hebrew and English copy on staging; the admins at launch are Mostafa and whoever manages info@mashbak.org; one admin role as in V2 (no separate editor role). Please list the approvers, a copy reviewer per language, and the admins (name and email).

**Answer:** Mustafa Bakri approves every milestone and the launch. One admin role as in V2. **[Mustafa to fill]** Arabic copy reviewer: ______; Hebrew copy reviewer: ______; English copy reviewer: ______; admins at launch (name, email): Mustafa Bakri (m.bakri@co-impact.org.il), ______ (info@mashbak.org).

### Q6. Who owns the accounts and the code? (Now)

- **A (default):** Co-Impact owns every production account (Google Cloud billing, domain and DNS, Microsoft 365 mailbox, Meta Business, Twilio, Anthropic, Google and LinkedIn developer apps) and the code repository; Mohammad gets developer access.
- **B:** Mohammad sets the accounts up during the build and transfers them to Co-Impact at launch.

**Answer:** A. Co-Impact owns every production account and the code repository; Mohammad gets developer access.

## B. Hosting

### Q7. Google Cloud project, billing and region (Now)

- **A (default):** a new project for Mashbak (production and staging) under Co-Impact's billing account, in europe-west1 (Belgium), the same region as the reference build.
- **B:** reuse the project that runs the reference build (project number 171643716876).
- **C:** region me-west1 (Tel Aviv): faster for members in Israel, with a little more setup for the domain.

**Answer:** A. A new Co-Impact project (production and staging) under Co-Impact billing, in europe-west1. The reference-build project is only for the prototype.

### Q8. Supabase (Now)

The reference build uses Supabase. We will run on Google Cloud SQL (PostgreSQL) with sign-in built into the app, which the spec allows (section 10). Two things to confirm: is anything else tied to that Supabase project (a paid plan, other apps, someone maintaining it)? Does its database hold real members or applications that we must carry over? Default: nothing else depends on it, it holds test data only, and it can be shut down after our launch.

**Answer:** The Supabase project mashbak_org (organisation "Matchbak", free plan) holds test and demo content only: no real members. The only real-looking row is one approved test application for mosti13@gmail.com, which does not need to move. Nothing else depends on this project and it can be shut down after launch. Other projects in the same organisation are unrelated; please don't touch them.

### Q9. Monthly running budget (Now)

- **A (default):** a small production setup: the smallest production database with daily backups, one always-warm server for fast pages, staging on the same database server, Mashbakni under a monthly cap, WhatsApp and SMS paid per message. We send a cost estimate once Q7 and Q18 to Q21 are answered.
- **B:** lowest cost: the server sleeps when idle, so the first page after a quiet period loads more slowly.
- **C:** higher availability: a replicated database.

**Answer:** B. Lowest cost: the server may sleep when idle; we accept a slower first page after quiet periods. Keep every running cost as low as possible.

## C. Current platform and member data

### Q10. Who runs the current platform, and can we get a full export? (Now)

www.mashbak.org and dashboard.mashbak.org run on their own server (not the reference build). Photos and program icons sit in a Google Cloud Storage bucket named mashbak-public.

- **A (default):** the current developer sends a full database export (SQL dump, or CSV of every table) and gives read access to the mashbak-public bucket now, then a final export on launch day.
- **B:** we export what we can from the dashboard.
- **C:** no migration: members are invited to the new platform and fill in their profiles again.

Please also share the contact of whoever manages that server.

**Answer:** A. Full database export plus read access to the mashbak-public bucket now, and a final export on launch day. **[Mustafa to fill]** Current platform developer / server contact: ______ (name, email, phone).

### Q11. Where is the real member list? (Now)

The current site's counter shows 9 active members, while the community has 450+.

- **A (default):** we import everyone on the current platform plus a spreadsheet you send (at least name, email, phone and company) as approved members, so they can sign in on launch day.
- **B:** only members on the current platform; others apply through the form.
- **C:** others get an email invitation to apply.

**Answer:** A. Import everyone on the current platform plus our member list, which we keep in a spreadsheet and on Monday.com. We will export it for you (name, email, phone, company, and LinkedIn where we have it).

### Q12. Sign-in for existing members (M3)

The current site signs members in with their phone number. V2 signs in with a code sent by email, with Google, or with LinkedIn.

- **A (default):** email is required for every member. Members without an email on file get a message asking them to add one. Signing in with a phone code comes later, when SMS is set up.
- **B:** phone-code sign-in at launch too (needs Twilio ready before launch, see Q19).
- **C:** email only, no phone sign-in.

**Answer:** A. Email required for every member; phone-code sign-in later, once SMS is set up.

### Q13. Which data moves? (M6)

- **A (default):** members and their profile answers, pending and decided applications, upcoming events with their registrations, contact messages from the last 12 months, photos and media. Programs, FAQs and testimonials come from the handoff files. Old connection history and old notifications are not moved.
- **B:** everything.
- **C:** members only.

**Answer:** A. Members and profile answers, applications, upcoming events with registrations, contact messages from the last 12 months, photos and media. Programs, FAQs and testimonials from the handoff files.

### Q14. The current platform after launch (M6)

- **A (default):** read-only for 30 days, then switched off; an encrypted copy of its database kept for 12 months; dashboard.mashbak.org redirects to the new admin.
- **B:** switched off on launch day.
- **C:** kept longer (please give a date).

**Answer:** A. Read-only for 30 days, then off; encrypted copy kept 12 months; dashboard.mashbak.org redirects to the new admin.

## D. Domain, email, messaging and sign-in

### Q15. DNS access for mashbak.org (Now)

The domain and its DNS are at GoDaddy. We need records for staging.mashbak.org, for sending email (Q16) and for the launch switch. The Microsoft 365 email records stay untouched.

- **A (default):** GoDaddy delegate access for Mohammad.
- **B:** a named person who adds the records we send within one working day.

**Answer:** A. GoDaddy delegate access for Mohammad. **[Mustafa to fill]** GoDaddy account owner who will send the invite: ______.

### Q16. How the platform sends email (Now)

mashbak.org email runs on Microsoft 365 through GoDaddy, and its anti-spoofing settings (SPF, and DMARC set to quarantine) only trust GoDaddy and Microsoft servers. The reference build sends through Gmail, so its emails would be quarantined.

- **A (default):** send through Resend (an email delivery service), signed for mashbak.org, from "Mashbak | مشبك" at info@mashbak.org, with replies going to info@mashbak.org. Needs three DNS records (Q15).
- **B:** send through the Microsoft 365 mailbox. Your Microsoft admin must allow app sending (Microsoft is phasing out password-based sending).
- **C:** another provider you already use (please name it).

**Answer:** A. Resend, signed for mashbak.org, from "Mashbak | مشبك" at info@mashbak.org, replies to info@mashbak.org. Do not change the Microsoft 365 records.

### Q17. Public contact email and alert recipients (M2)

The spec uses info@mashbak.org; the current site shows mashbak@co-impact.org.il.

- **A (default):** info@mashbak.org on the site and as the reply address; new application and new message alerts go to info@mashbak.org.
- **B:** mashbak@co-impact.org.il on the site.
- **C:** alerts to a list of people (please list them).

**Answer:** A. info@mashbak.org on the site and as the reply address; alerts to info@mashbak.org. Please also replace mashbak@co-impact.org.il wherever it appears.

### Q18. WhatsApp messages (Now, long lead time)

Sending WhatsApp messages needs a verified Meta Business account for Co-Impact, a phone number connected to the WhatsApp Cloud API, and Meta's approval of 12 message templates in Arabic, English and Hebrew. Approval can take days to weeks.

- **A (default):** Meta Cloud API with a new number used only for automated messages; +972 50 441 1004 stays with the team. We prepare and submit the templates. Until they are approved, WhatsApp runs in simulated mode (messages are written to the log, not sent).
- **B:** use +972 50 441 1004 for automated messages too (it may have to leave the regular WhatsApp app).
- **C:** WhatsApp through Twilio instead of Meta directly.
- **D:** no WhatsApp at launch; email only.

Also: does Co-Impact already have a verified Meta Business account, and who is its admin?

**Answer:** A. Meta Cloud API with a new dedicated number for automated messages; +972 50 441 1004 stays with the team. Please prepare and submit the templates; simulated mode until approved. **[Mustafa to fill]** Does Co-Impact have a verified Meta Business account, and who is its admin: ______.

**Update 8 Nov (Mohammad, PLAN D18):** automated messages send from +972 50 441 1004, the number Mostafa set up on the WABA; staging sends from Meta's test number.

### Q19. SMS and phone verification (M5)

Both go through Twilio.

- **A (default):** after launch; until then SMS and phone verification run in simulated mode.
- **B:** at launch (required if Q12 is B). Needs a Twilio account owned by Co-Impact and a sender name ("Mashbak") or number.

**Answer:** A. After launch; simulated mode until then.

### Q20. Google and LinkedIn sign-in (M2)

Google sign-in needs an OAuth client in Co-Impact's Google Cloud project (we create it). LinkedIn sign-in needs a LinkedIn developer app connected to the Mashbak LinkedIn page, created by a page admin. Default: Google at launch; LinkedIn as soon as its app is approved. Who is an admin of the Mashbak LinkedIn page?

**Answer:** Google at launch; LinkedIn as soon as the app is approved. **[Mustafa to fill]** Admin of the Mashbak LinkedIn page: ______.

## E. Mashbakni, the AI assistant

### Q21. Account, budget and rollout (M5)

- **A (default):** Co-Impact's own Anthropic account (we can help create it) with a monthly spending cap; Mashbakni open to all active members with a limit of 30 messages per member per day.
- **B:** admins and a pilot group first, everyone later.
- **C:** no Mashbakni at launch.

What monthly cap are you comfortable with?

**Answer:** A. Co-Impact's own Anthropic account (please help create it), open to all active members, 30 messages per member per day. **[Mustafa to fill]** Monthly cap: start at $___ (suggestion: $50, reviewed after the first month).

### Q22. Privacy for Mashbakni (M5)

To answer a question, Mashbakni sends community data to Anthropic's API: member names, titles, companies, sectors and cities (never phone numbers or emails), plus jobs, events and programs.

- **A (default):** allowed, disclosed in the privacy policy, and conversations are not stored by us.
- **B:** as A, plus a profile setting "Don't suggest me in Mashbakni".
- **C:** store conversations for 30 days for quality review (disclosed).

**Answer:** B. Allowed and disclosed in the privacy policy, conversations not stored, plus a profile setting "Don't suggest me in Mashbakni".

## F. Product rules and content

### Q23. Landing page facts and photos (M2)

The hero shows facts (450+ members, companies where members work, founded 2017) and member photos. The current site shows a live counter that says 9.

- **A (default):** the facts are numbers you edit in the admin site settings; the photos are the six testimonial members (already public on the current site).
- **B:** live counts from the database.

Please confirm the numbers: members (450+ or 500+?) and the companies count.

**Answer:** A. Facts are numbers we edit in the admin settings; photos are the six testimonial members. Members: 500+. **[Mustafa to fill]** companies count: ______.

### Q24. Events for non-members (M3)

In V2 only signed-in members can register for any event, but the Workshop program is described as being for members and the wider public.

- **A (default):** members only; visitors see "Sign in to register" and an invitation to apply.
- **B:** guest registration (name, email, phone) for events not marked members only.

**Answer:** A. Members only; visitors see "Sign in to register" and an invitation to apply.

### Q25. Profile photo and CV (M3)

In V2 the profile photo is a web address that members type in, and the CV is a link.

- **A (default):** members upload a photo (cropped and resized automatically); the CV stays a link (for example Google Drive).
- **B:** photo upload plus PDF CV upload (visible only to the insiders a member asks for a referral, and to admins).
- **C:** keep V2 as it is (links only).

**Answer:** B. Photo upload (auto crop and resize) plus PDF CV upload, visible only to the insiders a member asks for a referral, and to admins. Keep the CV link as an alternative.

### Q26. Phone sharing default (M3)

After a chat request is accepted, the other member gets a WhatsApp button with your phone number, but only if "Show my phone to connections" is on. V2 turns it on by default, also for imported members.

- **A (default):** on by default; members can turn it off; the launch message tells them.
- **B:** off until each member turns it on.

**Answer:** A. On by default for all members, including imported members; members can turn it off, and the launch message tells them.

### Q27. Moderation and busy insiders (M3)

First, jobs shared by members: published immediately with admins moderating afterwards (as in V2), or approved by an admin before they appear? Second, the fair rotation pushes insiders with many pending requests down the list but never hides them: should an insider with N or more pending requests be hidden until they answer some? Default: published immediately, and no hard limit.

**Answer:** Jobs shared by members are published immediately with admin moderation afterwards. No hard limit for busy insiders; keep the fair rotation. We will revisit after launch with real data.

### Q28. Programs content (M2)

Only Career Boost has a number of sessions, and most programs have no duration.

- **A (default):** show sessions and duration only where provided; all 10 programs active.
- **B:** you send the missing details (sessions, duration, audience) per program.

**Answer:** A. As provided: show sessions and duration only where provided, all 10 programs active.

### Q29. Small copy and format fixes (M2)

- **(a)** The FAQ says the application is a "short two-step form", but it has three steps. Default: change the FAQ to three short steps in all three languages.
- **(b)** Admins see "how they heard about us" on each application, but the form never asks it. Default: add an optional "How did you hear about Mashbak?" list in step 3 (a member, social media, an event, Co-Impact, other).
- **(c)** The screenshots mix 12 and ١٢ for numbers in Arabic. Default: use 0 to 9 everywhere.

Answer per item: agree or change.

**Answer:** (a) Agree: three short steps in all three languages. (b) Agree: add the optional "How did you hear about Mashbak?" list in step 3. (c) Agree: Western digits 0 to 9 everywhere.

### Q30. Privacy policy and accessibility statement (M2)

The privacy policy needs updating for V2 (the AI assistant, the WhatsApp, SMS and email providers, data retention, account deletion). Israeli accessibility regulations generally require service websites to publish an accessibility statement with a contact person. Default: we draft both, based on the current policy, and Co-Impact's legal or privacy contact approves them; the accessibility contact is info@mashbak.org. Who approves, and who is the accessibility contact person?

**Answer:** Please draft both from the current policy. **[Mustafa to fill]** Approver at Co-Impact (legal/privacy): ______. Accessibility contact person: ______ (contact email info@mashbak.org).

### Q31. Data retention and account deletion (M6)

- **A (default):** rejected applications deleted after 12 months; members request account deletion from the Account page and an admin completes it within 30 days (their posts are anonymised); delivery logs kept for 12 months.
- **B:** other periods (please specify).

**Answer:** A. Rejected applications deleted after 12 months; deletion requests from the Account page completed within 30 days with posts anonymised; delivery logs kept 12 months.

### Q32. Website analytics (M2)

- **A (default):** privacy-friendly analytics without cookies (no consent banner needed): page views and the application funnel.
- **B:** Google Analytics 4 (needs a cookie consent banner).
- **C:** no analytics.

**Answer:** A. Cookieless analytics: page views and the application funnel.

### Q33. Weekly digest and reminder timing (M4)

- **A (default):** the digest goes out every Sunday at 09:00 Israel time; event reminders 24 hours before, and 2 hours before for events that turn it on.
- **B:** another day or time (please specify).

**Answer:** A. Digest every Sunday at 09:00 Israel time; reminders 24 hours before, and 2 hours before for events that turn it on.
