// A member's fields of work (PLAN D107, Mostafa 2 Dec 2026: "up to 2 options of a field"; D125, Mostafa 21 Dec 2026:
// "up to 3 fields", in the application and in the profile). The first is `sector`, the optional second and third are
// `sector_2` and `sector_3`; all hold a value of the WORK_SECTOR list (the application also takes a new value). Pure,
// shared by the profile and application actions, the suggestions and the pages.

export const FIELDS_MAX = 3;

type WithFields = { sector?: string | null; sector_2?: string | null; sector_3?: string | null };
const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** The saved values from what the form sent: no blanks, no repeats, and later fields move up to fill a gap. */
export function threeFields(...given: (string | null | undefined)[]): [string | null, string | null, string | null] {
  const out: string[] = [];
  for (const g of given) {
    const v = (g ?? "").trim();
    if (v && !out.some((o) => norm(o) === norm(v)) && out.length < FIELDS_MAX) out.push(v);
  }
  return [out[0] ?? null, out[1] ?? null, out[2] ?? null];
}

/** The two-field form of threeFields (PLAN D107), kept for callers that only know two. */
export function twoFields(first: string | null | undefined, second: string | null | undefined): [string | null, string | null] {
  const [a, b] = threeFields(first, second);
  return [a, b];
}

/** The member's fields, first one first; empty when none is named. */
export function fieldsOf(m: WithFields): string[] {
  return threeFields(m.sector, m.sector_2, m.sector_3).filter((x): x is string => !!x);
}

/** The first field two members share (by any of their fields), or null. */
export function sharedField(a: WithFields, b: WithFields): string | null {
  const mine = fieldsOf(a).map(norm);
  return fieldsOf(b).find((f) => mine.includes(norm(f))) ?? null;
}
