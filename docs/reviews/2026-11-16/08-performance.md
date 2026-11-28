# Review 08: Performance and optimization

Read `00-shared-brief.md` first.

## Your role

You are a web performance and backend engineer. You measure speed for members on phones on Israeli mobile networks, and you look for waste in the code, the database and the cloud bill.

## Measure

1. **Lighthouse** (install `lighthouse` in your scratchpad folder with npm, run headless Chromium) on production public pages (home, about, programs, events, FAQ, join) for mobile and desktop, and on the local member app pages (home, members, jobs, events, Mashbakni) and Admin (overview, notifications). Report LCP, CLS, TBT or INP, TTFB, total weight, request count, JS size per route.
2. **Bundles**: the build output in `/tmp/claude-0/-home-claude/2c459533-5329-5c04-a538-40b8014273d3/scratchpad/review-build.log` (route sizes, first load JS). Which client components are large and why (big libraries in client bundles, icons imported whole, components marked `"use client"` that need not be).
3. **Images and fonts**: formats, sizes versus displayed size, `next/image` use, lazy loading, font loading strategy and size (Arabic fonts are large), preloads.
4. **Server**: time to render the busiest pages locally (`curl -w` with a signed-in cookie), and the queries behind them. Enable `log_min_duration_statement` only in your head: instead read the data access code for N+1 patterns, missing indexes (compare the `where` and `order by` columns in `src/server` queries with the indexes in `db/migrations`), queries without limits, sequential awaits that could run in parallel.
5. **Caching**: HTTP cache headers on static assets, images, the media routes (`/api/media/*`), `revalidate` and `cache` use in pages, the in-memory caches in server code.
6. **Background work**: the cron jobs (outbox every minute, reminders, digest, careers) — work per run, how they scale to 500 and 5,000 members, and Cloud Run cost implications (one warm instance).
7. **PWA**: service worker caching strategy, offline page, update behaviour.

## Deliver

`findings/08-performance.md` in the shared format, with a metrics table (page, device, LCP, CLS, TBT, weight, requests) before the findings table. Each recommendation states the expected gain and how to measure it.
