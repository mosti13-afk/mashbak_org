import type { Locale } from "./config";
import data from "./messages/admin.json";

/* Admin copy that is not in app-dictionary.json (docs/plans/M2.md decision 12): strings the reference keeps inline in
   admin/*.tsx, moved verbatim, plus the new M2 admin strings (analytics, audit log, Microsoft 365 email hint). */
export type AdminDict = typeof data.ar;
export const adminDict: Record<Locale, AdminDict> = data;
export const fmtA = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
