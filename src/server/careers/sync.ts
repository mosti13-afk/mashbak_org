import { isExcludedJob } from "@/lib/blocked-jobs";
import "server-only";
import { repo } from "@/lib/data";
import { markSyncAttempt } from "@/lib/data/pg/careers";
import type { Company } from "@/lib/types";
import { withService } from "@/server/db";
import { fetchCareers, type Platform } from "./index";
import type { Fetcher } from "./safe-fetch";

// Careers sync (docs/plans/M4.md decisions 4 to 6), ported from the reference lib/careers/sync.ts: one company (Sync now,
// member-added company) or every due company (daily cron), saved through repo.saveSyncedJobs on the service pool.
// A failed fetch saves only the status; an empty result while 5 or more careers jobs are open closes nothing (the repo
// stamps "error: empty result", reported here as a failure). Nothing here throws to the caller.
// M4 review: the attempt is stamped before the fetch (C2); a result cut at the 400-job cap closes nothing (C7).

export interface SyncResult { ok: boolean; platform?: Platform | null; total: number; added: number; updated: number; closed: number; error?: string }

const COMPANY_BUDGET_MS = 60_000;
const none = { total: 0, added: 0, updated: 0, closed: 0 };
const msg = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 300);

export async function syncCompany(c: Company, o: { budgetMs?: number; fetcher?: Fetcher } = {}): Promise<SyncResult> {
  if (!c.careers_url) return { ok: false, platform: null, ...none, error: "no careers URL" };
  await markSyncAttempt(c.id)
    .catch((e) => console.error(JSON.stringify({ severity: "ERROR", message: "careers attempt stamp failed", slug: c.slug, error: msg(e) })));
  // Jobs in Israel only, for every company (Mostafa, 12 Nov 2026); companies.location_filter is no longer read.
  const r = await fetchCareers(c.careers_url, { israelOnly: true, fetcher: o.fetcher, budgetMs: o.budgetMs ?? COMPANY_BUDGET_MS });
  if (!r.ok) {
    const error = r.error ?? "failed";
    await repo.saveSyncedJobs(c, [], `error: ${error}`.slice(0, 307), { closeMissing: false })
      .catch((e) => console.error(JSON.stringify({ severity: "ERROR", message: "careers status save failed", slug: c.slug, error: msg(e) })));
    return { ok: false, platform: r.platform, ...none, error };
  }
  try {
    // C7: jobs beyond the cap were never seen, so missing ones are not closed.
    // Defense-sector roles and warehouse or shift work are not listed (lib/blocked-jobs.ts); left out here, they close
    // like any job that is no longer on the careers page.
    const jobs = r.jobs.filter((j) => !isExcludedJob(j.title));
    const saved = await repo.saveSyncedJobs(c, jobs, `ok (${r.platform})`, { closeMissing: !r.truncated });
    if (!r.jobs.length) {
      // The repo refuses to close 5 or more open jobs on an empty result and stamps the status instead.
      // Read on the service pool: the cron has no viewer, and anonymous visitors cannot read companies.
      const status = (await withService((db) => db.query<{ s: string | null }>("select last_sync_status as s from companies where id = $1", [c.id]))).rows[0]?.s ?? "";
      if (status.startsWith("error:")) return { ok: false, platform: r.platform, ...none, error: status.slice(6).trim() || "empty result" };
    }
    return { ok: true, platform: r.platform, total: r.jobs.length, ...saved };
  } catch (e) {
    return { ok: false, platform: r.platform, ...none, error: msg(e) };
  }
}

/** Daily sync: due companies oldest first, `concurrency` at a time; no company starts once the budget is spent. */
export async function syncDue(o: { budgetMs?: number; concurrency?: number; olderThanHours?: number; fetcher?: Fetcher } = {}):
  Promise<{ synced: number; failed: number; remaining: number; results: (SyncResult & { slug: string })[] }> {
  const deadline = Date.now() + Math.max(0, o.budgetMs ?? 240_000);
  const queue = await repo.listSyncableCompanies({ olderThanHours: o.olderThanHours ?? 20, limit: 500 });
  const results: (SyncResult & { slug: string })[] = [];
  let next = 0;
  const worker = async () => {
    while (next < queue.length && Date.now() < deadline) {
      const c = queue[next++];
      // A company that starts late still ends well inside the 300 s request limit (budget 240 s + 30 s).
      const budgetMs = Math.max(1_000, Math.min(COMPANY_BUDGET_MS, deadline - Date.now() + 30_000));
      const r = await syncCompany(c, { budgetMs, fetcher: o.fetcher });
      results.push({ slug: c.slug, ...r });
      console.log(JSON.stringify({
        severity: r.ok ? "INFO" : "WARNING", message: "careers sync", slug: c.slug, platform: r.platform ?? null,
        total: r.total, added: r.added, closed: r.closed, ...(r.error ? { error: r.error } : {}),
      }));
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(o.concurrency ?? 4, 8)) }, worker));
  const synced = results.filter((r) => r.ok).length;
  return { synced, failed: results.length - synced, remaining: queue.length - next, results };
}
