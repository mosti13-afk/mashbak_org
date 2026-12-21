# Mashbak V2 (mashbak.org)

Rebuild of the Mashbak platform (public site, member app, admin) for **Co-Impact**: a curated community of 500+ Arab professionals in Israel (مشبك / Mashbak / משבק). Members find insiders at companies, request referrals and chats, post asks and offers, join events, get notifications on their chosen channel, and ask the AI assistant **Mashbakni**. Product owner: **Mustafa (Mostafa) Bakri** (decides product, content, business). Developer: **Mohammad** (decides everything technical; bring technical choices to him, not Mostafa).

This file stays short on purpose: it loads on every turn. Read the linked file when its topic comes up.

## Status
- **Launched Thu 12 Nov 2026: mashbak.org points to production** (D47, moved up from Mon 16 Nov). What was switched and the old DNS values for a rollback: `docs/plans/M6-gcp-move.md` phase C. Post-launch work and daily checks: `docs/PLAN.md` section 3.
- M1 to M5 are on `main` (M5 merged 9 Nov; M6 follow-ups at the end of `docs/plans/M5.md`). M5 (WhatsApp, SMS, phone verification, Mashbakni, PWA): channels simulated until Meta and Twilio access exist (exception, D48: production phone codes by SMS through Twilio Verify, live from the first deploy after Mohammad creates `mashbak-prod-twilio-auth-token`); Mashbakni waits for Google to grant Claude quota on Vertex (auto-denied 9 Nov; deploy with `AI_LIVE=1` once granted). M6 in progress: Mashbak moved to its own GCP project (D43, `docs/plans/M6-gcp-move.md`); production runs there since 10 Nov and on mashbak.org since 12 Nov (the run.app URL stays a noindex alias); admins Mohammad and Mostafa (mosti13@gmail.com). No member import (D44): members join through the application with consent. Next: post-launch items (M6 phase C) and daily checks.
- Member experience review (13 Nov, D49, live): new home page (one next step, "This week for you"), navigation Home, Members, Mashbakni, Events, Jobs, three onboarding questions. Follow-up (D50): closed groups, who came to an event, door helpers, monthly note, weekly cap on optional messages. D51: 46 companies outside high-tech (81 in all). Rules in `docs/DOMAIN-RULES.md`. D92 (17 Nov): the profile is a short list of parts in two groups (members see, private), each edited on its own page; onboarding answers are one per line and fit the goal. D93 (22 Nov, live): the summary email goes out every two weeks in sections, every email carries an icon and label for its kind, the profile has five parts with areas of expertise, goals and interests are private, and referral requests and the phone after an accepted تشبيك are on for everyone. D94 (22 Nov): the "from my experience" question is removed. D95 (22 Nov): Mashbakni saves the work preferences a member states (region, work mode, employment type, managing people), job suggestions follow them, and it suggests an About me the member can save. D96 (22 Nov): full platform audit, round 1 of its fixes (event form keeps what was typed, year on dates in another year, field messages in the page's language, tap areas; record in `docs/reviews/2026-11-22/README.md`). D97 (23 Nov): the door scanner keeps the camera open from ticket to ticket and the door list is searched by name; an email after a deletion request; accepting an application asks first. D98 (23 Nov): the deletion email goes out even with email switched off. D99 (25 Nov): the WhatsApp template list names its account (production: Dualhook 1128909846160343) and says when a refresh failed. D100 (28 Nov, live 28 Nov): pre-launch review; per-address limits raised (300 codes, 200 applications an hour), Mashbakni's budget warns and no longer stops, About rebuilt around the five stations, the logo outline on the hero, removed again in D102 (record in `docs/reviews/2026-11-28/README.md`). D101 (28 Nov, live 28 Nov): what comes after a yes to a request, Jobs and Home shorter on a phone, one bar on editing screens, one frame for every email with reworded templates, the home page on one set of edges, a "coming soon" card for the annual conference (setting `COMING_EVENT`). D102 (28 Nov evening, live 28 Nov): the hero photo without the drawn logo outline, a plain closing band, a fade above the phone tab bar, motion in the welcome questions, who AccountNet (accountants, 5+ years) and LeadTek (technical roles in high-tech only, 4+ years) are for (migration 0042). D103 (28 Nov, live): Terms of use at `/terms` (footer, join form consent, sitemap) and the brand kit's pillar icons on the About stations. D122 and D123 (14 Dec, Mostafa's yes, live 14 Dec): the conference card leads non-members to the application and Home leads them to the conference once accepted (migration 0053); an auto-accept list in Admin > Applications; an application from a listed email or phone is accepted at once (migration 0054). D52: first batch of the full site review (search, share cards, error page, accessibility, one unsubscribe choice for the optional messages).
- Waiting on others: the GCP budget and a billing role for Mohammad (message to Mostafa's Claude on 11 Nov: $70 a month, about $53 expected plus 30%), Meta app role for WhatsApp, Mostafa's staging reviews and copy answers.

## Environments (GCP `mashbak-514315`, europe-west1)
- **Production**: Cloud Run `mashbak`, https://mashbak.org since 12 Nov (`deploy.sh` defaults production `SITE_URL` to it; https://mashbak-379450422296.europe-west1.run.app is a noindex alias). DNS changes only with Mohammad's approval. Database `mashbak` (logins `mashbak_prod_owner` / `mashbak_prod_web`), secrets `mashbak-prod-*`, bucket `mashbak-prod-uploads-514315`, Scheduler jobs `mashbak-prod-{outbox,reminders,digest,careers}`, one warm instance, no demo login, no gate. Email (Graph, no allowlist) and Mashbakni (Anthropic API) are live with the same Microsoft app and Claude key as staging; the Claude caps are $90 production and $10 staging ($100 in all, 17 Nov). Alerts (5xx, error logs, `/api/health` uptime on mashbak.org) email Mohammad and mashbak@co-impact.org.il (added 13 Nov). Mail from mashbak.org is DKIM-signed since 13 Nov (Microsoft 365, two CNAME records at GoDaddy, D53). Real member data: never test with real accounts there.
- **Staging**: Cloud Run `mashbak-staging`, https://mashbak-staging-379450422296.europe-west1.run.app (basic auth `mashbak-staging-basic-auth`, demo data, `SEND_ALLOWLIST` only). The place to try a change before production when that helps; it never gets a domain and is not a required step.
- Both share Cloud SQL `mashbak-pg` (`db-g1-small`, daily backups, 7-day PITR). Details: `docs/ENVIRONMENTS.md`, `deploy/README.md`.
- **Code home and deploys (28 Nov 2026, Mustafa)**: the live code lives in github.com/mosti13-afk/mashbak_org; a push to `main` deploys production through GitHub Actions after CI (`deploy/README.md`, "Deploy from GitHub"). Never deploy production from another copy of the code. Mustafa's Platform Studio agents work here under his rules (branch, test, independent review, merge to `main` only for wording, SEO and bug fixes or after his yes).
- **Claude runs the deploys**: `deploy/deploy.sh staging|production` (production only from a clean `main` equal to `origin/main`, so after the review gate). Pass the current `SEND_ALLOWLIST` on staging deploys or it is dropped. New per-environment secrets: `deploy/create-env-secrets.sh <env>`, run by Mohammad (Claude's Secret Manager writes are blocked).

## Where things are
| What | Where |
|---|---|
| New machine, architecture, local setup, **deploy steps** | `docs/ONBOARDING.md` |
| **How we work**: branches, tests, browser validation, code review gate, parallel agents | `docs/WORKFLOW.md` |
| Product rules that must not drift, mobile rules | `docs/DOMAIN-RULES.md` |
| Environments, GCP resources, external systems, people, stack details | `docs/ENVIRONMENTS.md` |
| Plan, milestones, decisions log (D1 to D125), risks | `docs/PLAN.md` |
| Task plan per milestone (contracts, file ownership, findings) | `docs/plans/M<n>.md` |
| Engineering specs | `docs/specs/01-architecture.md` to `09-testing-qa.md` |
| Mostafa's answers Q1 to Q33 | `docs/OPEN-QUESTIONS.md` |
| Every new or changed UI string, for Mostafa's reviewers | `docs/COPY-CHANGES.md` |
| Security incident procedure and the CV transfer process (the privacy policy promises both) | `docs/SECURITY-INCIDENTS.md` |
| Deploy runbook, rollback, one-time GCP setup, Scheduler jobs | `deploy/README.md` |
| Mostafa's spec as text | `docs/reference/mashbak-v2-spec.txt` |
| Handoff (`H/` = `handoff/Mashbak-V2-Developer-Handoff/`, READ-ONLY, not in git): screens `01-screens` (`manifest.json` maps file to route), brand `02-brand`, ALL copy `03-content`, media `04-media`, reference DB `05-database`, reference source `06-source-code` | `handoff/` |

Precedence: for UX, behaviour and copy, the handoff screens and reference source beat the spec text. For stack, infra, security and data access, `docs/specs` beat the reference (no Supabase).

## Stack in one breath
Next.js 16 App Router + React 19 + TypeScript strict + Tailwind v4, server actions with zod, `output: "standalone"`, `src/proxy.ts` instead of middleware. Postgres 16 (Cloud SQL `mashbak-pg`; local Docker on port 5444) via `pg` with row-level security (`withViewer`). GCP only (project `mashbak-514315`, D43, region `europe-west1`): Cloud Run, Cloud Build, Artifact Registry, Secret Manager, Cloud Scheduler, private GCS bucket. Email through Microsoft Graph from info@mashbak.org; WhatsApp Meta Cloud API; SMS Twilio; AI Claude through the Anthropic API (D41; Vertex once Google grants quota). Vitest and Playwright. Next 16 differs from older docs: read `node_modules/next/dist/docs/` before an unfamiliar API (`AGENTS.md`).

## Hard rules
- **GCP project `mashbak-514315`** (D43): always pass `--project mashbak-514315` to gcloud; every Mashbak resource is `mashbak-*`. The old shared project `project-d78ee403-2765-46a1-96a` belongs to matchbak (Mashbak's resources there were deleted 11 Nov): never modify `matchbak*` resources, the matchbak app or its OAuth consent screen (zsh: write `"${P}:europe-west1:mashbak-pg"`).
- Secrets live in Secret Manager; never print, paste or commit them; nothing secret in `NEXT_PUBLIC_*`. Never sign in with real accounts or the old dashboard credentials; demo accounts only (`*@mashbak.test`, never in production).
- Commit only when Mohammad asks; feature branches only; **nothing reaches `main` without the code review gate** (`docs/WORKFLOW.md` section 4). Agents never commit.
- Tests and claims: classify a red test before touching it; run the verifying command before saying done (`docs/WORKFLOW.md` section 2).
- **Every UI change is opened in the browser** (Arabic first, 390 and 1440 px) before it is called done (`docs/WORKFLOW.md` section 3). Mobile is first-class: build mobile and desktop together (`docs/DOMAIN-RULES.md`).
- Copy only from `src/i18n/messages/*.json` (from `H/03-content`); no em or en dashes, no heart emojis, no hype words; Hebrew name משבק (never משבכ); gender-inclusive Arabic and Hebrew; never compare Mashbak to LinkedIn or WhatsApp groups. Log every new string in `docs/COPY-CHANGES.md`.
- Locales `/ar` (default, RTL), `/en`, `/he` (RTL); logical CSS; numbers, phones, emails and URLs in `dir="ltr"`; dates in Asia/Jerusalem; Western digits.
- DNS changes need Mohammad's explicit approval. The local Docker runs only `mashbak_db` (no Supabase containers).

## Commands
```bash
npm run db:up && npm run db:migrate && npm run db:seed   # local Postgres 16 (port 5444), schema, content + demo data
npm run dev                                              # http://localhost:3000 (browser pane: preview_start mashbak-dev)
npm run typecheck && npm run lint
npm test                                                 # unit
npm run test:int                                         # integration, DB mashbak_test
npm run e2e                                              # Playwright: build, port 3100, DB mashbak_e2e
deploy/deploy.sh staging|production                      # preflight (gcloud, sign-in), build, migrate, deploy, smoke
```
