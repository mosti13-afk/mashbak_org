# 05 Features: traceability and gaps

Status: draft 2026-11-08. One row per feature: where the behaviour is defined, what to look at, what to port, how it is accepted.
Paths: screens under `handoff/.../01-screens/`, reference under `handoff/.../06-source-code/src/`, spec sections in `docs/reference/mashbak-v2-spec.txt`. Acceptance ids: spec stories (V1 to D4) and checklist (CL-1 to CL-17, listed in `09-testing-qa.md`).

## Public site (M2)
| Id | Feature | Spec | Screens | Reference | Acceptance | Notes |
|---|---|---|---|---|---|---|
| P1 | Landing (8 sections, hero animation) | 6.1, 5, 8.1 | public/01-landing-*, states/hero-demo-* | `components/site/{landing,sections,HeroDemo,interactive}.tsx`, `i18n/landing.ts` | V1, CL-2 | Hero facts admin-editable: 500+ members, companies count pending (Q23) |
| P2 | About (story, video, principles, vision and mission, why, values) | 6.1 | public/02-about-* | `app/[locale]/(site)/about/page.tsx` | D4 | Video from public bucket, poster `02-brand/logos/about-mashbak.png` |
| P3 | Programs and program detail | 6.1, 8.2 | public/03-programs-*, 04-program-detail-* | `(site)/our_programs/**`, `components/cards.tsx` | V2 | Missing sessions data (Q28) |
| P4 | Events list and detail (public) | 6.1 | public/05-events-*, 06-event-detail-* | `(site)/events/**`, `components/EventDetail.tsx` | V2 | Visitors: "Sign in to register" (Q24) |
| P5 | FAQ | 6.1, 8.4 | public/07-faq-* | `(site)/faq/page.tsx` | D4 | FAQ says "two-step form" (Q29) |
| P6 | Contact form and details | 6.1 | public/08-contact-* | `(site)/contact/page.tsx`, `app/actions.ts` | D4 | Honeypot; acknowledgement email; admin alert (Q17) |
| P7 | Application (3 steps) and confirmation | 6.1, 7.1 | public/09 to 12-application-* | `components/forms/{ApplicationForm,Combobox}.tsx`, `actions.ts` | V3, V4, CL-5 | "How did you hear" missing in form (Q29) |
| P8 | Sign in and states | 6.1, 7.2 | public/13-login-* (ar, en, he) | `app/[locale]/login/page.tsx`, `app/auth/callback/route.ts` | CL-6 | Our flow: `03-auth.md` |
| P9 | Privacy policy | 6.1, 11 | public/14-privacy-policy-* | `(site)/policy/page.tsx` | | Update for V2 processors (Q30) |
| P10 | Accessibility statement (new) | 11 | none | none | | Israeli requirement (Q30) |
| P11 | Public shell: header, footer, mobile menu sheet, sticky Apply | 4 | spec "Mobile menu sheet" image | `components/site/{Header,HeaderClient,Footer,Social}.tsx` | CL-4 | Sticky Apply hidden on application and login pages |

## Member area (M3 unless noted)
| Id | Feature | Spec | Screens | Reference | Acceptance | Notes |
|---|---|---|---|---|---|---|
| A0 | Member shell (sidebar, top bar, bottom bar, Mashbakni entry) | 4, 5 | member/* | `components/app/{Shell,AppBottomNav,NavLinks,MashbakniButton}.tsx`, `components/shell/*` | CL-3, CL-4 | Activity badge |
| A1 | Home | 6.2 | member/01-home-* (ar, en, he) | `app/[locale]/app/page.tsx`, `lib/match.ts` | M1 | |
| A2 | Opportunities: jobs and companies tabs | 6.2 | member/02, 03 | `app/jobs/page.tsx`, `app/companies/page.tsx` | M2 | Filter chips: all, followed, management, where a member can help |
| A3 | Company page with insiders | 6.2, 7.4 | member/04-company-page-* | `app/companies/[slug]/page.tsx`, `lib/insiders.ts` | M2, CL-8 | Follow |
| A4 | Job detail and referral box | 6.2, 7.5 | member/05-job-detail-with-insiders-* | `app/jobs/[id]/page.tsx`, `components/app/ReferralBox.tsx` | M3, CL-9 | CV: uploaded PDF or link; pitch drafting comes in M5 |
| A5 | Share a job (manual M3, from link M4) | 6.2, 7.3 | member/06-share-a-job-* | `components/app/ShareJobForm.tsx`, `api/jobs/preview` | | Published immediately (Q27) |
| A6 | Members directory and member profile, chat request | 6.2, 7.6 | member/07, 08 | `app/members/**` | M5, CL-10 | Badges referrer, connector, helper, hire, mentor |
| A7 | My network (WhatsApp buttons) | 6.2, 7.6 | member/20-my-network-* | `app/connections/page.tsx` | M5 | `connection_phone`, default phone sharing (Q26) |
| A8 | Asks and offers (M4) | 6.2, 7.7 | member/09, 10, 11 | `app/asks/**` | M6, CL-10 | Sand badge for asks |
| A9 | Events, registration, QR ticket | 6.2, 7.8 | member/12, 13 | `app/events/**`, `components/EventDetail.tsx` | M7, CL-11 | `qrcode` package |
| A10 | Activity: Needs you, Sent, Updates | 6.2 | member/14, 15, 16 | `app/activity/page.tsx` | M4 | `/app/requests` and `/app/notifications` redirect here |
| A11 | Account hub (language, install app, admin link) | 6.2 | member/17-account-* | `app/account/page.tsx`, `components/pwa.tsx` | CL-4 | Install row is M5 |
| A12 | Notification settings and phone verification | 6.2, 7.11 | member/18-notification-settings-* | `app/account/notifications/page.tsx`, `lib/notify/prefs.ts` | A3, CL-12 | SMS disabled until verified |
| A13 | Edit profile and profile writer | 6.2, 7.9 | member/19-edit-profile-* | `app/profile/page.tsx`, `components/app/ProfileWriter.tsx` | A2, CL-14 | Photo and PDF CV upload plus CV link (Q25 B); "Don't suggest me in Mashbakni" (Q22 B); writer in M5 |
| A14 | Mashbakni assistant (M5) | 6.2, 7.9 | member/21-mashbakni-assistant-*, states/mashbakni-states.png | `components/app/Mashbakni.tsx`, `lib/mashbakni.ts`, `api/mashbakni/route.ts` | A1, CL-13 | `07-integrations.md` |

## Admin (M2 unless noted)
| Id | Feature | Spec | Screens | Reference | Acceptance | Notes |
|---|---|---|---|---|---|---|
| D0 | Admin shell (grouped sidebar, mobile sheet) | 4 | admin/* | `app/[locale]/admin/layout.tsx` | | Footer: member area link, user, sign out, language |
| D1 | Overview (6 stats, latest applications, upcoming events) | 6.3 | admin/01-overview-* | `admin/page.tsx` | | |
| D2 | Applications review | 6.3, 7.1 | admin/02-applications-* | `admin/applications/page.tsx` | D1 | Do-not-notify option |
| D3 | Members (role, status) | 6.3 | admin/03-members-desktop | `admin/members/page.tsx` | | Suspension bumps session version |
| D4 | Events, new event, registrations, check-in (M3) | 6.3, 7.8 | admin/04, 05 | `admin/events/**`, `components/admin/{EventForm,L10nFields}.tsx` | CL-11 | Camera check-in page |
| D5 | Jobs moderation (M3) | 6.3 | admin/06-jobs-desktop | `admin/jobs/page.tsx` | | Source: member, link, careers |
| D6 | Companies and careers sync (manual M3, sync M4) | 6.3, 7.3 | admin/07-companies-desktop | `admin/companies/page.tsx`, `lib/careers/*` | D2, CL-7 | Last sync result |
| D7 | Programs, testimonials, FAQs | 6.3 | admin/08, 09, 10 | `admin/{programs,reviews,faqs}/page.tsx` | D4 | 3 languages, images, order, active |
| D8 | Notifications: channels, broadcast, test, templates, delivery log | 6.3, 7.11 | admin/11, 12, 13 | `admin/notifications/page.tsx`, `lib/notify/*` | D3, CL-15 | Email in M2, other channels M5 |
| D9 | Contact messages and replies | 6.3 | admin/14-contact-messages-desktop | `admin/messages/page.tsx` | | `contact_reply` email |
| D10 | Dropdown lists and suggestions | 6.3 | admin/15-dropdown-lists-desktop | `admin/dropdowns/page.tsx`, `lib/dropdowns.ts` | D4 | 318 options, 11 lists |
| D11 | Site settings (JSON per section, reset) | 6.3 | admin/16-site-settings-desktop | `admin/settings/page.tsx`, `lib/settings.ts` | D4 | Validate JSON with zod per section |
| D12 | Audit log, broadcast history | 7.12 | none | `0002_live_parity.sql` | | |

## Cross-cutting
| Id | Feature | Milestone | Spec | Notes |
|---|---|---|---|---|
| X1 | i18n, RTL, formatting | M1 | 5, 11 | `06-design-i18n.md` |
| X2 | Notifications pipeline | M2 (email), M5 (others) | 7.11 | `04-notifications.md` |
| X3 | Weekly digest | M4 | 7.12 | New roles at followed companies, new members, upcoming events |
| X4 | PWA | M5 | 7.12 | Manifest, icons from `02-brand/app-icons`, service worker, offline page, install prompt, iOS hint |
| X5 | SEO | M2 | 11 | `06-design-i18n.md` |
| X6 | Demo sign-in on staging | M1 | 7.13 | Replaces in-memory demo mode (D9) |

## Gaps found in the handoff, resolved by Mostafa's answers
| Id | Finding | Resolution |
|---|---|---|
| G1 | FAQ says the application is a "short two-step form"; the form has three steps | Q29 a: FAQ says three short steps in ar, en, he |
| G2 | Admin application detail shows "how they heard"; the form never asks it | Q29 b: optional list in step 3 |
| G3 | Registrations need a member account; the Workshop program targets the wider public | Q24 A: members only; visitors see "Sign in to register" and an invitation to apply |
| G4 | Photo is a URL field, CV a link; no uploads | Q25 B: photo upload (auto crop and resize) and PDF CV upload, visible only to the insiders asked and admins; CV link kept as an alternative |
| G5 | Only Career Boost has a sessions count | Q28 A: show sessions and duration only where provided; all 10 programs active |
| G6 | No hard cap on pending requests per insider | Q27: no hard cap; revisit after launch with real data |
| G7 | No deletion or retention rules | Q31 A: rejected applications deleted after 12 months; deletion requests done within 30 days, posts anonymised; delivery logs 12 months |
| G8 | `partners` and `event_reviews` have no UI | Out of launch scope (tables kept) |
| G9 | Reference README outdated (routes, referrals to the job poster) | Spec and source win |
| G10 | Screenshots mix 12 and ١٢ | Q29 c: Western digits everywhere |
| G11 | Gmail SMTP vs Microsoft 365 with SPF `-all` and DMARC quarantine | Microsoft 365 mailbox through Microsoft Graph (D17, supersedes Q16 A) |
| G12 | 450+ (spec) vs 500+ (old metadata) vs 9 (live counter) | Q23: 500+ in admin-editable settings; Q11: import platform, spreadsheet and Monday.com members |
| G13 | info@mashbak.org vs mashbak@co-impact.org.il; broken old Hebrew metadata | Q17 A: info@mashbak.org only; fresh SEO metadata |

## Copy and content changes (applied to our copy of `03-content`; handoff untouched)
| Where | Change | Source |
|---|---|---|
| `faqs.json` | "How do I apply?" answer: three short steps (personal details, professional background, contact preferences) in ar, en, he | Q29 a |
| `site-settings-and-about-sections.json` | Hero `statsNumber` "+450" to "+500" and About text "more than 450" to "more than 500", in ar, en, he | Q23 |
| `site-settings-and-about-sections.json` | Hero companies count | Q23, pending from Mostafa |
| `form-dropdown-options.json` | New list `REFERRAL_SOURCE`: a member, social media, an event, Co-Impact, other | Q29 b |
| `public-site.json` | Application step 3: optional "How did you hear about Mashbak?" field | Q29 b |
| `member-area.json` | Profile: "Don't suggest me in Mashbakni" toggle with helper text; PDF CV upload labels; account deletion request row | Q22 B, Q25 B, Q31 |
| Privacy policy | Processors (Google Cloud incl. Vertex AI for Claude, Microsoft 365, Meta WhatsApp, Twilio), retention and deletion | Q30, Q31 |
New copy follows the voice rules (no long dashes, Modern Standard Arabic, gender-inclusive Hebrew) and goes to Mostafa's copy reviewers (Q5) at the M2 review.
