"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { toE164 } from "@/lib/phone";
import { requireAdmin } from "@/lib/session";
import { checkCampaign, enqueueCampaign, sendCampaignTest, type CampaignInput, type ParamSpec } from "@/server/notify/campaign";
import { resolveAudience } from "@/server/notify/campaign-audience";
import { audienceCategory, audienceKey, firstName, parseAudience, parseRecipients, type CampaignRecipient } from "@/server/notify/campaign-rules";
import { findTemplate } from "@/server/notify/meta-template-rules";
import { templateCatalog } from "@/server/notify/meta-templates";

// WhatsApp send page (PLAN D79, D86): one form, two buttons (intent "test" sends to the admin's own number, intent
// "send" queues everyone). The template comes from the dropdown of approved Meta templates; the server looks it up
// again, so the number of variables and whether a header image is needed come from Meta, not from the browser. When
// WhatsApp Manager cannot be read, the name and language are typed as before. The audience is a pasted list or members
// (all, an event's people, a group, picked by name). The send needs the confirm box, whose value is the recipient
// count the admin saw, and is refused when the audience now counts differently. Each rendered form carries its own
// nonce, so a double submit sends once.

const LocaleField = z.enum(locales).catch(defaultLocale);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type CampaignError = "template" | "lang" | "image" | "params" | "audience" | "list" | "phone" | "confirm" | "failed";
export interface CampaignValues {
  template: string; lang: string; image: string; list: string; testPhone: string;
  audience: string; picks: string[]; pcount: number; params: { kind: "name" | "text"; text: string }[];
}
export interface CampaignState {
  /** Remount key: grows with every answer, so the form gets a fresh nonce. */
  n?: number;
  values?: CampaignValues;
  error?: CampaignError;
  test?: "sent" | "simulated" | "failed" | "duplicate";
  sent?: { queued: number; simulated: number; duplicate: boolean };
}

const MAX_PARAMS = 10;

function readValues(f: FormData): CampaignValues {
  const str = (k: string, max: number) => String(f.get(k) ?? "").slice(0, max);
  const pcount = Math.max(0, Math.min(MAX_PARAMS, Number.parseInt(str("pcount", 3), 10) || 0));
  return {
    template: str("template", 600).trim(), lang: str("lang", 8).trim(), image: str("image", 300).trim(),
    list: str("list", 200_000), testPhone: str("test_phone", 32).trim(), audience: str("audience", 100),
    picks: f.getAll("picks").map((p) => String(p).slice(0, 40)).slice(0, 500), pcount,
    params: Array.from({ length: MAX_PARAMS }, (_, i) => ({
      kind: str(`p${i + 1}_kind`, 8) === "text" ? "text" as const : "name" as const, text: str(`p${i + 1}_text`, 300),
    })),
  };
}

/** The template, language, variable count and whether an image is needed, from Meta's list or typed by hand. */
async function templateOf(v: CampaignValues): Promise<{ name: string; lang: string; params: number; image: "needed" | "none" | "optional" } | null> {
  const catalog = await templateCatalog();
  if (catalog.source === "none") return { name: v.template, lang: v.lang, params: v.pcount, image: "optional" };
  const [name, lang] = v.template.split("|");
  const t = findTemplate(catalog, name ?? "", lang ?? "");
  return t ? { name: t.name, lang: t.lang, params: t.params, image: t.header === "image" ? "needed" : "none" } : null;
}

async function recipientsOf(v: CampaignValues, lang: string, nameRequired: boolean): Promise<{ rows: CampaignRecipient[]; key: string; cat: "events" | "news" } | null> {
  const a = parseAudience(v.audience, v.picks);
  if (!a) return null;
  if (a.kind === "list") return { rows: parseRecipients(v.list, { nameRequired }).rows, key: "list", cat: "news" };
  return { rows: (await resolveAudience(a, lang)).rows, key: audienceKey(a), cat: audienceCategory(a) };
}

export async function campaignAction(prev: CampaignState, f: FormData): Promise<CampaignState> {
  const locale: Locale = LocaleField.parse(String(f.get("locale") ?? ""));
  const admin = await requireAdmin(locale);
  const values = readValues(f);
  const n = (prev.n ?? 0) + 1;
  const answer = (s: Omit<CampaignState, "n" | "values">): CampaignState => ({ ...s, values, n });
  const nonce = String(f.get("nonce") ?? "").slice(0, 40);
  if (!UUID.test(nonce)) return answer({ error: "failed" });

  try {
    const t = await templateOf(values);
    if (!t) return answer({ error: "template" });
    if (t.image === "needed" && !values.image) return answer({ error: "image" });
    const params: ParamSpec[] = values.params.slice(0, t.params).map((p) => (p.kind === "text" ? { kind: "text", value: p.text.trim() } : { kind: "name" }));
    const input: CampaignInput = { template: t.name, lang: t.lang, image: t.image === "none" ? null : values.image || null, params };
    const check = checkCampaign(input);
    if (check !== "ok") return answer({ error: check });
    const nameRequired = params.some((p) => p.kind === "name");
    const who = await recipientsOf(values, t.lang, nameRequired);

    // A test needs only the template and the admin's number; the first recipient's name is used when there is one
    if (f.get("intent") === "test") {
      const phone = toE164(values.testPhone);
      if (!phone) return answer({ error: "phone" });
      const name = who?.rows[0]?.name || (firstName(admin.full_name_ar ?? admin.full_name_en) || "-");
      return answer({ test: await sendCampaignTest(nonce, input, { phone, name }, admin.id) });
    }

    if (!who) return answer({ error: "audience" });
    if (!who.rows.length) return answer({ error: "list" });
    if (String(f.get("confirm") ?? "") !== String(who.rows.length)) return answer({ error: "confirm" });
    const sent = await enqueueCampaign(nonce, input, who.rows, admin.id, who.key, who.cat);
    revalidatePath(`/${locale}/admin/notifications`);
    // The list and the picks are cleared after a send, so the same people are not queued again by a second click.
    return { sent, values: { ...values, list: "", picks: [] }, n };
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "campaign failed", error: e instanceof Error ? e.message : String(e) }));
    return answer({ error: "failed" });
  }
}

/** How many members an audience reaches, and how many are left out (no phone or WhatsApp off), for the form. */
export async function audienceCountAction(locale: string, audience: string, picks: string[], lang: string): Promise<{ n: number; skipped: number; first: string } | null> {
  await requireAdmin(LocaleField.parse(locale));
  const a = parseAudience(String(audience).slice(0, 100), (Array.isArray(picks) ? picks : []).slice(0, 500).map(String));
  if (!a || a.kind === "list") return null;
  try {
    const r = await resolveAudience(a, /^[a-z]{2,3}(_[A-Z]{2})?$/.test(lang) ? lang : "ar");
    return { n: r.rows.length, skipped: r.skipped, first: r.rows[0]?.name ?? "" };
  } catch {
    return null;
  }
}
