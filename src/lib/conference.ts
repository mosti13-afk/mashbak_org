import { daysSinceEnd } from "@/lib/after-event";

// «قدّم طلبًا وسجّل للمؤتمر» (the Studio's idea, Mostafa's yes 13 Dec 2026, PLAN D122). Someone who applied from the
// conference card (applications.came_for, migration 0053) sees, once approved, one card at the top of Home that leads
// to the events page to book a seat. Registration itself stays the ordinary members-only one; nothing is sent.

/** The card shows for this many Jerusalem days after the approval. */
export const CONFERENCE_CARD_DAYS = 30;

export interface CameFor { came_for: string | null; approved_at: string | null }

/**
 * The card's button: «حجز مقعد» only when an event is upcoming and the «قريبًا» card is off (the conference is then
 * bookable); while the «قريبًا» card is on, or with nothing scheduled, it names the events page.
 */
export function conferenceCta(comingOn: boolean, upcomingCount: number): "book" | "events" {
  return !comingOn && upcomingCount > 0 ? "book" : "events";
}

/**
 * Whether Home shows the conference card: the member's approved application came from the card, within the last
 * CONFERENCE_CARD_DAYS days, there is something to book (the «قريبًا» card is on or an event is upcoming), and the member
 * has no registration for an upcoming event yet.
 */
export function showConferenceCard(
  me: CameFor | null,
  opts: { comingOn: boolean; upcoming: { my_registration?: { status: string } | null }[] },
  now = new Date(),
): boolean {
  if (!me || me.came_for !== "conference" || !me.approved_at) return false;
  const d = daysSinceEnd(me.approved_at, now);
  if (d < 0 || d > CONFERENCE_CARD_DAYS) return false;
  if (!opts.comingOn && !opts.upcoming.length) return false;
  // a cancelled registration does not count: the member may want to book again
  return !opts.upcoming.some((e) => !!e.my_registration && e.my_registration.status !== "cancelled");
}
