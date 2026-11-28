"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { BroadcastSchema } from "@/lib/schemas/broadcast";
import { formInput } from "@/lib/schemas/shared";
import { requireAdmin } from "@/lib/session";
import { enqueueBroadcast } from "@/server/notify/bulk";

// Admin broadcast (D3 broadcast part, D8; workstream A1, docs/plans/M4.md decision 11), ported from the reference
// app/actions.ts sendBroadcast. The repo inserts the broadcast (status queued), counts the audience and audits
// broadcast.send; enqueueBroadcast then queues each recipient through notify() on the bulk lane. Recipients left over
// when the budget ends are queued by the outbox cron (resumeBulk), so an enqueue failure never loses the broadcast.

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));

/** /<l>/admin/notifications?sent=<n>#broadcast (also for a repeated nonce), or ?error=broadcast#broadcast. */
export async function sendBroadcast(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireAdmin(locale);
  const page = `/${locale}/admin/notifications`;
  const parsed = BroadcastSchema.safeParse(formInput(f));
  if (!parsed.success) redirect(`${page}?error=broadcast#broadcast`);
  // The form's nonce (review A3, D7): a double submit finds the first broadcast and shows the same notice, sending nothing.
  const { id, recipients, duplicate } = await repo.createBroadcast(parsed.data, v.id);
  if (!duplicate) {
    try {
      await enqueueBroadcast(id, 15_000);
    } catch (e) {
      console.error(JSON.stringify({ severity: "ERROR", message: "[broadcast] enqueue failed; the outbox cron resumes it", id, error: String(e) }));
    }
  }
  revalidatePath("/", "layout");
  redirect(`${page}?sent=${recipients}#broadcast`);
}
