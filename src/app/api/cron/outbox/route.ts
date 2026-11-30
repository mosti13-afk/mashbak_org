import { EMAIL_BULK_PER_MINUTE, WHATSAPP_BULK_PER_MINUTE } from "@/lib/env";
import { cronAuthorized } from "@/server/cron";
import { retryDue } from "@/server/notify";
import { cleanupM5, resumeBulk, sendBulk } from "@/server/notify/bulk";
import { templateCatalog } from "@/server/notify/meta-templates";
import { syncCalendars } from "@/server/calendar/sync";

// Outbox (docs/plans/M2.md decision 11, docs/plans/M4.md decision 12, docs/plans/M5.md decisions 2, 7 to 9): Cloud
// Scheduler calls this every minute with Authorization: Bearer $CRON_SECRET. Steps: due transactional retries (every
// channel), then unfinished digest runs and queued broadcasts are enqueued, then the bulk email and bulk WhatsApp lanes
// send concurrently within their per-minute budgets (leases outbox-bulk and outbox-bulk-whatsapp), then housekeeping
// (expired phone verifications, old webhook events). Without a configured secret every call is refused.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const noStore = { "cache-control": "no-store" };

export async function GET(req: Request): Promise<Response> {
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  try {
    const retry = await retryDue(25);
    const resumed = await resumeBulk(15_000);
    const [bulk, bulkWhatsapp, calendar] = await Promise.all([
      sendBulk({ channel: "email", perMinute: EMAIL_BULK_PER_MINUTE, budgetMs: 35_000 }),
      sendBulk({ channel: "whatsapp", perMinute: WHATSAPP_BULK_PER_MINUTE, budgetMs: 35_000 }),
      // Shared calendar invites (PLAN D85); a calendar failure never stops the messages
      syncCalendars(15_000).catch((e) => {
        console.error(JSON.stringify({ severity: "ERROR", message: "cron calendar failed", error: e instanceof Error ? e.message : String(e) }));
        return { synced: 0, failed: 0, deleted: 0 };
      }),
      // Meta's status of the WhatsApp templates, kept for five minutes: a template in review is not sent (30 Nov 2026).
      // Never throws.
      templateCatalog(),
    ]);
    const cleanup = await cleanupM5();
    const result = { ...retry, resumed, bulk, bulkWhatsapp, calendar, cleanup };
    console.log(JSON.stringify({ severity: "INFO", message: "cron outbox", ...result }));
    return Response.json(result, { headers: noStore });
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "cron outbox failed", error: e instanceof Error ? e.message : String(e) }));
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}
