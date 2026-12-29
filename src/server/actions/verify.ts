"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { ConfirmVerifySchema, StartVerifySchema } from "@/lib/schemas/verify";
import { formInput } from "@/lib/schemas/shared";
import { requireMember } from "@/lib/session";
import { verifyChannels } from "@/server/notify/providers/select";
import { cancelPhoneVerification, confirmPhoneVerification, phoneVerifiedByOther, startPhoneVerification } from "@/server/notify/verify";

// Phone verification actions (docs/plans/M5.md section 2 "Server actions", decision 9; spec 6.2, A3), ported from
// H/06-source-code/src/app/actions.ts lines 406 to 455. The reference keeps the pending number and the simulated code in
// cookies; ours live server side (B's verify.ts: rate limits, attempts cap, nonce). Forms use useActionState and get back
// what the member typed when the server refuses (lesson f); each rendered start form carries a nonce (lesson a).

export type PhoneVerifyState = {
  error?: "invalid" | "taken" | "rate" | "failed" | "bad" | "expired" | "locked";
  /** The number (start) or code (confirm) as typed, so a refused submit keeps it. */
  phone?: string;
  code?: string;
  channel?: "sms" | "whatsapp";
  /** Refused submits so far: the form remounts with the returned values (key). */
  n?: number;
};

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));
const page = (l: Locale) => `/${l}/app/account/notifications`;
const ChannelField = z.enum(["sms", "whatsapp"]).catch("whatsapp");

/** Sends a code (SMS or WhatsApp, or simulated) and opens the code step: /<l>/app/account/notifications?verify=code. */
export async function startPhoneVerify(prev: PhoneVerifyState, f: FormData): Promise<PhoneVerifyState> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const raw = formInput(f);
  const phone = (raw.phone ?? "").slice(0, 64);
  // Only a channel the code can go out on (a form rendered before a channel was switched off may still send it).
  const offered = verifyChannels();
  const picked = ChannelField.parse(raw.channel);
  const channel = offered.includes(picked) ? picked : offered[0];
  const n = (prev.n ?? 0) + 1;
  const parsed = StartVerifySchema.safeParse({ ...raw, channel, locale });
  if (!parsed.success) {
    const phoneBad = parsed.error.issues.some((i) => i.path[0] === "phone");
    return { error: phoneBad ? "invalid" : "failed", phone, channel, n };
  }
  if (await phoneVerifiedByOther(v.id, parsed.data.phone).catch(() => false)) return { error: "taken", phone, channel, n };
  const r = await startPhoneVerification(v.id, parsed.data.phone, parsed.data.channel, parsed.data.nonce);
  if (!r.ok) return { error: r.error, phone, channel, n };
  revalidatePath(page(locale));
  redirect(`${page(locale)}?verify=code`);
}

/** Checks the code. Done: ?verify=done. A wrong code stays on the code step with the code kept. Locked or expired: the
 *  open verification is closed and the page shows the start form with the notice (?verify=locked|expired). */
export async function confirmPhoneVerify(prev: PhoneVerifyState, f: FormData): Promise<PhoneVerifyState> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const code = String(f.get("code") ?? "").slice(0, 32);
  const n = (prev.n ?? 0) + 1;
  const parsed = ConfirmVerifySchema.safeParse({ code });
  if (!parsed.success) return { error: "bad", code, n };
  const r = await confirmPhoneVerification(v.id, parsed.data.code);
  if (r === "bad") return { error: "bad", code, n };
  if (r === "done") {
    revalidatePath("/", "layout");
    redirect(`${page(locale)}?verify=done`);
  }
  await cancelPhoneVerification(v.id);
  revalidatePath(page(locale));
  redirect(`${page(locale)}?verify=${r === "locked" ? "locked" : "expired"}`);
}

/** Closes the open verification and goes back to the notifications page. */
export async function cancelPhoneVerify(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  await cancelPhoneVerification(v.id);
  revalidatePath(page(locale));
  redirect(page(locale));
}
