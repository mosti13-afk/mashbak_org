import type { L10n, Locale } from "@/i18n/config";
import type { TemplateCategory } from "@/lib/notify/prefs";
import templatesJson from "./templates.json";

// Built-in notification texts (copy of H/03-content/notification-templates.json; reference lib/notify/templates.ts).
// Placeholders use {name} style and are filled from the vars passed to notify(). Admins override subject and body
// per template (notification_templates). `wa` lists the WhatsApp template body parameters, in order (M5).
// Pure data, no "server-only": the admin schemas and screens import TEMPLATE_KEYS and TEMPLATE_VARS.

export interface Template {
  subject: L10n;
  body: L10n;
  cta?: { label: L10n; path: string };
  wa?: string[];
  audience: "member" | "admin" | "public";
}

export const TEMPLATES = templatesJson as Record<keyof typeof templatesJson, Template>;
export type TemplateKey = keyof typeof templatesJson;
export const TEMPLATE_KEYS = Object.keys(TEMPLATES) as TemplateKey[];

/**
 * A template's name for a person reading a message list (D101; the Admin lists showed `connection_request`): its
 * subject in the reader's language with each placeholder as "…" ("طلب تشبيك من …"), a leading name dropped. A subject
 * that is only a placeholder (broadcast) and a name that is not one of ours (a Meta campaign template) stay as the key.
 */
export function templateLabel(key: string | null | undefined, locale: Locale): string {
  if (!key) return "-";
  const def = (TEMPLATES as Record<string, Template | undefined>)[key];
  const text = def?.subject[locale]?.replace(/\{\w+\}/g, "…").replace(/^…[،,:]?\s*/, "").trim();
  return text && text !== "…" ? text : key;
}

/** Reference lib/notify/index.ts: "account" templates ignore the member's category preferences. */
export const TEMPLATE_CATEGORY: Record<TemplateKey, TemplateCategory> = {
  application_received: "account", application_approved: "account", application_rejected: "account",
  account_deletion_requested: "account", account_opened_by_phone: "account",
  contact_received: "account", contact_reply: "account", admin_new_application: "account", admin_new_contact: "account",
  connection_request: "requests", job_application: "requests",
  connection_accepted: "updates", job_application_update: "updates", ask_reply: "updates",
  event_registered: "events", event_waitlisted: "events", event_promoted: "events", event_reminder: "events", event_survey: "events",
  // An admin cancelled the event or moved its time or place (review 16 Nov 2026, BUG-05): never capped
  event_cancelled: "events", event_changed: "events",
  // The optional messages share one switch and one unsubscribe link, "weekly email and reminders" (site review, 13 Nov 2026)
  weekly_digest: "digest", request_waiting: "digest", request_no_answer: "digest", monthly_thanks: "digest",
  broadcast: "news",
};

/**
 * Messages nobody is waiting for (Mostafa, 13 Nov 2026): a member gets at most WEEKLY_CAP of them in seven days by
 * email, WhatsApp or SMS; past the cap the message still shows in the app. Never capped: a request sent to you, an
 * answer to yours, the events you registered for, account messages and announcements to all members (broadcast).
 */
export const OPTIONAL_TEMPLATES: TemplateKey[] = ["weekly_digest", "request_waiting", "request_no_answer", "monthly_thanks"];
export const WEEKLY_CAP = 3;

/** The {placeholders} each template uses (subject, body and CTA path, every language), in order of first use. */
export const TEMPLATE_VARS = Object.fromEntries(
  TEMPLATE_KEYS.map((k) => {
    const t = TEMPLATES[k];
    const text = [...Object.values(t.subject), ...Object.values(t.body), t.cta?.path ?? ""].join("\n");
    return [k, [...new Set([...text.matchAll(/\{([a-zA-Z_]+)\}/g)].map((m) => m[1]))]];
  }),
) as Record<TemplateKey, string[]>;

/** Default WhatsApp template name in Meta for each key (overridable from the dashboard). */
export const waName = (key: TemplateKey) => `mashbak_${key}`;
