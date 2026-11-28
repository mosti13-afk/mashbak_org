import "server-only";
import { DELETION_LATE_DAYS, NO_ATTENTION, type AdminAttention } from "@/lib/admin-attention";
import { unreadCount } from "@/server/notify/inbox";
import { audit } from "./audit";
import { asViewer } from "./db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Counts of what waits on the Admin team (review 16 Nov 2026, ADM-01 to ADM-04), read on every Admin page for the nav
 * badges: one query as the viewer (RLS gives admins every row) plus the WhatsApp unread count (service pool, as the
 * inbox). A failing count never breaks an Admin page: it reads as zero and logs an error.
 */
export async function adminAttention(): Promise<AdminAttention> {
  const [row, unreadWa] = await Promise.all([
    asViewer(async (c) =>
      (
        await c.query<Omit<AdminAttention, "unreadWa">>(
          `select (select count(*) from applications where status = 'pending')::int as pending,
                  (select count(*) from message_log where status = 'failed' and created_at > now() - interval '7 days')::int as "failed7d",
                  (select count(*) from profiles where deletion_requested_at is not null)::int as deletion,
                  (select count(*) from profiles where deletion_requested_at <= now() - make_interval(days => $1))::int as "deletionLate",
                  (select count(*) from profiles where status = 'active' and mentor_requested_at is not null and not open_to_mentoring)::int as mentors,
                  (select count(*) from contact_messages where replied_at is null and spam_at is null)::int as contact`,
          [DELETION_LATE_DAYS],
        )
      ).rows[0],
    ).catch((e: unknown) => {
      console.error(JSON.stringify({ severity: "ERROR", message: "admin attention counts failed", error: e instanceof Error ? e.message : String(e) }));
      return null;
    }),
    unreadCount().catch(() => 0),
  ]);
  return { ...NO_ATTENTION, ...(row ?? {}), unreadWa };
}

/** Phones of the given members, for the registrations search by phone (ADM-10). Admin pages only (RLS). */
export async function memberPhones(ids: string[]): Promise<Map<string, string>> {
  const list = ids.filter((id) => UUID.test(id));
  if (!list.length) return new Map();
  return asViewer(async (c) =>
    new Map((await c.query<{ id: string; phone: string | null }>("select id, phone from profiles where id = any($1::uuid[]) and phone is not null", [list])).rows
      .map((r) => [r.id, r.phone ?? ""] as const)),
  );
}

/** How long a check-in can be undone from the registrations list (ADM-10). */
export const UNDO_CHECKIN_MS = 2 * 60_000;

/**
 * Undo a check-in made by mistake (ADM-10): only within two minutes of it, only a seat that was checked in (the ticket
 * goes back to "registered"). Audited as `event.checkin` with `undo: true`. Returns false when nothing was undone
 * (too late, already undone, or not this event).
 */
export async function undoCheckin(eventId: string, registrationId: string): Promise<boolean> {
  if (!UUID.test(eventId) || !UUID.test(registrationId)) return false;
  return asViewer(async (c) => {
    const n = (
      await c.query(
        `update registrations set checked_in_at = null, status = 'registered'
          where id = $1 and event_id = $2 and status = 'attended' and checked_in_at > now() - make_interval(secs => $3)`,
        [registrationId, eventId, UNDO_CHECKIN_MS / 1000],
      )
    ).rowCount ?? 0;
    if (n) await audit(c, "event.checkin", { event: eventId, registration: registrationId, undo: true });
    return n > 0;
  });
}
