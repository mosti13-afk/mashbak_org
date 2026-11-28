import "server-only";
import type { AnalyticsSummary } from "@/lib/types";
import type { Repo } from "../repo";
import { asViewer } from "./db";

// Admin overview analytics (docs/plans/M2.md decision 5): the last `days` days ending today in Asia/Jerusalem, from
// analytics_daily (RLS: admins only; anyone else gets zeros). byDay lists every day, empty days as 0.

export const analyticsRepo: Pick<Repo, "analyticsSummary"> = {
  async analyticsSummary(days) {
    const n = Math.min(Math.max(Math.trunc(days) || 30, 1), 366);
    return asViewer(async (c) => {
      const since = `day > (now() at time zone 'Asia/Jerusalem')::date - $1::int`;
      const pv = `event = 'page_view' and ${since}`;
      const byDay = (
        await c.query<{ day: string; views: number }>(
          `select to_char(d, 'YYYY-MM-DD') as day, coalesce(sum(a.views), 0)::int as views
             from generate_series((now() at time zone 'Asia/Jerusalem')::date - ($1::int - 1), (now() at time zone 'Asia/Jerusalem')::date, interval '1 day') as d
             left join analytics_daily a on a.day = d::date and a.event = 'page_view'
            group by d order by d`,
          [n],
        )
      ).rows;
      const topPaths = (
        await c.query<{ path: string; views: number }>(
          `select path, sum(views)::int as views from analytics_daily where ${pv} group by path order by views desc, path limit 10`,
          [n],
        )
      ).rows;
      const referrers = (
        await c.query<{ host: string; views: number }>(
          `select referrer_host as host, sum(views)::int as views from analytics_daily where ${pv} and referrer_host <> ''
            group by referrer_host order by views desc, host limit 10`,
          [n],
        )
      ).rows;
      const dev = (
        await c.query<{ mobile: number; desktop: number }>(
          `select coalesce(sum(views) filter (where device = 'mobile'), 0)::int as mobile,
                  coalesce(sum(views) filter (where device = 'desktop'), 0)::int as desktop
             from analytics_daily where ${pv}`,
          [n],
        )
      ).rows[0];
      const f = (
        await c.query<{ started: number; step2: number; step3: number; submitted: number }>(
          `select coalesce(sum(views) filter (where event = 'application_started'), 0)::int as started,
                  coalesce(sum(views) filter (where event = 'application_step2'), 0)::int as step2,
                  coalesce(sum(views) filter (where event = 'application_step3'), 0)::int as step3,
                  coalesce(sum(views) filter (where event = 'application_submitted'), 0)::int as submitted
             from analytics_daily where ${since}`,
          [n],
        )
      ).rows[0];
      const summary: AnalyticsSummary = {
        days: n,
        views: dev.mobile + dev.desktop,
        byDay,
        topPaths,
        referrers,
        devices: { mobile: dev.mobile, desktop: dev.desktop },
        funnel: f,
      };
      return summary;
    });
  },
};
