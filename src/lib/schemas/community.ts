import { z } from "zod";
import { CATEGORIES, CHANNELS, type Category, type Channel, type NotifyPrefs } from "@/lib/notify/prefs";
import { checkbox, flag, uuid } from "./shared";

/** Request a 20-minute chat (spec 7.6, decision 3). */
export const ConnectionSchema = z.object({ to: uuid, message: z.string().trim().min(5).max(600) });

export const RespondConnectionSchema = z.object({ id: uuid, accept: flag });
/** «تحدّثتما؟» (D121): the asker's answer about an accepted request. */
export const TalkedSchema = z.object({ id: uuid, yes: flag });

type PrefKey = `${Category}.${Channel}`;
const prefShape = Object.fromEntries(CATEGORIES.flatMap((c) => CHANNELS.map((ch) => [`${c}.${ch}`, checkbox]))) as Record<PrefKey, typeof checkbox>;

/** Notification settings (A12): master switch per channel plus the category by channel grid. */
export const PrefsSchema = z
  .object({ notify_email: checkbox, notify_whatsapp: checkbox, notify_sms: checkbox, ...prefShape })
  .transform((o) => ({
    notify_email: o.notify_email,
    notify_whatsapp: o.notify_whatsapp,
    notify_sms: o.notify_sms,
    notify_prefs: Object.fromEntries(CATEGORIES.map((c) => [c, Object.fromEntries(CHANNELS.map((ch) => [ch, o[`${c}.${ch}`]]))])) as NotifyPrefs,
  }));

/** Account language rows: the new locale and the current member-area path without its locale (same-origin only). */
export const LocaleSchema = z.object({
  to: z.enum(["ar", "en", "he"]),
  path: z.string().trim().max(500).regex(/^\/app(?:[/?#]|$)/).refine((p) => !p.includes("//") && !p.includes("\\")),
});
