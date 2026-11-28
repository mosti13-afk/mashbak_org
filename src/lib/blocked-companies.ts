// Companies Mashbak does not list (Mostafa, 12 Nov 2026: "remove any company associated with weapons like Elbit").
// Arms makers only, matched on the name, an alias or the website host. The list is short on purpose and can grow:
// dual-use companies (civil aircraft, chips, cloud) are not on it. db/migrations/0010 removes the same companies from
// the database; this file keeps them from coming back through "Add a company", the admin form or a shared job.

const NAMES: RegExp[] = [
  /\belbit\b/i, /إلبيت|البيت سيستمز/, /אלביט/,
  /\brafael advanced\b/i, /רפאל מערכות לחימה/, /رفائيل لأنظمة/,
  /\bisrael aerospace industries\b/i, /\biai\b/i, /התעשייה האווירית/, /الصناعات الجوية الإسرائيلية/,
  /\bimi systems\b/i, /\bisrael military industries\b/i, /תעש מערכות/, /התעשייה הצבאית/,
  /\bisrael weapon industries\b/i, /\biwi\b/i,
  /\blockheed martin\b/i, /\braytheon\b/i, /\bnorthrop grumman\b/i, /\bgeneral dynamics\b/i, /\bbae systems\b/i,
];
const HOSTS = ["elbitsystems.com", "rafael.co.il", "iai.co.il", "imisystems.com", "iwi.net", "lockheedmartin.com", "rtx.com", "raytheon.com", "northropgrumman.com", "gd.com", "baesystems.com"];

const host = (url?: string | null) => {
  if (!url) return "";
  try { return new URL(url.includes("://") ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; }
};

/** True when any of the names or websites belongs to a company Mashbak does not list. */
export function isBlockedCompany(c: { names?: (string | null | undefined)[]; urls?: (string | null | undefined)[] }): boolean {
  const names = (c.names ?? []).filter((s): s is string => !!s && !!s.trim());
  if (names.some((n) => NAMES.some((re) => re.test(n)))) return true;
  return (c.urls ?? []).map(host).some((h) => !!h && HOSTS.some((b) => h === b || h.endsWith(`.${b}`)));
}
