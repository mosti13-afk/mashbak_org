# Mashbak review, 16 November 2026: shared brief for every reviewer

Every review prompt in this folder starts by reading this brief. It holds what all reviewers need in common, so each prompt can stay on its own area and still have the full context.

## What Mashbak is

Mashbak (مشبك, Hebrew משבק) is a curated community of 500+ Arab professionals in Israel, run by Co-Impact (a non-profit for Arab employment and leadership). Members are mostly mid-career and senior, from every field: high-tech, finance, pharma and medical, public sector, non-profit, industry, academia. Most are not looking for a job. They come for insiders at companies, warm introductions and referrals, short chats with people a step ahead, events worth leaving the house for, belonging to a selective community, and giving back. Jobs are one benefit among several.

Three parts, live on https://mashbak.org since 12 November 2026:
- **Public site** (anyone, search engines, AI assistants): home, about, programs, events, FAQ, join form, sign-in, legal pages.
- **Member app** (`/[locale]/app`): home ("this week for you"), members directory and profiles, chat and referral requests, help requests (asks and offers), jobs with recommendations, companies, events with tickets and QR, groups, notifications, profile, CV, account, Mashbakni (the AI assistant).
- **Admin** (`/[locale]/admin`): overview, applications, members, events (attendance by WhatsApp buttons, calendar invites), jobs, companies, programs, content, notifications (channels, conversations inbox, Send on WhatsApp, templates, send log), settings, audit.

Product owner: Mustafa Bakri (product, content, business). Developer: Mohammad (technical decisions).

## What already happened (do not re-report what is fixed; do check the fix works)

Read `docs/PLAN.md` section 6, decisions **D49 to D86**. In short: a member experience review (D49 to D51), a full site review with three batches of fixes (D52 to D58), a full Arabic content review applied in full (D68) and a second pass on the public pages (D72), search and filters (D67), recommended jobs (D70, D78), CV-based help and a profile bar (D81), WhatsApp and SMS live (D82), a WhatsApp inbox (D83), event attendance by WhatsApp buttons (D84), shared calendar invites (D85), and a new Send on WhatsApp page (D86). If you report something one of these decisions chose on purpose, say which decision and why a member would still feel it is wrong.

## Where to look

- Code: `/home/claude/mashbak` (Next.js 16 App Router, React 19, TypeScript, Tailwind v4, Postgres with row-level security). Routes in `src/app`, components in `src/components`, server code in `src/server`, strings in `src/i18n/messages/*.json` (ar, en, he), notification templates in `src/server/notify/templates.json` and `whatsapp-templates.ts`, migrations in `db/migrations`, Mashbakni in `src/server/ai`.
- Rules: `CLAUDE.md`, `docs/DOMAIN-RULES.md`, `docs/COPY-CHANGES.md`, `docs/specs/*`.
- **Local app with demo data: http://localhost:3000.** Sign in on `/ar/login` with the demo buttons «الدخول كعضو» (`demo-member@mashbak.test`) and «الدخول كمسؤول» (`demo-admin@mashbak.test`); `DEMO_LOGIN=1`. Signed-in sessions are ready to reuse, so you do not need to sign in (sign-in is rate limited): `browser.newContext({ storageState: '/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/review/auth-member.json' })` for the member, `auth-admin.json` for the admin. Do not sign out in those contexts (it would end the shared session); test sign-out and sign-in in a fresh context with the demo buttons. Email, WhatsApp and SMS are simulated locally.
- Browser: Playwright is installed (`require('playwright')` from any directory, `chromium.launch()` with no options; Python's playwright too). Phone: viewport 390x844, desktop 1440x900; check 360 and 768 for overflow. Save screenshots under `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/review/<your-area>/` and cite their paths.
- Production, from the outside only: public pages, headers, robots, sitemap, share cards, speed.

## Ground rules (all reviewers)

- **Review only. Do not change code, do not commit, do not deploy, do not run migrations.** The only file you write is your findings file (below), plus screenshots and scratch scripts in your scratchpad folder.
- Local demo data is shared with the other reviewers working at the same time: you may submit forms and create small test records, but never delete, bulk-edit or unpublish anything, and never change Admin settings.
- Never sign in anywhere with a real account, never create accounts on outside services, never touch production data. Never print a password, token or key.
- **No guessing.** Every finding rests on evidence from this session: a screenshot, a measured value, a file and line, a command output, a response header. Mark each finding Verified (how) or Not verified (what is missing). Measure, do not judge by eye.
- Review Arabic first (RTL), then English and Hebrew where your area needs it. Phone and desktop together.
- Stay in your lane. Other reviewers cover the other areas (list below). If you see something important outside your area, add one line under "Seen outside my area" and move on.

## Rules for anything you propose

Mobile and desktop designed together; Arabic first, right to left, logical CSS; Western digits; dates in Asia/Jerusalem; numbers, phones, emails and URLs in `dir="ltr"`; gender-inclusive Arabic and Hebrew (verbal nouns for buttons, no slash forms, no masculine default); no em or en dashes; no heart emojis and almost no emojis; no hype words; never compare Mashbak to LinkedIn or to WhatsApp groups; Hebrew name משבק; company names in the company's own language; the Mashbakni mascot drawing is never changed; stay inside the current brand. Prefer removing and simplifying over adding: every new element replaces something or earns its place with evidence. Give the finished target (exact text in ar, en, he; exact classes or values; exact order), never "consider improving".

## The reviewers

| # | Area | File |
|---|---|---|
| 01 | UI and visual design (looks) | `01-ui-visual.md` |
| 02 | UX and member journeys | `02-ux-journeys.md` |
| 03 | Content writing in Arabic, English and Hebrew | `03-content.md` |
| 04 | Usability and accessibility | `04-usability-a11y.md` |
| 05 | Bugs and correctness | `05-bugs.md` |
| 06 | Consistency across the product | `06-consistency.md` |
| 07 | AI: Mashbakni and AI search | `07-ai.md` |
| 08 | Performance and optimization | `08-performance.md` |
| 09 | Security and privacy | `09-security-privacy.md` |
| 10 | Google search and share cards | `10-seo.md` |
| 11 | Admin and operations | `11-admin-ops.md` |
| 12 | Messages: email, WhatsApp, SMS, in-app | `12-messages.md` |

## What every reviewer delivers

Write one file: `docs/reviews/2026-11-16/findings/<NN>-<area>.md`, in English (quote Arabic and Hebrew as they are), with exactly these sections:

1. **Verdict** (5 lines at most): how good is this area today, and the three things that matter most.
2. **Score** out of 10, and what would make it a 9.
3. **Findings table**, sorted by impact, 15 to 40 rows (quality over quantity, merge duplicates). Columns:
   `ID` (e.g. UI-07) | `Severity` (P1 broken or harmful, P2 hurts many members or the team, P3 noticeable, P4 polish) | `Verdict` (Change, Edit, Remove, Add) | `Where` (route and state, and file:line) | `Evidence` (Verified: how / Not verified: why) | `Recommendation` (the exact target) | `Effort` (S under an hour, M a few hours, L a day or more).
4. **Keep**: what works well and must not be broken, with the reason (at least 5 rows).
5. **Not verified**: what you could not check, and the exact step needed.
6. **Seen outside my area**: one line each.

Be direct. If something should be removed, say so. If something is good, say so and say why.
