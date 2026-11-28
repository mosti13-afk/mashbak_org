import type { Connection } from "@/lib/types";
import { jerusalemToday } from "@/lib/schemas/application";

// "You met people at <event>?" (Mostafa, 28 Nov 2026, the Studio's idea "one تشبيك nudge the day after an event"): the
// members who came to the same event already see each other on the event's page for 14 days (D50), but nothing on
// Home invited them to act. One light card on Home shows up to three of them, each with the ordinary تشبيك request,
// from the day after the event (Jerusalem days) until 7 days after it. Who is listed and who may see the list is still
// decided by the database (event_attendees, migration 0012); this file only chooses which of them to show.

export const AFTER_EVENT_DAYS = 7;
export const AFTER_EVENT_PEOPLE = 3;

export interface AfterEventPerson {
  id: string;
  open_to_chats?: boolean | null;
  connection: Connection | null;
}

export interface AfterEventCandidate<P extends AfterEventPerson, E extends { id: string; ends_at: string } = { id: string; ends_at: string }> {
  event: E;
  people: P[];
}

/** Whole Jerusalem days from the day an event ended to today (0 = it ended today). */
export function daysSinceEnd(endsAt: string, now = new Date()): number {
  const end = jerusalemToday(new Date(endsAt));
  const today = jerusalemToday(now);
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${end}T00:00:00Z`)) / 86_400_000);
}

/** A person the viewer can still send a تشبيك request to from the card: open to chats, and no request between the two
 *  that is pending, accepted or was declined (a withdrawn one may be sent again, as on the member's page). */
export function canNudge(p: AfterEventPerson): boolean {
  if (p.open_to_chats === false) return false;
  const s = p.connection?.status;
  return !s || s === "withdrawn";
}

/** The newest event in the window that still has someone to show, with at most three of its people; else null. */
export function pickAfterEvent<P extends AfterEventPerson, E extends { id: string; ends_at: string }>(
  candidates: AfterEventCandidate<P, E>[], now = new Date(),
): AfterEventCandidate<P, E> | null {
  const ordered = [...candidates].sort((a, z) => z.event.ends_at.localeCompare(a.event.ends_at));
  for (const c of ordered) {
    if (Date.parse(c.event.ends_at) > now.getTime()) continue;
    const d = daysSinceEnd(c.event.ends_at, now);
    if (d < 1 || d > AFTER_EVENT_DAYS) continue;
    const people = c.people.filter(canNudge).slice(0, AFTER_EVENT_PEOPLE);
    if (people.length) return { event: c.event, people };
  }
  return null;
}
