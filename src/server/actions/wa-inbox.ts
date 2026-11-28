"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultLocale, locales } from "@/i18n/config";
import { requireAdmin } from "@/lib/session";
import { sendReply, type ReplyResult } from "@/server/notify/inbox";

// WhatsApp inbox (PLAN D83): the admin's free-text answer in an open conversation (24 hours after the person's last
// message). useActionState shows the result and keeps the text when it was not sent.

const LocaleField = z.enum(locales).catch(defaultLocale);
const Phone = z.string().regex(/^\+[0-9]{8,15}$/);
const Text = z.string().trim().min(1).max(4096);

export interface ReplyState { n?: number; result?: ReplyResult | "invalid"; text?: string }

export async function replyAction(prev: ReplyState, f: FormData): Promise<ReplyState> {
  const locale = LocaleField.parse(String(f.get("locale") ?? ""));
  const v = await requireAdmin(locale);
  const n = (prev.n ?? 0) + 1;
  const phone = Phone.safeParse(String(f.get("phone") ?? ""));
  const text = Text.safeParse(String(f.get("text") ?? ""));
  if (!phone.success || !text.success) return { n, result: "invalid", text: String(f.get("text") ?? "").slice(0, 4096) };
  const result = await sendReply(v.id, phone.data, text.data);
  revalidatePath(`/${locale}/admin/notifications`);
  return { n, result, text: result === "sent" || result === "simulated" ? "" : text.data };
}
