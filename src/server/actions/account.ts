"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { ALWAYS_WHATSAPP, CATEGORIES, optsIn, resolvePrefs, type NotifyPrefs } from "@/lib/notify/prefs";
import { LocaleSchema, PrefsSchema } from "@/lib/schemas/community";
import { formInput } from "@/lib/schemas/shared";
import { PROFILE_BAR_COOKIE } from "@/lib/hints";
import { toE164 } from "@/lib/phone";
import { cvShareAnswer } from "@/lib/cv-share";
import { requireMember } from "@/lib/session";
import { withService } from "@/server/db";
import { smsAllowed } from "@/server/notify";
import { onAccountDeletionRequested } from "@/server/notify/hooks";
import { channelOffered } from "@/server/notify/providers/select";

// Account, language and notification settings, deletion request (workstream A2, docs/plans/M3.md decision 12, A11, A12, Q31).

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));

/** Notification settings (A12, A3). Channels the member cannot use yet keep their stored values: SMS needs smsAllowed
 *  (a verified phone; verified through Twilio when SMS is real), WhatsApp a phone. */
export async function saveNotificationPrefs(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const parsed = PrefsSchema.safeParse(formInput(f));
  // R28: tampered input is a notice, not an error page
  if (!parsed.success) redirect(`/${locale}/app/account/notifications?error=1`);
  const p = parsed.data;
  const stored = resolvePrefs(v.notify_prefs);
  // M5 decision 9: verified, and through Twilio once SMS is real. A channel not offered (production before it is
  // connected, channelOffered) is not on the page, so its stored values are kept rather than read as "off".
  const smsOk = channelOffered("sms") && smsAllowed({ phone: v.phone ?? null, phone_verified_at: v.phone_verified_at ?? null, phone_verified_via: v.phone_verified_via ?? null });
  const waOk = channelOffered("whatsapp") && !!v.phone;
  const prefs: NotifyPrefs = Object.fromEntries(
    CATEGORIES.map((c) => [c, {
      email: p.notify_prefs[c]?.email ?? false,
      whatsapp: ALWAYS_WHATSAPP.includes(c) || (waOk ? (p.notify_prefs[c]?.whatsapp ?? false) : stored[c].whatsapp),
      sms: smsOk ? (p.notify_prefs[c]?.sms ?? false) : stored[c].sms,
    }]),
  );
  await repo.updateProfile(v.id, {
    notify_email: p.notify_email,
    // Always on with a phone (PLAN D91): no switch; after a STOP reply only the "turn back on" button sets it again
    notify_whatsapp: waOk ? v.notify_whatsapp !== false || f.get("wa_on") === "1" : v.notify_whatsapp !== false,
    notify_sms: smsOk ? p.notify_sms : !!v.notify_sms,
    notify_prefs: prefs,
  });
  // PLAN D120: an optional message switched on is a new consent, kept with its time (server-only column)
  if (optsIn(v.notify_prefs, prefs)) await withService((c) => c.query("update profiles set news_consent_at = now() where id = $1", [v.id]));
  // WhatsApp turned back on: the member's own earlier opt-out no longer blocks pasted-list sends (PLAN D87)
  const e164 = waOk && v.notify_whatsapp === false && f.get("wa_on") === "1" ? toE164(v.phone ?? "") : null;
  if (e164) await withService((c) => c.query("delete from wa_optouts where phone = $1", [e164]));
  revalidatePath("/", "layout");
  redirect(`/${locale}/app/account/notifications?saved=1`);
}

/** Home's one-time question (PLAN D90, Mostafa 17 Nov 2026: "ask once in the app"): community news on WhatsApp, yes or
 *  no. Yes turns on the news category for WhatsApp, nothing else; either answer records the time so it is not asked
 *  again. Only when the member could get it there (WhatsApp offered, a phone, WhatsApp on). */
export async function answerNewsWhatsApp(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const yes = f.get("answer") === "yes";
  const canWa = channelOffered("whatsapp") && !!v.phone && v.notify_whatsapp !== false;
  const prefs = resolvePrefs(v.notify_prefs);
  if (yes && canWa) prefs.news.whatsapp = true;
  await withService((c) => c.query(
    // PLAN D120: a yes that turns news on is a consent, kept with its time
    `update profiles set news_wa_asked_at = coalesce(news_wa_asked_at, now()), notify_prefs = case when $2 then $3::jsonb else notify_prefs end,
            news_consent_at = case when $2 and $4 then now() else news_consent_at end where id = $1`,
    [v.id, yes && canWa, JSON.stringify(prefs), optsIn(v.notify_prefs, prefs)],
  ));
  revalidatePath("/", "layout");
  redirect(`/${locale}/app?newsWa=${yes && canWa ? "yes" : "no"}`);
}

/** Home's one-time question about the CV (PLAN D118, Mostafa 7 Dec 2026: "ask them once"): may the Mashbak team pass
 *  the CV to a partner company or an employer, for a specific job. Recorded once with its time; a later change is made
 *  on the profile's CV part, never here (an old card sent again does not overwrite it). */
export async function answerCvShare(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const yes = cvShareAnswer(f.get("answer"));
  if (yes === null) redirect(`/${locale}/app`);
  const r = await withService((c) => c.query("update profiles set cv_share = $2, cv_share_at = now() where id = $1 and cv_share is null", [v.id, yes]));
  revalidatePath("/", "layout");
  // Already answered (the card sent again from an old tab): nothing changed, so no "Done" notice either
  redirect(r.rowCount ? `/${locale}/app?cvShare=${yes ? "yes" : "no"}` : `/${locale}/app`);
}

/** Home's profile bar put away for two weeks (PLAN D111, Mostafa 2 Dec 2026: a slimmer home page). A cookie on this
 *  device, nothing saved on the profile: the bar returns by itself, and the Profile page always shows it. */
export async function hideProfileBar(f: FormData): Promise<void> {
  const locale = loc(f);
  await requireMember(locale);
  (await cookies()).set(PROFILE_BAR_COOKIE, "1", { maxAge: 14 * 24 * 60 * 60, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  redirect(`/${locale}/app`);
}

/** Account language rows: saves profiles.locale (notifications follow it) and opens the same page in the new locale. */
export async function setMemberLocale(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const parsed = LocaleSchema.safeParse(formInput(f));
  if (!parsed.success) redirect(`/${locale}/app/account`);
  const { to, path } = parsed.data;
  if (to !== v.locale) await repo.updateProfile(v.id, { locale: to });
  revalidatePath("/", "layout");
  redirect(`/${to}${path}`);
}

/** Q31: request account deletion (the team completes it within 30 days). */
export async function requestAccountDeletion(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  await repo.setDeletionRequest(v.id, true);
  // One email per request: a second press while a request is open sends nothing (D97), and two presses at once send one
  // (the once key is the request's own time, read back after the write)
  if (!v.deletion_requested_at) await onAccountDeletionRequested(v.id);
  revalidatePath("/", "layout");
  redirect(`/${locale}/app/account/settings?deletion=requested`);
}

export async function cancelAccountDeletion(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  await repo.setDeletionRequest(v.id, false);
  revalidatePath("/", "layout");
  redirect(`/${locale}/app/account/settings?deletion=cancelled`);
}
