// "Who's coming" (PLAN D124, Mostafa 14 Dec 2026): pure rules shared by the event page, the list page and Home.
// The database decides who is listed (event_going, migration 0055); these rules only order and summarise.

/** The card shows from the 3rd registration: with one or two it reads as empty and works against the event. */
export const GOING_MIN = 3;
/** Faces on the card. */
export const GOING_FACES = 5;

export interface GoingPerson {
  id: string;
  sector?: string | null;
  connection?: { status?: string | null } | null;
}

/** The people the viewer knows first (an accepted connection), then people from the viewer's field, then the newest
 *  registrations (the order the database returns). The viewer is left out. */
export function orderGoing<P extends GoingPerson>(people: P[], viewer: { id: string; sector?: string | null }): P[] {
  const field = (viewer.sector ?? "").trim().toLowerCase();
  const rank = (p: P) => (p.connection?.status === "accepted" ? 0 : field && (p.sector ?? "").trim().toLowerCase() === field ? 1 : 2);
  return people
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.id !== viewer.id)
    .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
    .map(({ p }) => p);
}

export interface GoingSummary<P> {
  /** Up to GOING_FACES people for the faces, in orderGoing order. */
  faces: P[];
  /** The "+N" after the faces: registrations not shown as a face (hidden names included). */
  more: number;
  /** Up to two people named on the second line. */
  named: P[];
  /** How many of the listed people share the viewer's field. */
  sameField: number;
  /** Whether the card shows at all. */
  show: boolean;
}

/** total is the event's registered count (hidden names included); people is event_going, already visible-only.
 *  viewerCounted: the viewer holds a seat, so one of total is the viewer (listed or hidden) and is not a "+N". */
export function goingSummary<P extends GoingPerson>(people: P[], total: number, viewer: { id: string; sector?: string | null },
  viewerCounted = people.some((p) => p.id === viewer.id)): GoingSummary<P> {
  const ordered = orderGoing(people, viewer);
  const faces = ordered.slice(0, GOING_FACES);
  const field = (viewer.sector ?? "").trim().toLowerCase();
  const sameField = field ? ordered.filter((p) => (p.sector ?? "").trim().toLowerCase() === field).length : 0;
  const mine = viewerCounted ? 1 : 0;
  return {
    faces,
    more: Math.max(0, total - mine - faces.length),
    named: ordered.slice(0, 2),
    sameField,
    show: total >= GOING_MIN,
  };
}

/** "A and B" in the page's language (Arabic joins with "و" written onto the next name). */
export function joinNames(names: string[], and: string): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")}${and}${names[names.length - 1]}`;
}
