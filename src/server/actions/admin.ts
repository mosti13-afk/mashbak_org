"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { groupEmails } from "@/lib/admin-search";
import { repo } from "@/lib/data";
import { displayName } from "@/lib/format";
import {
  DropdownSchema, FaqSchema, MemberUpdateSchema, ProgramSchema, ReplySchema, ReviewSchema, SettingSchema, TemplateOverrideSchema,
  formObject,
} from "@/lib/schemas/admin";
import { validateSetting } from "@/lib/schemas/settings";
import { requireAdmin } from "@/lib/session";
import { TestMessageSchema } from "@/lib/schemas/verify";
import { hit } from "@/server/auth/rate-limit";
import { sendTestMessage as sendChannelTest } from "@/server/notify";
import { sendContactReply, sendTestNotification } from "@/server/notify/hooks";
import { TEMPLATE_KEYS, type TemplateKey } from "@/server/notify/templates";
import { backPath, withFlags } from "./back";

// Admin server actions (docs/plans/M2.md decision 1, task A3.9), ported from H/06-source-code/src/app/actions.ts lines 458 to 683.
// Each one: requireAdmin, zod parse of the FormData, repo call (repo writes audit themselves, decision 10), revalidate, redirect
// with the reference query flags. Broadcast (sendBroadcast) arrives in M4, event, job and company admin in M3.

// ---------- helpers ----------
const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));
const Uuid = z.uuid();
const DropdownId = z.coerce.number().int().positive();
const SettingKey = z.string().trim().regex(/^[A-Z_]{2,60}$/);
const TemplateKeyField = z.enum(TEMPLATE_KEYS as [TemplateKey, ...TemplateKey[]]);
const TypeField = z.string().trim().regex(/^[A-Z_]{2,40}$/).catch("");

/** `back` hidden field: a path inside this locale's admin area (keeps list filters), else the fallback. */
// R15: validated after URL normalisation (src/server/actions/back.ts), so `/ar/admin/../..//evil.com` falls back.
const back = (f: FormData, locale: Locale, fallback: string) => backPath(f, locale, "admin", fallback);
const done = () => revalidatePath("/", "layout");

// ---------- members (D3) ----------
export async function adminUpdateMember(f: FormData) {
  const locale = loc(f);
  const v = await requireAdmin(locale);
  const to = back(f, locale, `/${locale}/admin/members`);
  const r = MemberUpdateSchema.safeParse(formObject(f));
  if (!r.success) redirect(withFlags(to, { error: "1" }));
  // Admins cannot change their own role or status (decision 16; 0002 also guards it in the database)
  if (r.data.id === v.id) redirect(withFlags(to, { error: "self" }));
  const patch: { role?: "admin" | "member"; status?: "active" | "suspended"; open_to_mentoring?: boolean; clearMentorRequest?: boolean } = {};
  if (r.data.role) patch.role = r.data.role;
  if (r.data.status) patch.status = r.data.status;
  // Mentors (Mostafa, 13 Nov 2026): approve or decline a request, or remove the label
  if (r.data.mentor === "approve") Object.assign(patch, { open_to_mentoring: true, clearMentorRequest: true });
  if (r.data.mentor === "decline") patch.clearMentorRequest = true;
  if (r.data.mentor === "remove") patch.open_to_mentoring = false;
  if (!patch.role && !patch.status && !r.data.mentor) redirect(withFlags(to, { error: "1" }));
  await repo.adminUpdateMember(r.data.id, patch);
  done();
  redirect(withFlags(to, { updated: "1" }));
}

// ---------- programs, testimonials, FAQs (D7) ----------
export async function saveProgram(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const r = ProgramSchema.safeParse(formObject(f));
  const b = `/${locale}/admin/programs`;
  if (!r.success) redirect(`${b}?error=1`);
  await repo.upsertProgram(r.data);
  done();
  redirect(`${b}?saved=1`);
}
/** Add a member to a group by email, or remove one (closed groups, 13 Nov 2026). */
export async function adminSetGroupMember(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = z.string().uuid().safeParse(f.get("program_id"));
  const b = `/${locale}/admin/programs`;
  if (!id.success) redirect(b);
  const on = f.get("on") === "1";
  // ADM-20 (16 Nov 2026): several emails at once, one per line (or separated by commas), up to 50; the page says how
  // many were added and which addresses have no active member
  const list = groupEmails(String(f.get("emails") ?? ""));
  if (on && list.length) {
    let added = 0;
    const missing: string[] = [];
    for (const e of list) {
      if ((await repo.adminSetGroupMember(id.data, { email: e }, true)) === "ok") added += 1;
      else missing.push(e);
    }
    done();
    redirect(`${b}/${id.data}?${new URLSearchParams({ added: String(added), ...(missing.length ? { missing: missing.join(",").slice(0, 1500) } : {}) })}`);
  }
  const email = z.string().trim().email().max(254).safeParse(f.get("email"));
  const memberId = z.string().uuid().safeParse(f.get("member_id"));
  const who = memberId.success ? { memberId: memberId.data } : email.success ? { email: email.data } : null;
  const res = who ? await repo.adminSetGroupMember(id.data, who, on) : "not_found";
  done();
  redirect(`${b}/${id.data}?${res === "ok" ? (on ? "added=1" : "removed=1") : "error=1"}`);
}
export async function deleteProgram(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = Uuid.safeParse(f.get("id"));
  const b = `/${locale}/admin/programs`;
  if (!id.success) redirect(`${b}?error=1`);
  await repo.deleteProgram(id.data);
  done();
  redirect(`${b}?deleted=1`);
}
export async function saveReview(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const r = ReviewSchema.safeParse(formObject(f));
  const b = `/${locale}/admin/reviews`;
  if (!r.success) redirect(`${b}?error=1`);
  await repo.upsertReview(r.data);
  done();
  redirect(`${b}?saved=1`);
}
export async function deleteReview(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = Uuid.safeParse(f.get("id"));
  const b = `/${locale}/admin/reviews`;
  if (!id.success) redirect(`${b}?error=1`);
  await repo.deleteReview(id.data);
  done();
  redirect(`${b}?deleted=1`);
}
export async function saveFaq(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const r = FaqSchema.safeParse(formObject(f));
  const b = `/${locale}/admin/faqs`;
  if (!r.success) redirect(`${b}?error=1`);
  await repo.upsertFaq(r.data);
  done();
  redirect(`${b}?saved=1`);
}
export async function deleteFaq(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = Uuid.safeParse(f.get("id"));
  const b = `/${locale}/admin/faqs`;
  if (!id.success) redirect(`${b}?error=1`);
  await repo.deleteFaq(id.data);
  done();
  redirect(`${b}?deleted=1`);
}

// ---------- dropdown lists (D10) ----------
const dropdownsUrl = (locale: Locale, type: string, flag: string) =>
  `/${locale}/admin/dropdowns?${type ? `type=${encodeURIComponent(type)}&` : ""}${flag}=1`;

export async function saveDropdown(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const r = DropdownSchema.safeParse(formObject(f));
  if (!r.success) redirect(dropdownsUrl(locale, TypeField.parse(f.get("type")), "error"));
  const d = r.data;
  if (d.id) {
    await repo.upsertDropdown({ id: d.id, type: d.type, key: d.keys[0], label: d.label, sort_order: d.sort_order, is_active: d.is_active, status: "approved" });
  } else {
    // R18: the repo keeps an existing key's labels, order and active flag; only a pending suggestion is approved
    let order = d.sort_order;
    for (const key of d.keys) await repo.upsertDropdown({ type: d.type, key, label: {}, sort_order: order++, is_active: true, status: "approved" });
  }
  done();
  redirect(dropdownsUrl(locale, d.type, "saved"));
}
export async function approveDropdown(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const type = TypeField.parse(f.get("type"));
  const id = DropdownId.safeParse(f.get("id"));
  const key = z.string().trim().min(1).max(120).safeParse(f.get("key"));
  if (!id.success || !key.success || !type) redirect(dropdownsUrl(locale, type, "error"));
  if (f.get("approve") === "1") await repo.upsertDropdown({ id: id.data, type, key: key.data, is_active: true, status: "approved" });
  else await repo.deleteDropdown(id.data);
  done();
  redirect(dropdownsUrl(locale, type, "saved"));
}
export async function removeDropdown(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const type = TypeField.parse(f.get("type"));
  const id = DropdownId.safeParse(f.get("id"));
  if (!id.success) redirect(dropdownsUrl(locale, type, "error"));
  await repo.deleteDropdown(id.data);
  done();
  redirect(dropdownsUrl(locale, type, "deleted"));
}

// ---------- site settings (D11, decision 18) ----------
/** HERO_FACTS is edited through small inputs (members_ar ... since); every other key as JSON text in `value`. */
function settingForm(f: FormData): Record<string, string> {
  const o = formObject(f);
  if (o.key !== "HERO_FACTS" || "value" in o) return o;
  const l10n = (b: string) => ({ ar: o[`${b}_ar`] ?? "", en: o[`${b}_en`] ?? "", he: o[`${b}_he`] ?? "" });
  return { key: o.key, value: JSON.stringify({ members: l10n("members"), companies: l10n("companies"), since: (o.since ?? "").trim() }) };
}

export async function saveSettingJson(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const b = `/${locale}/admin/settings`;
  const r = SettingSchema.safeParse(settingForm(f));
  if (!r.success) {
    const key = SettingKey.safeParse(f.get("key"));
    if (!key.success) redirect(`${b}?error=1`);
    redirect(`${b}?error=json&key=${key.data}#${key.data}`);
  }
  const { key } = r.data;
  const v = validateSetting(key, r.data.value);
  if (!v.ok) {
    const issues = v.issues.map((i) => `${i.path}: ${i.message}`).join("\n").slice(0, 1500);
    redirect(`${b}?error=invalid&key=${key}&issues=${encodeURIComponent(issues)}#${key}`);
  }
  await repo.saveSettings({ [key]: v.value });
  done();
  redirect(`${b}?saved=1&key=${key}#${key}`);
}
export async function resetSetting(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const b = `/${locale}/admin/settings`;
  const key = SettingKey.safeParse(f.get("key"));
  if (!key.success) redirect(`${b}?error=1`);
  await repo.resetSetting(key.data);
  done();
  redirect(`${b}?saved=1&key=${key.data}#${key.data}`);
}
export async function seedDefaults(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const n = await repo.seedDefaults();
  done();
  redirect(`/${locale}/admin?seeded=${n}`);
}

// ---------- contact messages (D9) ----------
export async function markMessageReplied(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const b = `/${locale}/admin/messages`;
  const id = Uuid.safeParse(f.get("id"));
  if (!id.success) redirect(`${b}?error=1`);
  await repo.markMessageReplied(id.data);
  done();
  redirect(`${b}?marked=1`);
}
/** Spam (D63): this message, or with all=1 every inbox message from the same sender name. */
export async function markMessageSpam(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const b = `/${locale}/admin/messages`;
  const id = Uuid.safeParse(f.get("id"));
  if (!id.success) redirect(`${b}?error=1`);
  const n = await repo.markMessageSpam(id.data, f.get("all") === "1");
  done();
  redirect(`${b}?spam=${n}`);
}
export async function unmarkMessageSpam(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const b = `/${locale}/admin/messages?box=spam`;
  const id = Uuid.safeParse(f.get("id"));
  if (!id.success) redirect(`${b}&error=1`);
  await repo.unmarkMessageSpam(id.data);
  done();
  redirect(`${b}&restored=1`);
}
export async function deleteSpamMessages(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const n = await repo.deleteSpamMessages();
  done();
  redirect(`/${locale}/admin/messages?box=spam&deleted=${n}`);
}
export async function replyToMessage(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const b = `/${locale}/admin/messages`;
  const r = ReplySchema.safeParse(formObject(f));
  if (!r.success) redirect(`${b}?error=1`);
  const m = await repo.getMessage(r.data.id); // E1: one row, not the whole inbox
  if (!m) redirect(`${b}?error=1`);
  await sendContactReply(m, r.data.reply, r.data.lang); // never throws (notify contract)
  await repo.markMessageReplied(m.id);
  await repo.audit("message.reply", { id: m.id });
  done();
  redirect(`${b}?replied=1`);
}

// ---------- email notifications (D8 email part) ----------
export async function saveNotificationTemplate(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const b = `/${locale}/admin/notifications?tab=templates`;
  const r = TemplateOverrideSchema.safeParse(formObject(f));
  if (!r.success) {
    const key = TemplateKeyField.safeParse(f.get("key"));
    redirect(`${b}&error=1${key.success ? `#${key.data}` : ""}`);
  }
  await repo.saveTemplateOverride(r.data);
  redirect(`${b}&saved=1#${r.data.key}`);
}
export async function resetNotificationTemplate(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const b = `/${locale}/admin/notifications?tab=templates`;
  const key = TemplateKeyField.safeParse(f.get("key"));
  if (!key.success) redirect(`${b}&error=1`);
  await repo.deleteTemplateOverride(key.data);
  redirect(`${b}&reset=1#${key.data}`);
}

// M5 (docs/plans/M5.md section 2 "Server actions", decision 18; D3, CL-15): test send on every channel, from
// TestSendForm through useActionState (lesson f: a refused send returns what the admin typed). WhatsApp and SMS go through
// B's sendTestMessage (message_log row, inline send, nonce, 10 per admin per hour). Email keeps M4's template preview
// (sendTestNotification with the chosen template and language), guarded by the form nonce (lesson a). Success and a
// repeated nonce redirect to ?tested=1 (a fresh render brings a fresh nonce).
export type TestMessageValues = { channel: string; to: string; template: string; lang: string };
export type TestMessageState = { result?: "sent" | "simulated" | "failed" | "invalid" | "duplicate" | "rate"; values?: TestMessageValues; n?: number };
const NONCE_WINDOW = 30 * 24 * 60 * 60;
export async function sendTestMessage(prev: TestMessageState, f: FormData): Promise<TestMessageState> {
  const locale = loc(f);
  const v = await requireAdmin(locale);
  const b = `/${locale}/admin/notifications`;
  const o = formObject(f);
  const values: TestMessageValues = {
    channel: (o.channel ?? "email").slice(0, 16), to: (o.to ?? "").slice(0, 254), template: (o.template ?? "").slice(0, 60), lang: (o.lang ?? locale).slice(0, 4),
  };
  const n = (prev.n ?? 0) + 1;
  const refuse = (result: NonNullable<TestMessageState["result"]>): TestMessageState => ({ result, values, n });
  const r = TestMessageSchema.safeParse({ channel: o.channel, to: o.channel === "email" ? values.to.trim() || v.email : values.to, nonce: o.nonce });
  if (!r.success) return refuse("invalid");
  const lang = z.enum(locales).catch(locale).parse(values.lang);
  const name = displayName(v, lang);
  let result: NonNullable<TestMessageState["result"]>;
  if (r.data.channel === "email") {
    const template = TemplateKeyField.safeParse(values.template);
    if (!template.success) return refuse("invalid");
    if (!(await hit(`notify-test:nonce:${r.data.nonce}`, 1, NONCE_WINDOW))) redirect(`${b}?tested=1`);
    await sendTestNotification(template.data, r.data.to, lang, name); // never throws
    result = "sent";
  } else {
    result = await sendChannelTest(r.data.channel, r.data.to, lang, name, r.data.nonce, v.id);
  }
  if (result === "sent" || result === "simulated" || result === "failed") {
    await repo.audit("notify.test", { channel: r.data.channel, ...(r.data.channel === "email" ? { template: values.template } : {}) });
  }
  if (result === "sent" || result === "simulated" || result === "duplicate") redirect(`${b}?tested=1`);
  return refuse(result);
}
