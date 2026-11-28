import { z } from "zod";
import type { L10n } from "@/i18n/config";
import type { Faq, MemberReview, Program, TemplateOverride } from "@/lib/types";
import { TEMPLATE_KEYS, type TemplateKey } from "@/server/notify/templates";

// Admin form schemas (docs/plans/M2.md section 2). Each parses the FormData fields of the matching reference action
// (H/06-source-code/src/app/actions.ts) after formObject(); the output is the shape the repo takes.
// Phase A writes them; A3 owns them afterwards (A2 imports ReviewApplicationSchema read-only).

/** FormData to a plain object of its string fields (files and Next's $ACTION_ keys are dropped by the schemas). */
export function formObject(f: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (typeof v === "string" && !Object.hasOwn(out, k)) out[k] = v;
  return out;
}

const LANGS = ["ar", "en", "he"] as const;
const text = (max: number) => z.string().trim().max(max).default("");
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
/** Checkbox: present ("on", "true" or "1") is true, absent is false. */
const checkbox = z.string().optional().transform((v) => v === "on" || v === "true" || v === "1");
const uuid = z.uuid();
const optUuid = z.union([z.literal(""), z.uuid()]).optional().transform((v) => v || "");
const optInt = (min: number, max: number) =>
  z.string().trim().optional().transform((v) => (v ? Number(v) : null)).pipe(z.number().int().min(min).max(max).nullable());
const sortOrder = z.string().trim().optional().transform((v) => (v ? Number(v) : 0)).pipe(z.number().int().min(-100000).max(100000));
/** A site path ("/media/...") or an https URL; empty is null. */
const mediaUrl = z.string().trim().max(500).optional().transform((v) => v || null)
  .refine((v) => v === null || v.startsWith("/") || v.startsWith("https://"), "url");
const lang = z.enum(LANGS);
const templateKey = z.enum(TEMPLATE_KEYS as [TemplateKey, ...TemplateKey[]]);

/** `${base}_ar`, `${base}_en`, `${base}_he` fields; Arabic required when `arRequired`. */
function l10nShape<B extends string>(base: B, max: number, arRequired: boolean) {
  return {
    [`${base}_ar`]: arRequired ? z.string().trim().min(1).max(max) : text(max),
    [`${base}_en`]: text(max),
    [`${base}_he`]: text(max),
  } as unknown as Record<`${B}_${(typeof LANGS)[number]}`, z.ZodType<string, string | undefined>>;
}
const pickL10n = (o: Record<string, unknown>, base: string): L10n => ({ ar: String(o[`${base}_ar`] ?? ""), en: String(o[`${base}_en`] ?? ""), he: String(o[`${base}_he`] ?? "") });
/** Only the filled languages (an empty template field means "use the default"). */
const filledL10n = (l: L10n): L10n => Object.fromEntries(Object.entries(l).filter(([, v]) => v)) as L10n;
const hasAny = (l: L10n) => !!(l.ar || l.en || l.he);

// ---------- applications (D2) ----------
export const ReviewApplicationSchema = z.object({
  id: uuid,
  status: z.enum(["approved", "rejected", "pending"]),
  note: optText(2000),
  reject_reason: optText(1000),
  silent: checkbox,
  redirect: z.string().trim().optional().transform((v) => (v && v.startsWith("/") && !v.startsWith("//") ? v : undefined)),
});

// ---------- members (D3) ----------
export const MemberUpdateSchema = z.object({
  id: uuid,
  role: z.enum(["admin", "member"]).optional(),
  status: z.enum(["active", "suspended"]).optional(),
  mentor: z.enum(["approve", "decline", "remove"]).optional(),
});

// ---------- programs (D7) ----------
export const ProgramSchema = z
  .object({
    id: optUuid,
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,60}$/),
    ...l10nShape("title", 300, true),
    ...l10nShape("summary", 300, true),
    ...l10nShape("body", 5000, true),
    ...l10nShape("benefit0", 200, false), ...l10nShape("benefit1", 200, false), ...l10nShape("benefit2", 200, false),
    ...l10nShape("benefit3", 200, false), ...l10nShape("benefit4", 200, false),
    ...l10nShape("aud0", 200, false), ...l10nShape("aud1", 200, false), ...l10nShape("aud2", 200, false),
    ...l10nShape("aud3", 200, false), ...l10nShape("aud4", 200, false),
    sessions_count: optInt(0, 200),
    duration_months: optInt(0, 200),
    image_url: mediaUrl,
    icon_url: mediaUrl,
    color: z.string().trim().optional().transform((v) => v || "#117286").pipe(z.string().regex(/^#[0-9a-fA-F]{6}$/)),
    icon: z.string().trim().max(40).optional().transform((v) => v || "network"),
    sort_order: sortOrder,
    is_active: checkbox,
    is_group: checkbox,
    group_closed: checkbox,
  })
  .transform((o): Program => ({
    id: o.id, slug: o.slug, title: pickL10n(o, "title"), summary: pickL10n(o, "summary"), body: pickL10n(o, "body"),
    benefits: [0, 1, 2, 3, 4].map((i) => pickL10n(o, `benefit${i}`)).filter(hasAny),
    target_audience: [0, 1, 2, 3, 4].map((i) => pickL10n(o, `aud${i}`)).filter(hasAny),
    sessions_count: o.sessions_count, duration_months: o.duration_months, image_url: o.image_url, icon_url: o.icon_url,
    color: o.color, icon: o.icon, sort_order: o.sort_order, is_active: o.is_active,
    // The group flags were dropped here until 13 Nov 2026, so saving a program in Admin turned its group off
    is_group: o.is_group, group_closed: o.group_closed,
  }));

// ---------- FAQs (D7) ----------
export const FaqSchema = z
  .object({ id: optUuid, ...l10nShape("question", 300, true), ...l10nShape("answer", 3000, true), sort_order: sortOrder, is_active: checkbox })
  .transform((o): Faq => ({ id: o.id, question: pickL10n(o, "question"), answer: pickL10n(o, "answer"), sort_order: o.sort_order, is_active: o.is_active }));

// ---------- testimonials (D7) ----------
export const ReviewSchema = z
  .object({
    id: optUuid,
    ...l10nShape("name", 120, true),
    ...l10nShape("role", 120, true),
    ...l10nShape("quote", 1000, true),
    ...l10nShape("headline", 90, false),
    organization: optText(120),
    photo_url: mediaUrl,
    sort_order: sortOrder,
    is_active: checkbox,
  })
  .transform((o): MemberReview => ({
    id: o.id, name: pickL10n(o, "name"), role_title: pickL10n(o, "role"), organization: o.organization, photo_url: o.photo_url,
    headline: pickL10n(o, "headline"), quote: pickL10n(o, "quote"), sort_order: o.sort_order, is_active: o.is_active, created_at: "",
  }));

// ---------- dropdown lists (D10) ----------
export const DropdownSchema = z
  .object({
    id: z.string().trim().optional().transform((v) => (v ? Number(v) : null)).pipe(z.number().int().positive().nullable()),
    type: z.string().trim().regex(/^[A-Z_]{2,40}$/),
    key: z.string().trim().max(120).default(""),
    keys: z.string().default(""),
    ...l10nShape("label", 120, false),
    sort_order: sortOrder,
    is_active: checkbox,
  })
  .transform((o) => ({
    id: o.id, type: o.type, label: pickL10n(o, "label"), sort_order: o.sort_order, is_active: o.is_active,
    /** One key when editing (id set), else one per line of `keys` (or the single `key`). */
    keys: o.id || !o.keys.trim() ? [o.key].filter(Boolean) : o.keys.split("\n").map((k) => k.trim()).filter(Boolean),
  }))
  .refine((o) => o.keys.length > 0 && o.keys.length <= 500 && o.keys.every((k) => k.length <= 120), { path: ["keys"], message: "keys" });

// ---------- notification templates (D8 email part) ----------
export const TemplateOverrideSchema = z
  .object({
    key: templateKey,
    ...l10nShape("subject", 200, false),
    ...l10nShape("body", 5000, false),
    wa_name: z.string().trim().regex(/^[a-z0-9_]{0,60}$/).default(""),
    wa_lang: z.enum(["ar", "en", "he", ""]).default(""),
    email_enabled: checkbox,
    whatsapp_enabled: checkbox,
  })
  .transform((o): TemplateOverride => ({
    key: o.key, subject: filledL10n(pickL10n(o, "subject")), body: filledL10n(pickL10n(o, "body")),
    whatsapp_template: { ...(o.wa_name ? { name: o.wa_name } : {}), ...(o.wa_lang ? { lang: o.wa_lang } : {}) },
    email_enabled: o.email_enabled, whatsapp_enabled: o.whatsapp_enabled,
  }));

// ---------- contact messages (D9) ----------
export const ReplySchema = z.object({ id: uuid, reply: z.string().trim().min(2).max(5000), lang });

export const TestSendSchema = z.object({ template: templateKey, to: z.email().max(254).transform((s) => s.toLowerCase()), lang });

// ---------- site settings (D11) ----------
/** JSON text; A3 then validates the value with the section schema of src/lib/schemas/settings.ts (decision 18). */
export const SettingSchema = z
  .object({ key: z.string().trim().regex(/^[A-Z_]{2,60}$/), value: z.string().max(50_000) })
  .transform((o, ctx) => {
    try {
      return { key: o.key, value: JSON.parse(o.value) as unknown };
    } catch {
      ctx.addIssue({ code: "custom", path: ["value"], message: "json" });
      return z.NEVER;
    }
  });
