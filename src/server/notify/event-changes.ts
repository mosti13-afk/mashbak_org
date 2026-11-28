import "server-only";
import { withService } from "@/server/db";
import { changeOnceKey, changeWindow, eventChangeKind, type EventChange, type EventSnapshot } from "./event-change-rules";
import { eventRow, eventVars } from "./hooks";
import { notify, RECIPIENT_COLUMNS, recipientFromRow, type RecipientRow } from "./index";
import { notifyVars } from "./vars";

// An admin cancels an event or moves its time or place (review 16 Nov 2026, BUG-05 and ADM-08): every member who holds
// a seat or waits for one hears about it once, by email (and SMS where they chose it) and in the app, in their own
// language: event_cancelled or event_changed, category events, never counted in the weekly cap. The Google Calendar
// update (D85) only reaches members whose calendar took the invite, so this is the notice that always arrives. The
// rows are deferred: the outbox cron sends them within minutes. Never throws.

const logError = (message: string, e: unknown, extra: Record<string, unknown> = {}) =>
  console.error(JSON.stringify({ severity: "ERROR", message, error: e instanceof Error ? e.message : String(e), ...extra }));

/** The fields a notice depends on, read before the admin's save (saveEvent) and again after it. */
export async function eventSnapshot(id: string): Promise<EventSnapshot | null> {
  try {
    return (await withService((c) => c.query<EventSnapshot>(
      "select id, status::text as status, starts_at, location, is_online, online_url from events where id = $1", [id],
    ))).rows[0] ?? null;
  } catch (e) {
    logError("eventSnapshot failed", e, { event: id });
    return null;
  }
}

/**
 * After an admin saved an event: compares it with `before` and sends event_cancelled (status became cancelled) or
 * event_changed (start or place changed) to registered and waitlisted active members. tellChange false: the admin
 * chose not to tell members about a change of time or place (a cancellation is always told).
 */
export async function onEventSaved(before: EventSnapshot | null, o: { tellChange?: boolean; now?: Date } = {}): Promise<{ kind: EventChange | null; queued: number }> {
  try {
    if (!before) return { kind: null, queued: 0 };
    const after = await eventSnapshot(before.id);
    const kind = eventChangeKind(before, after, o.now ?? new Date());
    if (!kind || !after || (kind === "changed" && o.tellChange === false)) return { kind: null, queued: 0 };
    const ev = await eventRow(after.id);
    if (!ev) return { kind: null, queued: 0 };
    const members = (await withService((c) => c.query<RecipientRow & { reg_status: "registered" | "waitlist" }>(
      `select ${RECIPIENT_COLUMNS}, r.status::text as reg_status from registrations r join profiles p on p.id = r.member_id
        where r.event_id = $1 and r.status in ('registered', 'waitlist') and p.status = 'active' order by r.created_at`,
      [after.id],
    ))).rows;
    let queued = 0;
    const window = changeWindow(o.now ?? new Date());
    for (const m of members) {
      const to = recipientFromRow(m);
      const seat = m.reg_status === "registered";
      const vars = { ...eventVars(ev, to.locale, { joinLink: seat }), seat: notifyVars[to.locale].changed[seat ? "registered" : "waitlist"] };
      const res = await notify(kind === "cancelled" ? "event_cancelled" : "event_changed", to, vars, { once: changeOnceKey(kind, after, m.id, window), defer: true });
      if (res === "queued") queued++;
    }
    console.log(JSON.stringify({ severity: "INFO", message: `event ${kind} notices`, event: after.id, members: members.length, queued }));
    return { kind, queued };
  } catch (e) {
    logError("onEventSaved failed", e, { event: before?.id });
    return { kind: null, queued: 0 };
  }
}
