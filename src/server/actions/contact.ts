"use server";

import { redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { ContactSchema } from "@/lib/schemas/contact";
import { onContact } from "@/server/notify/hooks";
import { hit } from "@/server/auth/rate-limit";
import { clientIp } from "@/server/request";

// Contact form (P6; docs/plans/M2.md decisions 1 and 8). Redirects: ?ok=1, ?error=1, ?error=rate.

const field = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : undefined;
};

const DAY = 24 * 60 * 60;
const AUTO_REPLY_PER_EMAIL = 2;
const AUTO_REPLY_DAILY = 200;
/** Security review 11 Nov: the admin alert had no overall cap, so a client with many addresses could fill the admins'
 *  inbox and use up the mailbox that also sends sign-in codes. Past the cap the message is still stored. */
const ADMIN_ALERT_DAILY = 200;

export async function submitContact(f: FormData) {
  const raw = field(f, "locale");
  const locale: Locale = isLocale(raw) ? raw : "ar";
  const base = `/${locale}/contact`;
  // Honeypot: bots get the success page and nothing is stored.
  if (field(f, "website")) redirect(`${base}?ok=1`);
  const parsed = ContactSchema.safeParse({
    name: field(f, "name"), email: field(f, "email")?.trim(), phone: field(f, "phone"), subject: field(f, "subject"), message: field(f, "message"),
  });
  if (!parsed.success) redirect(`${base}?error=1`);
  if (!(await hit(`contact:ip:${await clientIp()}`, 5, 60 * 60))) redirect(`${base}?error=rate`);
  const input = { ...parsed.data, locale };
  let spam = false;
  try {
    ({ spam } = await repo.createContactMessage(input));
  } catch (e) {
    // Code and constraint only: the driver error can carry the visitor's name, email and message (review R19).
    const err = e as { code?: string; constraint?: string };
    console.error(JSON.stringify({ severity: "ERROR", message: "createContactMessage failed", code: err?.code ?? null, constraint: err?.constraint ?? null }));
    redirect(`${base}?error=1`);
  }
  // A name the admins marked as spam three times (D63): the message is in the Spam list, and nobody is mailed, neither
  // the address typed in the form (usually someone else's) nor the admins. The sender sees the usual thank you.
  if (spam) redirect(`${base}?ok=1`);
  // The auto-reply goes to an address the visitor typed: at most 2 a day per address and 200 a day in total, so the
  // form cannot be used to mail strangers (review R12). The message is stored and admins are told either way.
  const autoReply =
    (await hit(`contact:email:${input.email.toLowerCase()}`, AUTO_REPLY_PER_EMAIL, DAY)) && (await hit("contact:auto-reply:all", AUTO_REPLY_DAILY, DAY));
  const adminAlert = await hit("contact:alert:all", ADMIN_ALERT_DAILY, DAY).catch(() => true);
  if (!adminAlert) console.error(JSON.stringify({ severity: "ERROR", message: "contact alert day cap reached", cap: ADMIN_ALERT_DAILY }));
  await onContact(input, { autoReply, adminAlert });
  redirect(`${base}?ok=1`);
}
