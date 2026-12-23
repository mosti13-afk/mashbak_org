import "server-only";
import { isProduction, SITE_URL } from "@/lib/env";
import { withService } from "@/server/db";
import { allowListed } from "@/server/notify/email";
import { calendarConfigured, gcal, readCalendarEvent, type GcalResult } from "./google";
import { calendarAction, calendarDetails, detailsHash, guestList, mergeAttendees, type CalendarAction, type CalendarSource } from "./rules";

// Shared calendar invites (PLAN D85): the outbox cron (every minute) brings each marked event's Google Calendar event
// in line with the database: created when the first seat is taken, guests added and removed, details updated, deleted
// when the event is unpublished, deleted or left without guests. Guests are the members holding a seat (registered or
// checked in), active, with an email; outside production only SEND_ALLOWLIST addresses (staging never invites others).

const log = (severity: "INFO" | "ERROR", message: string, extra: Record<string, unknown> = {}) =>
  (severity === "ERROR" ? console.error : console.log)(JSON.stringify({ severity, message, ...extra }));

interface Row extends CalendarSource { status: string; gcal_event_id: string | null; gcal_hash: string | null; ended: boolean }

async function guestsOf(eventId: string): Promise<{ email: string }[]> {
  const rows = (await withService((c) => c.query<{ email: string }>(
    `select p.email from registrations r join profiles p on p.id = r.member_id
      where r.event_id = $1 and r.status in ('registered', 'attended') and p.status = 'active' and p.email is not null`, [eventId],
  ))).rows;
  return guestList(rows.map((r) => r.email).filter((e) => isProduction || allowListed(e)));
}

/** Changes the calendar event, keeping the answer of every guest already on it. Sends nothing when there is nothing to change. */
async function changeEvent(gcalId: string, guests: { email: string }[], details: object | null): Promise<GcalResult> {
  for (let attempt = 1; ; attempt++) {
    const now = await readCalendarEvent(gcalId);
    if (!now.ok) return now;
    const { attendees, changed } = mergeAttendees(guests, now.attendees);
    if (!details && !changed) return { ok: true, status: 200, id: gcalId };
    const res = await gcal("PATCH", gcalId, { ...details, ...(changed ? { attendees } : {}) }, now.etag);
    // 412: a guest answered between the read and the change, so read again
    if (res.status !== 412 || attempt === 3) return res;
  }
}

/** Syncs one event; returns what it did. Throws on a Google or database error (the caller marks the event again). */
export async function syncEventCalendar(eventId: string): Promise<CalendarAction> {
  const e = (await withService((c) => c.query<Row>(
    `select id, title, description, location, is_online, online_url, starts_at, ends_at, status::text as status, gcal_event_id, gcal_hash,
            ends_at < now() as ended from events where id = $1`, [eventId],
  ))).rows[0];
  if (!e) return "none";
  const guests = await guestsOf(e.id);
  const details = calendarDetails(e, SITE_URL);
  const hash = detailsHash(details);
  const action = calendarAction({ published: e.status === "published", ended: e.ended, guests: guests.length, hasCalendarEvent: !!e.gcal_event_id, detailsChanged: hash !== e.gcal_hash });
  if (action === "none") return action;
  const res = action === "create" ? await gcal("POST", null, { ...details, attendees: guests })
    : action === "update" ? await changeEvent(e.gcal_event_id!, guests, details)
    : action === "guests" ? await changeEvent(e.gcal_event_id!, guests, null)
    : await gcal("DELETE", e.gcal_event_id, null);
  if (!res.ok) {
    // The calendar event was deleted at Google by hand: start again with a new one
    if ((res.status === 404 || res.status === 410) && action !== "create") {
      await withService((c) => c.query("update events set gcal_event_id = null, gcal_hash = null where id = $1", [e.id]));
      throw new Error("calendar event gone, recreating");
    }
    throw new Error(res.error ?? "calendar error");
  }
  await withService((c) => c.query(
    "update events set gcal_event_id = $2, gcal_hash = $3, gcal_error = null where id = $1",
    [e.id, action === "delete" ? null : res.id ?? e.gcal_event_id, action === "delete" ? null : hash],
  ));
  log("INFO", "calendar synced", { event: e.id, action, guests: guests.length });
  return action;
}

/** The outbox cron: cancels calendar events of deleted Mashbak events, then syncs marked events within the budget. */
export async function syncCalendars(budgetMs = 15_000, max = 10): Promise<{ synced: number; failed: number; deleted: number }> {
  const out = { synced: 0, failed: 0, deleted: 0 };
  if (!calendarConfigured()) return out;
  const connected = (await withService((c) => c.query("select 1 from calendar_auth where id = 1 and last_error is null"))).rowCount;
  if (!connected) return out;
  const until = Date.now() + budgetMs;
  const gone = (await withService((c) => c.query<{ gcal_event_id: string }>("select gcal_event_id from calendar_deletions order by created_at limit 5"))).rows;
  for (const g of gone) {
    const r = await gcal("DELETE", g.gcal_event_id, null).catch(() => ({ ok: false }));
    if (r.ok) {
      await withService((c) => c.query("delete from calendar_deletions where gcal_event_id = $1", [g.gcal_event_id]));
      out.deleted++;
    }
  }
  for (let i = 0; i < max && Date.now() < until; i++) {
    // Claim one marked event; a seat taken meanwhile marks it again for the next run
    const id = (await withService((c) => c.query<{ id: string }>(
      `update events set gcal_dirty = false where id = (select id from events where gcal_dirty order by gcal_error is not null, starts_at limit 1 for update skip locked) returning id`,
    ))).rows[0]?.id;
    if (!id) break;
    try {
      await syncEventCalendar(id);
      out.synced++;
    } catch (err) {
      out.failed++;
      const msg = (err instanceof Error ? err.message : String(err)).slice(0, 300);
      await withService((c) => c.query("update events set gcal_dirty = true, gcal_error = $2 where id = $1", [id, msg]));
      log("ERROR", "calendar sync failed", { event: id, error: msg });
      break; // Google or the token is having trouble: try again next minute
    }
  }
  return out;
}
