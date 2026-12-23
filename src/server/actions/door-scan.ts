"use server";

import { z } from "zod";
import { defaultLocale, locales } from "@/i18n/config";
import { repo } from "@/lib/data";
import { doorSeat } from "@/lib/data/pg/event-tables";
import { CheckinSchema } from "@/lib/schemas/admin-ops";
import { requireMember } from "@/lib/session";

// The door scanner (PLAN D97; Mostafa, 23 Nov 2026: "it keeps the camera open... I scan one person, I confirm it's him,
// and it opens the camera back"). The scanner stays on one page, so these two actions answer with data instead of a
// redirect. Who may look a ticket up or confirm it is decided where it always was: door_preview() and checkin() admit an
// admin or a door helper of this event (at_door) and nobody else. A helper learns a name, a state and,
// once the guest is checked in, the table number (D127), never more.

const Input = z.object({ locale: z.enum(locales).catch(defaultLocale), eventId: z.string(), raw: z.string().max(600) });

export type ScannedTicket =
  /** `code` is the ticket's own 16 characters, read out of whatever the camera saw (the door link or the bare code) */
  | { kind: "ticket"; code: string; name: string; state: "ready" | "in" | "waitlist"; at: string | null;
      /** Already in: the table, as in ConfirmedTicket (D127) */
      table?: number | null }
  | { kind: "bad" };

export type ConfirmedTicket =
  /** table (PLAN D127): the number, null when no place is free, left out when the event has no tables */
  | { kind: "ok" | "dup"; name: string; table?: number | null; checked?: number; total?: number }
  | { kind: "waitlist"; name: string }
  | { kind: "bad" };

async function ticketOf(input: unknown) {
  const i = Input.safeParse(input);
  if (!i.success) return null;
  await requireMember(i.data.locale); // signed out: a real navigation to sign-in, as for every action
  const t = CheckinSchema.safeParse({ event_id: i.data.eventId, code: i.data.raw });
  return t.success ? t.data : null;
}

/** Not at this event's door (checkin() refuses with 42501): the same answer as an unknown ticket. Any other error is
 *  thrown, so the scanner says "could not check, try again" instead of calling a valid ticket invalid (review of D97). */
const notAtDoor = (e: unknown) => {
  if ((e as { code?: string } | null)?.code === "42501") return null;
  throw e;
};

/** The ticket behind what the camera read: the name to confirm, and whether it is already in or on the waitlist. Someone already
 *  in is answered with their table, given now when they had none; that never checks anyone in (D127). */
export async function scanTicket(input: { locale: string; eventId: string; raw: string }): Promise<ScannedTicket> {
  const t = await ticketOf(input);
  if (!t) return { kind: "bad" };
  const p = await repo.doorPreview(t.event_id, t.code); // null when not at the door or no such ticket
  if (!p) return { kind: "bad" };
  if (p.status === "waitlist") return { kind: "ticket", code: t.code, name: p.name, state: "waitlist", at: null };
  const seat = p.checked_in_at ? await doorSeat(t.event_id, t.code) : { in: false };
  return { kind: "ticket", code: t.code, name: p.name, state: seat.in ? "in" : "ready", at: seat.in ? p.checked_in_at : null, ...("table" in seat && { table: seat.table }) };
}

/**
 * Confirm the ticket (the same checkin() as the page's own button, audited the same way), with the new count. No
 * revalidatePath: nothing on these pages is cached, and a revalidating action re-renders the whole page into its answer
 * at every ticket; the scanner refreshes the page once when it closes. Without a count (the list could not be read) the
 * scanner keeps the one it shows.
 */
export async function confirmTicket(input: { locale: string; eventId: string; raw: string }): Promise<ConfirmedTicket> {
  const t = await ticketOf(input);
  if (!t) return { kind: "bad" };
  const res = await repo.doorCheckin(t.event_id, { code: t.code }).catch(notAtDoor);
  if (!res) return { kind: "bad" };
  if (!res.ok) return res.reason === "waitlist" ? { kind: "waitlist", name: res.name } : { kind: "bad" };
  const list = await repo.doorList(t.event_id).catch(() => null);
  const count = list ? { checked: list.filter((r) => r.checked_in_at).length, total: list.length } : {};
  return { kind: res.already ? "dup" : "ok", name: res.name, ...("table" in res && { table: res.table }), ...count };
}
