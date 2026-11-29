import type { Locale } from "@/i18n/config";
import type { TemplateOverride } from "@/lib/types";
import type { Vars } from "./render";
import { TEMPLATES, waName, type TemplateKey } from "./templates";

// WhatsApp templates (docs/plans/M5.md decisions 4 and 5). Only the 12 templates in
// H/06-source-code/WHATSAPP_TEMPLATES.md exist on Meta's side; a WhatsApp row is written only for those, or for a key
// whose admin override names a template explicitly (so a 13th template can be switched on after approval).

/** The 12 approved mashbak_* templates (decision 4). */
export const META_TEMPLATES: readonly TemplateKey[] = [
  "application_received", "application_approved", "application_rejected", "connection_request", "connection_accepted",
  "job_application", "job_application_update", "event_registered", "event_waitlisted", "event_promoted", "event_reminder",
  "broadcast",
];

/** Meta template names: lowercase letters, digits and underscores. */
const NAME_RE = /^[a-z0-9_]{1,512}$/;
/** Meta language codes: "ar", "en", "he", "en_US", "pt_BR". */
const LANG_RE = /^[a-z]{2,3}(_[A-Z]{2})?$/;
const PARAM_MAX = 300;
const isLang = (l: string): l is Locale => l === "ar" || l === "en" || l === "he";

/** A template whose name ends in "_link" has one URL button, https://mashbak.org/{{1}} (D105, Mostafa 29 Nov 2026: "add
 *  a link to that straight away"). The message fills {{1}} with the page it is about, locale included. */
export const LINK_SUFFIX = "_link";
const LINK_RE = /^[a-z]{2}\/[A-Za-z0-9/_\-?=&.%~]{0,200}$/;

/** The keys and languages whose "mashbak_<key>_link" template Meta has approved: those messages switch to it by
 *  themselves. A key's language is added here only after the approval (an unapproved name fails at Meta). */
export const LINK_READY: Partial<Record<TemplateKey, readonly Locale[]>> = {};

/** A stored URL button suffix, checked before sending. Pure. */
export const waLinkOk = (s: string) => LINK_RE.test(s) && !s.includes("..") && !s.includes("//");

/** The URL button's suffix for a page path ("/app/members/x" in Arabic is "ar/app/members/x"), or null. Pure. */
export function waLink(locale: Locale, path: string | null | undefined): string | null {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  // a #fragment (the survey) cannot travel in a button; the page itself opens
  const s = `${locale}${path.split("#")[0]}`;
  return waLinkOk(s) ? s : null;
}

/** Meta name, language and cleaned parameters for a template, or null when it must not go on WhatsApp. `ctaPath`: the
 *  page the message is about, sent as the URL button of a "_link" template. */
export function waTemplateFor(
  key: TemplateKey, locale: Locale, vars: Vars, override: TemplateOverride | null, ctaPath?: string | null,
): { name: string; lang: string; params: string[]; link?: string } | null {
  const t = TEMPLATES[key];
  if (!t) throw new Error(`unknown template ${String(key)}`); // lesson k
  const named = override?.whatsapp_template?.name?.trim() ?? "";
  const explicit = NAME_RE.test(named) ? named : "";
  if (!explicit && !META_TEMPLATES.includes(key)) return null;
  const lang = override?.whatsapp_template?.lang?.trim() ?? "";
  const name = explicit || (LINK_READY[key]?.includes(locale) ? `${waName(key)}${LINK_SUFFIX}` : waName(key));
  const lng = LANG_RE.test(lang) ? lang : locale;
  // a "_link" template cannot be sent without its button: no page, no WhatsApp (the email or the app still carry it)
  const base = lng.slice(0, 2);
  const link = name.endsWith(LINK_SUFFIX) ? waLink(isLang(base) ? base : locale, ctaPath) : null;
  if (name.endsWith(LINK_SUFFIX) && !link) {
    console.log(JSON.stringify({ severity: "WARNING", message: `whatsapp ${name}: no usable page for the link button, sent by the other channels` }));
    return null;
  }
  return { name, lang: lng, params: (t.wa ?? []).map((k) => waParam(vars[k])), ...(link ? { link } : {}) };
}

/**
 * Decision 5, linear time: \r \n \t to a space, runs of spaces collapsed to one, trimmed, at most 300 code points
 * (never splitting a surrogate pair), "-" when empty (Meta rejects empty parameters, new lines, tabs and more than
 * 4 consecutive spaces).
 */
export function waParam(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  let out = "";
  let n = 0;
  let space = false;
  for (const ch of s) {
    if (ch === " " || ch === "\r" || ch === "\n" || ch === "\t") {
      space = n > 0; // leading blanks are dropped; inner runs become one space
      continue;
    }
    if (space) {
      if (n + 1 >= PARAM_MAX) break;
      out += " ";
      n++;
      space = false;
    }
    if (n >= PARAM_MAX) break;
    out += ch;
    n++;
  }
  return out || "-";
}
