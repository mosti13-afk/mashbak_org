// Jobs Mashbak does not list, whatever the company (Mostafa, 13 Nov 2026, after the UX review, item 23): sales and other
// roles for the defense sector, and warehouse and shift work, which is not what a community of mid-level and senior
// professionals looks for. The company stays; only these jobs are left out of the import. db/migrations/0011 closes
// the ones already imported. Production-line work (machine operator, production worker) joined the list on 13 Nov 2026,
// when companies outside high-tech with factories in Israel were added.

const DEFENSE = /\b(defen[cs]e|military|weapons?|munitions?)\b|\u05d1\u05d9\u05d8\u05d7\u05d5\u05e0\u05d9|\u05e6\u05d1\u05d0\u05d9/i;
const WAREHOUSE = /\b(warehouse|picker|pickers|packer|packers|courier|couriers|shift supervisor|forklift|machine operator|production operator|production worker)\b|\u05de\u05e4\u05e2\u05d9\u05dc.{0,4}\u05de\u05db\u05d5\u05e0|\u05e2\u05d5\u05d1\u05d3.{0,4}\u05d9\u05d9\u05e6\u05d5\u05e8|\u05de\u05dc\u05e7\u05d8|\u05de\u05e9\u05de\u05e8\u05ea|\u05de\u05d7\u05e1\u05e0\u05d0|\u05e9\u05dc\u05d9\u05d7\u05d9\u05dd/i;

/** True when the job title names a defense-sector role or warehouse or shift work. */
export function isExcludedJob(title: string | null | undefined): boolean {
  const t = title ?? "";
  return DEFENSE.test(t) || WAREHOUSE.test(t);
}
