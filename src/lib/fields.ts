// A member's fields of work (PLAN D107, Mostafa 2 Dec 2026: "up to 2 options of a field"). The first is `sector`, the
// optional second is `sector_2`; both hold a value of the WORK_SECTOR list. Pure, shared by the profile action, the
// suggestions and the pages.

type WithFields = { sector?: string | null; sector_2?: string | null };
const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** The two saved values from what the form sent: no blanks, no repeat, and a lone second field becomes the first. */
export function twoFields(first: string | null | undefined, second: string | null | undefined): [string | null, string | null] {
  const a = (first ?? "").trim() || null;
  const b = (second ?? "").trim() || null;
  if (!a) return [b, null];
  return [a, b && norm(b) !== norm(a) ? b : null];
}

/** The member's fields, first one first; empty when none is named. */
export function fieldsOf(m: WithFields): string[] {
  const [a, b] = twoFields(m.sector, m.sector_2);
  return [a, b].filter((x): x is string => !!x);
}

/** The first field two members share (by either of their fields), or null. */
export function sharedField(a: WithFields, b: WithFields): string | null {
  const mine = fieldsOf(a).map(norm);
  return fieldsOf(b).find((f) => mine.includes(norm(f))) ?? null;
}
