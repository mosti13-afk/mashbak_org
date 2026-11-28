# How we work

Rules for every developer and every Claude session on Mashbak V2. `CLAUDE.md` holds the one-line versions; this file holds the detail.

## 1. Branches and commits
- Work on a feature branch per milestone or fix (`feat/m4-engagement`, `fix/<topic>`); never commit straight to `main`.
- Conventional Commits: `feat|fix|chore|refactor|test|docs|perf`, scoped when useful (`fix(auth): ...`). Body: one sentence on why.
- Commit only when Mohammad asks (agents never commit). Push only `main`, as part of a merge, or when asked.
- **Merge into `main` = the full finish:** code review gate (section 4) passes, fast-forward `main` when possible, `git push origin main` (never force), then delete the merged branch (`git branch -d`) and its worktree.

## 2. Tests

| Command | What | When |
|---|---|---|
| `npm run typecheck && npm run lint` | TS strict, ESLint | once per batch of edits |
| `npm test` | Vitest unit (includes copy rules and i18n key parity) | scoped while iterating (`npx vitest run tests/unit/<file>`), full before merge |
| `npm run test:int` | Vitest against real Postgres `mashbak_test` (RLS included), reset each run | scoped while iterating, full before merge |
| `npm run e2e` | Playwright on the standalone build, port 3100, DB `mashbak_e2e`, projects desktop 1440, mobile 390, WebKit iPhone 14 | your specs and one project while iterating, full suite once before merge |

- Tests name the acceptance id they cover (stories V1 to D4, checklist CL-1 to CL-17; `docs/specs/09-testing-qa.md`).
- A red test is classified before anyone touches it: **stale** (behaviour changed on purpose: update it and say why), **real bug** (fix the product, never the test), or **bad or flaky test** (show the evidence, e.g. passes alone and fails only under load, then fix the test). A test turned red by your own change is never weakened.
- Bug fixes: reproduce first, then one red-to-green regression test, then re-check the original repro in the browser. "The code changed" is not "fixed".
- Never claim done, fixed or passing without running the command in that session and reading its output.
- Pipe long output: `| tail -40`, `| grep -E 'FAIL|Error|failed' | head -40`. A full run red on a few tests: rerun only those files.
- Parallel runs: per-agent integration DBs (`MASHBAK_TEST_DB=mashbak_test_b|mashbak_test_a2|mashbak_test_a3`); e2e takes the lock and removes only its own: `mkdir .e2e-lock && { npx playwright test ...; rmdir .e2e-lock; }` (never `mkdir ...; rmdir ...` on separate paths: a failed `mkdir` would remove another run's lock), since port 3100 and `mashbak_e2e` are shared.

## 3. Browser validation (every UI change, before calling it done)
- Use one browser: the Claude desktop browser pane (`preview_start mashbak-dev`, port 3000), else Playwright MCP. All three engines only on request ("full browser check").
- Per changed screen: Arabic first (RTL), then English and Hebrew; mobile 390 px and desktop 1440 px (360 px for tight screens); reset the viewport afterwards.
- Compare with the handoff screens for the same route (`handoff/.../01-screens/manifest.json`).
- Check, reading text rather than screenshots: `<html lang dir>`; no console errors; no horizontal overflow (`document.documentElement.scrollWidth <= innerWidth`); language switch only where `docs/DOMAIN-RULES.md` puts it; one Mashbakni entry per device; Jerusalem time and Western digits; numbers, phones and emails LTR inside RTL text.
- Signed-in screens: demo accounts only, never real ones. At most one proof screenshot per width. Say what was checked and what was not.
- After every staging deploy: repeat the key pages on staging at 390 and 1440 px.

## 4. Code review gate (before anything reaches `main`)
- Run `/code-review` (high effort for large or risky diffs) on the branch diff against `main`. For a very large diff, split it into areas and review them in parallel read-only sessions.
- **Correctness or security findings block the merge**: fix them on the branch with tests, rerun the affected suites, then merge. Cleanup-only findings may be reported and merged past.
- Show the verdict (what was checked, findings, fixes) before merging, unless the request was "review and merge".

## 5. Parallel agents (milestones)
- Process per milestone: plan (`docs/plans/M<n>.md`), Phase A contracts (types, repo signatures, stubs), parallel workstreams with disjoint file ownership, Phase F integrate, full suites, browser review, staging deploy.
- One writer per file: the plan's ownership table decides. A change needed in someone else's file goes in the report as `REQUEST <path>: <change and why>`.
- One dev server, owned by the lead; agents read pages with `curl`. Agents never commit, push, install packages (Phase A only) or touch Docker, gcloud or secrets.
- Every agent brief: one bounded task, done condition, output piping, "report back when done or blocked", about 200 tool calls, then a handoff note.

## 6. Code conventions
- Port, don't transcribe and don't reinvent: open the screen's handoff images and the reference files (`docs/specs/05-features.md`) and adapt them to our stack.
- UI copy only from `src/i18n/messages/*.json` (copied from the handoff); admin-editable content lives in the DB. Every new or changed string goes into `docs/COPY-CHANGES.md` for Mostafa's reviewers.
- Server actions: zod parse, `requireMember`/`requireAdmin`, repo call, hook after commit (never throws into the flow), `revalidatePath`, redirect; `back`/`next` paths only through the shared validator in `src/server/actions/back.ts`.
- Secrets server-side only; nothing secret in `NEXT_PUBLIC_*`; logs carry error codes and masked recipients, never PII.
- Building on an unanswered question's default: mark it `// Q12 default: ...`.
- Next 16 differs from older docs: read `node_modules/next/dist/docs/` before using an unfamiliar API (`AGENTS.md`).
- Token discipline for Claude: read excerpts (`grep -n`, then a line range), never re-read a file just edited, delegate broad searches.
