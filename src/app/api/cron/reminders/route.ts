import { cronAuthorized } from "@/server/cron";
import { withService } from "@/server/db";
import { flushOutbox } from "@/server/notify/outbox";
import { remindWaitingRequests, sendDueRejections, sendMonthlyThanks } from "@/server/notify/hooks";
import { sendEventReminders, sendEventSurveys } from "@/server/notify/reminders";
import { runEventFlow } from "@/server/notify/event-wa";

// Event reminders (docs/plans/M3.md decision 7): Cloud Scheduler calls this every 15 minutes with
// Authorization: Bearer $CRON_SECRET. Reminders are enqueued; this run then sends up to 25 of its own email rows within
// about 20 s, and /api/cron/outbox sends the rest.
export const dynamic = "force-dynamic";

const noStore = { "cache-control": "no-store" };

export async function GET(req: Request): Promise<Response> {
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  try {
    const since = (await withService((c) => c.query<{ t: Date }>("select clock_timestamp() as t"))).rows[0].t;
    const reminders = await sendEventReminders();
    // The survey after each event (13 Nov 2026) rides the same 15-minute run
    const surveys = await sendEventSurveys().catch((e) => {
      console.error(JSON.stringify({ severity: "ERROR", message: "cron surveys failed", error: e instanceof Error ? e.message : String(e) }));
      return { events: 0, sent: 0 };
    });
    // One reminder for a chat or referral request that has waited three days (13 Nov 2026)
    const waiting = await remindWaitingRequests().catch((e) => {
      console.error(JSON.stringify({ severity: "ERROR", message: "cron waiting reminders failed", error: e instanceof Error ? e.message : String(e) }));
      return { sent: 0, told: 0 };
    });
    // The monthly note to members who helped (13 Nov 2026): the first three days of a month, once per member
    const thanks = await sendMonthlyThanks().catch((e) => {
      console.error(JSON.stringify({ severity: "ERROR", message: "cron monthly thanks failed", error: e instanceof Error ? e.message : String(e) }));
      return { sent: 0 };
    });
    // Rejection notices, one day after the decision (PLAN D110)
    const rejections = await sendDueRejections().catch((e) => {
      console.error(JSON.stringify({ severity: "ERROR", message: "cron rejection notices failed", error: e instanceof Error ? e.message : String(e) }));
      return { sent: 0 };
    });
    // Event WhatsApp messages with buttons, for events whose automatic flow is on (PLAN D84)
    const flow = await runEventFlow().catch((e) => {
      console.error(JSON.stringify({ severity: "ERROR", message: "cron event flow failed", error: e instanceof Error ? e.message : String(e) }));
      return { events: 0, queued: 0 };
    });
    const result = { ...reminders, surveys, waiting, thanks, rejections, flow };
    if (reminders.sent || surveys.sent) {
      const ids = (
        await withService((c) =>
          c.query<{ id: string }>(
            "select id from message_log where template in ('event_reminder', 'event_survey') and channel = 'email' and status = 'pending' and created_at >= $1 order by created_at limit 25",
            [since],
          ),
        )
      ).rows.map((r) => r.id);
      if (ids.length) await flushOutbox(ids, 20_000);
    }
    console.log(JSON.stringify({ severity: "INFO", message: "cron reminders", ...result }));
    return Response.json(result, { headers: noStore });
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "cron reminders failed", error: e instanceof Error ? e.message : String(e) }));
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}
