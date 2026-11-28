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

/** Meta name, language and cleaned parameters for a template, or null when it must not go on WhatsApp. */
export function waTemplateFor(
  key: TemplateKey, locale: Locale, vars: Vars, override: TemplateOverride | null,
): { name: string; lang: string; params: string[] } | null {
  const t = TEMPLATES[key];
  if (!t) throw new Error(`unknown template ${String(key)}`); // lesson k
  const named = override?.whatsapp_template?.name?.trim() ?? "";
  const explicit = NAME_RE.test(named) ? named : "";
  if (!explicit && !META_TEMPLATES.includes(key)) return null;
  const lang = override?.whatsapp_template?.lang?.trim() ?? "";
  return {
    name: explicit || waName(key),
    lang: LANG_RE.test(lang) ? lang : locale,
    params: (t.wa ?? []).map((k) => waParam(vars[k])),
  };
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
