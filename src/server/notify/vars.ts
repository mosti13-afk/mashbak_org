import type { Locale } from "@/i18n/config";
import data from "@/i18n/messages/notify-vars.json";

/* Words the member hooks put into templates (docs/plans/M3.md decision 14), moved verbatim from the reference
   lib/notify/hooks.ts: REF_STATUS sentences, the reminder "soon" words and the online label. */
export type NotifyVarsDict = typeof data.ar;
export const notifyVars: Record<Locale, NotifyVarsDict> = data;
