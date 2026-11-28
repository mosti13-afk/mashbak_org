import { syncDue } from "@/server/careers/sync";
import { claimLease, cronAuthorized, releaseLease } from "@/server/cron";

// GET /api/cron/careers: daily careers sync (docs/plans/M4.md decision 5). Cloud Scheduler calls it at 03:15, 04:15 and
// 05:15 Asia/Jerusalem with Authorization: Bearer $CRON_SECRET. One caller at a time (lease "careers", 290 s); companies
// with sync on, a careers URL and no sync in 20 h, oldest first, 4 at a time; no company starts after 240 s and the
// rest waits for the next run ("remaining"). One JSON log line per company comes from syncDue.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const noStore = { "cache-control": "no-store" };

export async function GET(req: Request): Promise<Response> {
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  const holder = await claimLease("careers", 290);
  if (!holder) return Response.json({ busy: true }, { headers: noStore });
  try {
    const r = await syncDue({ budgetMs: 240_000, concurrency: 4, olderThanHours: 20 });
    const summary = { synced: r.synced, failed: r.failed, remaining: r.remaining };
    console.log(JSON.stringify({ severity: "INFO", message: "cron careers", ...summary }));
    return Response.json({ ...summary, results: r.results }, { headers: noStore });
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "cron careers failed", error: e instanceof Error ? e.message : String(e) }));
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  } finally {
    await releaseLease("careers", holder);
  }
}
