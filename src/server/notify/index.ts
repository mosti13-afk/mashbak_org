import "server-only";
import { randomUUID } from "node:crypto";
import { isLocale, locales, type L10n, type Locale } from "@/i18n/config";
import { ADMIN_EMAILS, ADMIN_LOCALE, isProduction, SITE_URL } from "@/lib/env";
import { wants, type NotifyPrefs } from "@/lib/notify/prefs";
import { toE164 } from "@/lib/phone";
import { withService, type Db } from "@/server/db";
import { aiMode } from "@/server/ai/client";
import type { TemplateOverride } from "@/lib/types";
import { emailMode, graphConfigured } from "./email";
import { maskRecipient } from "./mask";
import { deliverById, enqueue, flushOutbox, retryDue as retryOutbox, type OutboxRow } from "./outbox";
import { smsConfigured, smsMode, verifyProvider, whatsappConfigured, whatsappMode } from "./providers/select";
import { smsAllowed } from "./rules";
import { waTemplateFor } from "./whatsapp-templates";
import { templateOverrides } from "./overrides";
import type { DigestData } from "./digest";
import { renderTemplate, type Vars as RenderVars } from "./render";
import { OPTIONAL_TEMPLATES, TEMPLATE_CATEGORY, TEMPLATES, WEEKLY_CAP, type TemplateKey } from "./templates";
import { unsubCategoryOf, unsubscribeUrl, type UnsubCategory } from "./unsubscribe";

// One entry point for every outgoing notification (docs/plans/M2.md decision 11, docs/specs/04-notifications.md).
// notify() renders the template (built-in text from templates.json, admin overrides from notification_templates),
// applies the channel rules, and in one service transaction writes the in-app row (members only) and the
// message_log rows: email as "pending" with subject, text and HTML; WhatsApp (Meta template payload) and SMS (short
// text) as "pending" when the channel's mode for that recipient is real, else "simulated" (docs/plans/M5.md decision 2).
// After commit it sends this call's pending rows within ~3 s (email, then WhatsApp, then SMS); the cron retries the
// rest. Nothing here throws into a user flow. Sign-in codes do not come through here (sendEmail, never stored).

export type Vars = RenderVars;
export interface Recipient {
  memberId?: string | null; email?: string | null; phone?: string | null; name?: string; locale: Locale;
  prefs?: NotifyPrefs | null; emailOk?: boolean; whatsappOk?: boolean; smsOk?: boolean;
}
export type ChannelState = "on" | "allowlist" | "simulated" | "off";

const site = () => SITE_URL.replace(/\/$/, "");
const logError = (message: string, e: unknown, extra: Record<string, unknown> = {}) =>
  console.error(JSON.stringify({ severity: "ERROR", message, error: e instanceof Error ? e.message : String(e), ...extra }));

/**
 * Messages that go by email even to a member who switched email off: a request to delete the account, which may come from
 * someone else using the member's open session (PLAN D98; Mostafa, 23 Nov 2026: "yes" to the deletion email reaching
 * members with email off). Account messages otherwise follow the email switch.
 */
export const ALWAYS_EMAIL: readonly TemplateKey[] = ["account_deletion_requested"];

/** A rendered notification ready to be written: message_log rows and the in-app item (members only). */
export interface PreparedNotification {
  key: TemplateKey; memberId: string | null; rows: OutboxRow[]; inApp: { title: L10n; body: L10n; link: string | null } | null;
}

/**
 * Renders the template and applies the channel rules; null when nothing would be written. Synchronous and pure given
 * the overrides (so it can run inside a caller's transaction, review R4). Throws on an unknown template.
 */
export function prepareNotification(
  key: TemplateKey, to: Recipient, vars: Vars, overrides: Map<string, TemplateOverride>,
  opts: { replyTo?: string; batch?: string | null; ctaPath?: string; digest?: DigestData | null } = {},
): PreparedNotification | null {
  const t = TEMPLATES[key];
  if (!t) throw new Error(`unknown template ${String(key)}`);
  const ov = overrides.get(key) ?? null;
  const locale: Locale = isLocale(to.locale) ? to.locale : "ar";
  const all: Vars = { name: to.name ?? "", ...vars };
  const cat = TEMPLATE_CATEGORY[key];
  const batch = opts.batch?.trim() || null;
  const ctaPath = internalPath(opts.ctaPath);
  const unsub = unsubCategoryOf(key); // bulk templates carry the signed unsubscribe link (docs/plans/M4.md decision 13)
  const unsubscribeUrl = unsub && to.memberId ? unsubscribeLink(to.memberId, unsub, locale) : null;
  // Opens and clicks (PLAN D59): emails to members only, never account messages (codes, application answers).
  const track = to.memberId && cat !== "account" ? randomUUID() : null;
  const r = renderTemplate(key, locale, all, { site: site(), override: ov, ctaPath, unsubscribeUrl, track, digest: opts.digest });
  const rows: OutboxRow[] = [];

  // Channel rules: template enabled for the channel (admin toggle) AND master switch AND (account template OR the
  // member's category choice) AND address present; WhatsApp needs an opted-in phone and an approved Meta template
  // (decision 4), SMS a verified phone (smsOk, from smsAllowed). Phones are stored as E.164.
  const emailOn = ov ? ov.email_enabled : true;
  const phone = to.phone ? toE164(to.phone) : null;
  const waOn = ov ? ov.whatsapp_enabled : !!t.wa;
  const wa = waOn && phone && to.whatsappOk !== false && wants(to.prefs, cat, "whatsapp") ? waTemplateFor(key, locale, all, ov) : null;
  // One channel per message (site review, 13 Nov 2026): a member who gets this message on WhatsApp for real does not
  // get the same message by email as well. Account messages (codes, application answers) always go by email, and a
  // simulated WhatsApp row (no Meta access yet, or a number off the allow list) never replaces the email.
  const onWhatsApp = !!wa && !!phone && whatsappMode(phone) === "real" && cat !== "account";
  // A safety notice reaches the member even with email switched off (ALWAYS_EMAIL); the admin's template switch still applies
  const emailOk = to.emailOk !== false || ALWAYS_EMAIL.includes(key);
  if (emailOn && to.email && emailOk && wants(to.prefs, cat, "email") && !onWhatsApp) {
    rows.push({ channel: "email", template: key, recipient: to.email.toLowerCase(), member_id: to.memberId, status: "pending",
      subject: r.subject, body: r.text, html: r.html, locale, reply_to: opts.replyTo ?? null, batch, track });
  }
  if (wa && phone) {
    const real = whatsappMode(phone) === "real";
    rows.push({ channel: "whatsapp", provider: real ? "meta" : "simulated", template: key, recipient: phone, member_id: to.memberId,
      status: real ? "pending" : "simulated", body: r.short, locale, batch, payload: wa });
  }
  // SMS only when the message does not go on WhatsApp for real (review 16 Nov 2026, MSG-21): one copy per message.
  if (phone && to.smsOk === true && wants(to.prefs, cat, "sms") && !onWhatsApp) {
    const real = smsMode(phone) === "real";
    rows.push({ channel: "sms", provider: real ? "twilio" : "simulated", template: key, recipient: phone, member_id: to.memberId,
      status: real ? "pending" : "simulated", body: r.short, locale, batch });
  }

  // In-app item for members, title and body in all three languages, without the email's greeting (MSG-06).
  let inApp: PreparedNotification["inApp"] = null;
  if (to.memberId) {
    const per = Object.fromEntries(locales.map((l) => [l, renderTemplate(key, l, all, { site: site(), override: ov, ctaPath, digest: opts.digest })])) as Record<Locale, ReturnType<typeof renderTemplate>>;
    inApp = {
      title: Object.fromEntries(locales.map((l) => [l, per[l].subject])),
      body: Object.fromEntries(locales.map((l) => [l, inAppBody(per[l].body)])),
      link: r.cta?.path ?? null,
    };
  }
  if (!rows.length && !inApp) return null;
  return { key, memberId: to.memberId ?? null, rows, inApp };
}

/** Writes a prepared notification inside the caller's transaction; returns the ids of its pending rows (every channel,
 *  in row order: email, WhatsApp, SMS). */
export async function writeNotification(c: Db, p: PreparedNotification): Promise<string[]> {
  if (p.inApp) {
    await c.query("insert into notifications (member_id, kind, title, body, link) values ($1, $2, $3::jsonb, $4::jsonb, $5)", [
      p.memberId, p.key, JSON.stringify(p.inApp.title), JSON.stringify(p.inApp.body), p.inApp.link,
    ]);
  }
  const ids = await enqueue(c, p.rows);
  for (const row of p.rows.filter((x) => x.status === "simulated")) {
    console.log(JSON.stringify({ severity: "INFO", message: `simulated ${row.channel} ${p.key} to ${maskRecipient(row.recipient)}` }));
  }
  return ids.filter((_, i) => p.rows[i].status === "pending");
}

export type NotifyResult = "queued" | "skipped" | "duplicate" | "error";

/**
 * Never throws. Writes in-app and message_log rows, then flushes this call's pending rows within ~3 s (decision 2).
 * defer: enqueue only, no inline flush (bulk sends such as reminders; the cron flushes, docs/plans/M3.md decision 7).
 * once: skip everything when this key was used before (notify_once, same transaction).
 * Optional templates stop going out past the weekly cap (CAPPED_TEMPLATES, CAPPED_PER_WEEK in seven days; the weekly
 * email keeps its own slot); the in-app item is still written.
 * batch: tag message_log rows for the bulk lane; implies defer. ctaPath: internal path for the email CTA and in-app link.
 * Returns "queued" when rows were written, "skipped" when nothing applied, "duplicate" when once was used, and
 * "error" when something failed inside (nothing was written: the once key rolls back with the rows, so bulk callers
 * retry that recipient later instead of counting them as done; review D1).
 */
export async function notify(
  key: TemplateKey, to: Recipient, vars: Vars = {},
  opts: { replyTo?: string; defer?: boolean; batch?: string; once?: string; ctaPath?: string; digest?: DigestData | null } = {},
): Promise<NotifyResult> {
  const batch = opts.batch?.trim() || null;
  const defer = opts.defer || !!batch;
  try {
    const p = prepareNotification(key, to, vars, await templateOverrides(), { replyTo: opts.replyTo, batch, ctaPath: opts.ctaPath, digest: opts.digest });
    if (!p) return "skipped";
    const pendingIds = await withService(async (c) => {
      // once: the key and the rows commit together, so a retried or concurrent call writes nothing twice.
      if (opts.once) {
        const got = await c.query("insert into notify_once (key) values ($1) on conflict do nothing returning key", [opts.once.slice(0, 300)]);
        if (!got.rowCount) return null;
      }
      // Weekly cap on optional messages: past it the member still gets the in-app item, nothing is sent out.
      // Rows of one notification share created_at (the transaction's now()), so distinct values count messages.
      // The weekly email keeps its own slot (review 16 Nov 2026, MSG-04): it is never pushed out by the reminders (its
      // once key already holds it to one a week), and the other optional messages share the rest of the cap between them.
      if (p.rows.length && p.memberId && capped(key)) {
        const sent = (
          await c.query<{ n: number }>(
            "select count(distinct created_at)::int as n from message_log where member_id = $1 and template = any($2::text[]) and created_at > now() - interval '7 days'",
            [p.memberId, CAPPED_TEMPLATES],
          )
        ).rows[0].n;
        if (sent >= CAPPED_PER_WEEK) {
          if (!p.inApp) return [];
          return writeNotification(c, { ...p, rows: [] });
        }
      }
      return writeNotification(c, p);
    });
    if (!pendingIds) return "duplicate";
    if (pendingIds.length && !defer) await flushOutbox(pendingIds, 3000);
    return "queued";
  } catch (e) {
    logError("notify failed", e, { template: key });
    return "error";
  }
}

/** The optional messages that share the weekly cap: all but the weekly email, which keeps one of the WEEKLY_CAP slots. */
export const CAPPED_TEMPLATES: TemplateKey[] = OPTIONAL_TEMPLATES.filter((k) => k !== "weekly_digest");
export const CAPPED_PER_WEEK = WEEKLY_CAP - 1;
export const capped = (key: TemplateKey) => CAPPED_TEMPLATES.includes(key);

/**
 * The in-app text of a notification (review 16 Nov 2026, MSG-06): the email body without its greeting paragraph
 * ("أهلًا رنا،", "Hi Rana,", "מזל טוב רנה!"), so ten items in Activity do not read like ten letters. The rest is one line
 * (Activity shows two lines of it): a sentence that ends in punctuation is followed by a space, a bare line such as
 * "الموعد: ..." by " · ". A body whose first paragraph is not a short greeting line is kept whole.
 */
export function inAppBody(body: string): string {
  const parts = body.split("\n\n");
  const first = parts[0]?.trim() ?? "";
  if (parts.length < 2 || first.includes("\n") || first.length > 60 || !/[،,!]$/.test(first)) return body;
  const lines = parts.slice(1).flatMap((x) => x.split("\n")).map((x) => x.trim()).filter(Boolean);
  return lines.reduce((acc, line) => (!acc ? line : `${acc}${/[.!?؟:»”)]$/.test(acc) ? " " : " · "}${line}`), "");
}

/**
 * The name a message greets a member by (review 16 Nov 2026, MSG-15): the first word of the display name, as the event
 * WhatsApp messages do, with the compound first names kept whole ("عبد الله", "Abed Elrahman"). Admin emails keep the
 * full name.
 */
export function greetingName(full: string | null | undefined): string {
  const words = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  if (words.length > 1 && /^(عبد|عبدال|abd|abed|abdel|abdul|עבד|עבדאל)$/i.test(words[0])) return `${words[0]} ${words[1]}`;
  return words[0];
}

/** An internal member path for the CTA and the in-app link: /app or /app/..., no scheme, no "//", no backslash. */
function internalPath(p: string | undefined): string | null {
  if (!p) return null;
  return /^\/app(\/[A-Za-z0-9\-._~/?=&%]*)?$/.test(p) && !p.includes("//") && p.length <= 200 ? p : null;
}

function unsubscribeLink(memberId: string, category: UnsubCategory, locale: Locale): string | null {
  try {
    return unsubscribeUrl(memberId, category, locale);
  } catch (e) {
    logError("unsubscribe link failed", e);
    return null;
  }
}

/** profiles columns memberRecipient needs (select them from profiles p). */
export const RECIPIENT_COLUMNS =
    "p.id, p.email, p.phone, p.locale, p.full_name_ar, p.full_name_en, p.notify_email, p.notify_whatsapp, p.notify_sms, p.phone_verified_at, " +
  "p.phone_verified_via, p.notify_prefs";
export interface RecipientRow {
  id: string; email: string; phone: string | null; locale: string; full_name_ar: string; full_name_en: string; notify_email: boolean;
  notify_whatsapp: boolean; notify_sms: boolean; phone_verified_at: Date | null; phone_verified_via?: string | null; notify_prefs: NotifyPrefs | null;
}
/** A Recipient from a RECIPIENT_COLUMNS row. */
export function recipientFromRow(p: RecipientRow): Recipient {
  const locale: Locale = isLocale(p.locale) ? p.locale : "ar";
  return {
    memberId: p.id, email: p.email, phone: p.phone, locale,
    name: greetingName(locale === "en" ? p.full_name_en || p.full_name_ar : p.full_name_ar || p.full_name_en),
    emailOk: p.notify_email !== false, whatsappOk: p.notify_whatsapp !== false,
    smsOk: p.notify_sms === true && smsAllowed(p), prefs: p.notify_prefs ?? null,
  };
}

/**
 * An active member's contact details and choices, read through the owner pool (notifications go out in any viewer's
 * flow). Null for pending or suspended members (review R4): they get no member messages.
 */
export async function memberRecipient(memberId: string): Promise<Recipient | null> {
  try {
    const p = (
      await withService((c) => c.query<RecipientRow>(`select ${RECIPIENT_COLUMNS} from profiles p where p.id = $1 and p.status = 'active'`, [memberId]))
    ).rows[0];
    return p ? recipientFromRow(p) : null;
  } catch (e) {
    logError("memberRecipient failed", e, { memberId });
    return null;
  }
}

export async function notifyMember(key: TemplateKey, memberId: string, vars?: Vars): Promise<void> {
  const r = await memberRecipient(memberId);
  if (r) await notify(key, r, vars);
}

/** To ADMIN_EMAILS in ADMIN_LOCALE. */
export async function notifyAdmins(key: TemplateKey, vars?: Vars, opts?: { replyTo?: string }): Promise<void> {
  await Promise.allSettled(ADMIN_EMAILS.map((email) => notify(key, { email, locale: ADMIN_LOCALE, name: "" }, vars, opts)));
}

/** Cron (/api/cron/outbox): retries due pending transactional rows of every channel. */
export async function retryDue(limit = 25): Promise<{ processed: number; sent: number; failed: number }> {
  return retryOutbox(limit);
}

/** Channel status cards on the admin notifications page (docs/plans/M5.md decision 18): "simulated" without
 *  credentials, "on" in production, "allowlist" elsewhere (only SEND_ALLOWLIST recipients get real messages). */
export function channelStatus(): { email: ChannelState; whatsapp: ChannelState; sms: ChannelState; verify: ChannelState; ai: "on" | "fake" | "off" } {
  const state = (configured: boolean): ChannelState => (!configured ? "simulated" : isProduction ? "on" : "allowlist");
  return {
    email: state(graphConfigured()), whatsapp: state(whatsappConfigured()), sms: state(smsConfigured()),
    verify: state(verifyProvider() === "twilio"), ai: aiMode(),
  };
}

export { smsAllowed };

export type TestChannel = "email" | "whatsapp" | "sms";
type TestResult = "sent" | "simulated" | "failed" | "invalid" | "duplicate" | "rate";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Admin test sends per admin per hour (decision 18). */
export const TEST_SENDS_PER_HOUR = 10;
class RateRefused extends Error {}

/**
 * Admin test send (decision 18). Writes the message_log row (template broadcast with the admin's name and "Test";
 * email and WhatsApp use the template, SMS the short text) and sends it inline within 8 s. nonce: one send per form
 * (notify_once key test:<nonce>, lesson a). Rate: TEST_SENDS_PER_HOUR per admin, counted with the row in the same
 * transaction, so a refused or duplicate call uses nothing. adminId (optional, after the contract's five parameters)
 * keys the rate limit; without it the admin's name does. Never throws.
 */
export async function sendTestMessage(
  channel: TestChannel, to: string, locale: Locale, adminName: string, nonce: string, adminId?: string,
): Promise<TestResult> {
  try {
    if (channel !== "email" && channel !== "whatsapp" && channel !== "sms") return "invalid"; // lesson k
    if (typeof nonce !== "string" || !UUID_RE.test(nonce)) return "invalid";
    const lang: Locale = isLocale(locale) ? locale : "ar";
    const email = channel === "email" ? to.trim().toLowerCase() : "";
    if (channel === "email" && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return "invalid";
    const phone = channel === "email" ? null : toE164(to);
    if (channel !== "email" && !phone) return "invalid";

    const ov = (await templateOverrides()).get("broadcast") ?? null;
    const vars: Vars = { name: adminName.slice(0, 100), title: "Test", message: "Test" };
    const r = renderTemplate("broadcast", lang, vars, { site: site(), override: ov });
    let row: OutboxRow;
    if (channel === "email") {
      const real = emailMode(email) === "real";
      row = { channel, provider: real ? null : "simulated", template: "broadcast", recipient: email, status: real ? "pending" : "simulated",
        subject: r.subject, body: r.text, html: r.html, locale: lang };
    } else if (channel === "whatsapp") {
      const real = whatsappMode(phone!) === "real";
      // The test always uses the broadcast template, whatever the admin toggles say, so the Meta side can be checked.
      const payload = waTemplateFor("broadcast", lang, vars, ov);
      if (!payload) return "failed";
      row = { channel, provider: real ? "meta" : "simulated", template: "broadcast", recipient: phone!, status: real ? "pending" : "simulated",
        body: r.short, locale: lang, payload };
    } else {
      const real = smsMode(phone!) === "real";
      row = { channel, provider: real ? "twilio" : "simulated", template: "broadcast", recipient: phone!, status: real ? "pending" : "simulated",
        body: r.short, locale: lang };
    }
    const rateKey = `test:${adminId && UUID_RE.test(adminId) ? adminId : `name:${adminName.slice(0, 100)}`}`;
    const windowStart = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
    const id = await withService(async (c) => {
      const once = await c.query("insert into notify_once (key) values ($1) on conflict do nothing returning key", [`test:${nonce}`]);
      if (!once.rowCount) return null;
      const n = (
        await c.query<{ count: number }>(
          `insert into rate_limits (key, window_start, count) values ($1, $2, 1)
           on conflict (key, window_start) do update set count = rate_limits.count + 1 returning count`,
          [rateKey, windowStart],
        )
      ).rows[0]?.count ?? Infinity;
      if (n > TEST_SENDS_PER_HOUR) throw new RateRefused(); // rolls back the once key and the count
      return (await enqueue(c, [row]))[0];
    });
    if (!id) return "duplicate";
    if (row.status === "simulated") {
      console.log(JSON.stringify({ severity: "INFO", message: `simulated test ${channel} to ${maskRecipient(row.recipient)}` }));
      return "simulated";
    }
    const res = await deliverById(id, 8000);
    return res === "sent" ? "sent" : res === "simulated" ? "simulated" : "failed";
  } catch (e) {
    if (e instanceof RateRefused) return "rate";
    logError("test send failed", e, { channel });
    return "failed";
  }
}

export { clearTemplateCache } from "./overrides";
export { TEMPLATES, TEMPLATE_KEYS, TEMPLATE_CATEGORY, TEMPLATE_VARS, type TemplateKey } from "./templates";
