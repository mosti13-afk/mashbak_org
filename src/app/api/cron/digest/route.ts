import { claimLease, cronAuthorized, releaseLease } from "@/server/cron";
import { withService } from "@/server/db";
import { sendWeeklyDigest } from "@/server/notify/bulk";

// The summary email (docs/plans/M4.md decision 10, Q33; every two weeks since PLAN D93): Cloud Scheduler calls GET
// /api/cron/digest every Sunday at 09:00 Asia/Jerusalem with Authorization: Bearer $CRON_SECRET, and every second call
// is refused ("recent": a finished run in the 13 days before). ?dry=1 counts without writing (staging checks);
// ?force=1 sends even then (a forced run is logged as a warning and never refuses the next scheduled one). The lease "digest" keeps a second instance and the outbox cron's resume out. Each member is
// enqueued for the bulk lane; /api/cron/outbox sends the email and resumes a run this request could not finish.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const noStore = { "cache-control": "no-store" };

export async function GET(req: Request): Promise<Response> {
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  const q = new URL(req.url).searchParams;
  const dry = q.get("dry") === "1";
  const holder = await claimLease("digest", 290);
  if (!holder) return Response.json({ busy: true }, { headers: noStore });
  try {
    const result = await sendWeeklyDigest({ budgetMs: 240_000, dry, force: q.get("force") === "1" });
    if (!dry) await withService((c) => c.query("delete from notify_once where created_at < now() - interval '60 days'"));
    console.log(JSON.stringify({ severity: "INFO", message: "cron digest", ...result }));
    return Response.json(result, { headers: noStore });
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "cron digest failed", error: e instanceof Error ? e.message : String(e) }));
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  } finally {
    await releaseLease("digest", holder);
  }
}
