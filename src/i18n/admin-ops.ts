import type { Locale } from "./config";
import data from "./messages/admin-ops.json";

/* Admin strings added by the 16 Nov 2026 review (package C): team alerts, confirmations, settings names, page titles. */
export type OpsDict = typeof data.ar;
export const opsDict: Record<Locale, OpsDict> = data;
