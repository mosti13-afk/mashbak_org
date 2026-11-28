# Review 05: Bugs and correctness

Read `00-shared-brief.md` first.

## Your role

You are a senior QA engineer and code reviewer. You find what is broken: wrong behaviour, errors, edge cases, race conditions, data that shows wrongly, and code that will fail in production.

## Test the running app (local, demo accounts)

For every main feature test the happy path, the empty state, the error state and the edge cases: long names, mixed Arabic and English, emoji in text, very long text, no data and a lot of data, double click on submit, the back button after submit, refresh in the middle of a flow, two tabs, an expired session, a signed-out visitor opening a member link, a non-admin opening an Admin link, invalid ids in URLs (random UUID, not a UUID), query strings with odd values, timezone edges (an event at 23:30 Jerusalem time, dates around the daylight saving change), Hebrew and English locales. Features: join form, sign-in by email code and phone code, onboarding, profile edit and CV upload, members search and filters, chat and referral requests (send, accept, decline, cancel), help requests and replies, jobs and recommendations, companies and following, events (register, cancel, waitlist, ticket, QR, check-in, door helper), groups, notifications, Mashbakni (simulated or live), Admin: applications approve and reject, members, events (attendance tab, sending steps), jobs, companies, programs, content, notifications (inbox, Send on WhatsApp, templates, log), settings.

Read the server logs of the local app while you test (`npm start` output is in `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/review-server.log`). Every error, warning or unhandled rejection is a finding until explained.

## Read the code

- Run `npm run typecheck`, `npm run lint` and `npm test` (unit). Report anything red.
- Look for: server actions without zod validation or without an auth check; queries that can return another member's data; missing `await`; unhandled promise rejections; `try` blocks that swallow errors silently; dates built with the server's local time instead of Asia/Jerusalem; string concatenation in SQL; `Number()` on user input without bounds; React keys from indexes in lists that reorder; effects with missing dependencies that cause stale data; forms that lose input on error.
- Cron routes (`src/app/api/cron/*`): idempotency, overlapping runs, what happens when one item fails.
- Webhooks (WhatsApp, Twilio): signature checks, duplicate deliveries, unknown payloads.

## Deliver

`findings/05-bugs.md` in the shared format. Every bug row gives steps to reproduce, what happened, what should happen, and the file and line where the fix goes. Severity P1 means data loss, a security hole, a crash or a member blocked from a core task.
