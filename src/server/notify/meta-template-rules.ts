// Approved Meta templates for the WhatsApp send page (PLAN D86): pure rules shared by the server (which reads the list
// from the Graph API), the admin form (dropdown and preview) and the unit tests. No "server-only", no database.

/** One template the page can send: its language, what its header is, the body text with {{1}}..{{n}}, the buttons. */
export interface MetaTemplate {
  name: string;
  lang: string;
  category: string;
  /** "image" needs a header image on every send; "text" is fixed text (no variable). */
  header: "none" | "text" | "image";
  headerText: string;
  body: string;
  footer: string;
  buttons: { type: "quick_reply" | "url" | "phone"; text: string }[];
  /** Number of body variables, {{1}} to {{params}}. */
  params: number;
}

export interface TemplateCatalog {
  /** meta: read from WhatsApp Manager; demo: sample templates outside production; none: type the name by hand. */
  source: "meta" | "demo" | "none";
  templates: MetaTemplate[];
  /** Approved templates the page cannot send (video or document header, a variable in a header or a link, named variables). */
  unsupported: string[];
  /** Templates still waiting for Meta's approval (or rejected), by name. */
  pending: string[];
  error: boolean;
  /** The WhatsApp Business account the list was read from (meta only), so Admin sees which account it is. */
  waba?: string;
  /** When the list was read from Meta (ISO; meta only). */
  readAt?: string;
  /** The last read failed, so this is the list from `readAt`; the page says so (25 Nov 2026). */
  stale?: boolean;
}

type Obj = Record<string, unknown>;
const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const VAR_RE = /\{\{\s*([^}]+?)\s*\}\}/g;
const NAME_RE = /^[a-z0-9_]{1,512}$/;
const LANG_RE = /^[a-z]{2,3}(_[A-Z]{2})?$/;

/** The positional variables of a text: their count when they are exactly {{1}}..{{n}}, else null (named or a gap). */
export function positionalCount(text: string): number | null {
  const seen = new Set<number>();
  for (const m of text.matchAll(VAR_RE)) {
    if (!/^[1-9][0-9]?$/.test(m[1])) return null;
    seen.add(Number(m[1]));
  }
  for (let i = 1; i <= seen.size; i++) if (!seen.has(i)) return null;
  return seen.size;
}

/** Reads one template from the Graph answer: a sendable template, "unsupported", "pending", or null (not readable). */
export function readTemplate(t: unknown): MetaTemplate | "unsupported" | "pending" | null {
  if (!t || typeof t !== "object") return null;
  const o = t as Obj;
  const name = str(o.name, 512);
  const lang = str(o.language, 8);
  if (!NAME_RE.test(name) || !LANG_RE.test(lang)) return null;
  if (str(o.status) !== "APPROVED") return "pending";
  if (str(o.parameter_format) === "NAMED") return "unsupported";
  const out: MetaTemplate = { name, lang, category: str(o.category, 40).toLowerCase(), header: "none", headerText: "", body: "", footer: "", buttons: [], params: 0 };
  const comps = Array.isArray(o.components) ? (o.components as unknown[]).slice(0, 10) : [];
  for (const c of comps) {
    if (!c || typeof c !== "object") continue;
    const k = c as Obj;
    const type = str(k.type);
    if (type === "HEADER") {
      const format = str(k.format);
      if (format === "IMAGE") out.header = "image";
      else if (format === "TEXT") {
        out.headerText = str(k.text, 60);
        if (positionalCount(out.headerText) !== 0) return "unsupported";
        out.header = "text";
      } else return "unsupported"; // video, document, location
    } else if (type === "BODY") {
      out.body = str(k.text, 1024);
      const n = positionalCount(out.body);
      if (n === null) return "unsupported";
      out.params = n;
    } else if (type === "FOOTER") {
      out.footer = str(k.text, 60);
    } else if (type === "BUTTONS") {
      for (const b of Array.isArray(k.buttons) ? (k.buttons as unknown[]).slice(0, 10) : []) {
        const bo = (b && typeof b === "object" ? b : {}) as Obj;
        const bt = str(bo.type);
        const text = str(bo.text, 25);
        if (bt === "QUICK_REPLY") out.buttons.push({ type: "quick_reply", text });
        else if (bt === "PHONE_NUMBER") out.buttons.push({ type: "phone", text });
        else if (bt === "URL" && positionalCount(str(bo.url, 2000)) === 0) out.buttons.push({ type: "url", text });
        else return "unsupported"; // a link with a variable, a copy code, a flow
      }
    }
  }
  return out.body ? out : "unsupported";
}

/** The whole Graph list: sendable templates sorted by name then language, and the names of the others. */
export function readCatalog(data: unknown[], source: "meta" | "demo"): TemplateCatalog {
  const out: TemplateCatalog = { source, templates: [], unsupported: [], pending: [], error: false };
  for (const t of data) {
    const r = readTemplate(t);
    const name = str((t as Obj | null)?.name, 512);
    if (r === "unsupported") out.unsupported.push(name);
    else if (r === "pending") out.pending.push(name);
    else if (r) out.templates.push(r);
  }
  out.templates.sort((a, z) => a.name.localeCompare(z.name) || a.lang.localeCompare(z.lang));
  out.unsupported = [...new Set(out.unsupported)].sort();
  out.pending = [...new Set(out.pending)].filter((n) => !out.templates.some((t) => t.name === n)).sort();
  return out;
}

/** Meta's status of every template the account lists, by "name|language" (APPROVED, PENDING, REJECTED, PAUSED...).
 *  Entries without a valid name and language are left out. Pure. */
export function readStatuses(data: unknown[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const t of data) {
    if (!t || typeof t !== "object") continue;
    const o = t as Obj;
    const name = str(o.name, 512);
    const lang = str(o.language, 8);
    if (NAME_RE.test(name) && LANG_RE.test(lang)) out.set(`${name}|${lang}`, str(o.status, 40));
  }
  return out;
}

export const templateValue = (t: Pick<MetaTemplate, "name" | "lang">) => `${t.name}|${t.lang}`;
export const findTemplate = (c: TemplateCatalog, name: string, lang: string) => c.templates.find((t) => t.name === name && t.lang === lang) ?? null;

/** The body with {{n}} replaced by values[n-1] (an empty value keeps {{n}}). Pure, for the preview. */
export function fillBody(body: string, values: string[]): string {
  return body.replace(VAR_RE, (all, k: string) => {
    const v = values[Number(k) - 1];
    return v ? v : all;
  });
}

/** Sample templates outside production when WhatsApp Manager cannot be read (local and staging without a WABA). */
export const DEMO_TEMPLATES: unknown[] = [
  {
    name: "mashbak_event_invite", language: "ar", status: "APPROVED", category: "MARKETING",
    components: [
      { type: "HEADER", format: "IMAGE" },
      { type: "BODY", text: "مرحبًا {{1}}، ندعوك إلى {{2}}. نسعد بلقائك." },
      { type: "FOOTER", text: "مشبك" },
      { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "سأحضر" }, { type: "QUICK_REPLY", text: "لا أستطيع" }] },
    ],
  },
  { name: "mashbak_hello", language: "ar", status: "APPROVED", category: "UTILITY", components: [{ type: "BODY", text: "مرحبًا {{1}}، هذه رسالة من مشبك." }] },
  { name: "mashbak_hello", language: "en", status: "APPROVED", category: "UTILITY", components: [{ type: "BODY", text: "Hi {{1}}, this is a message from Mashbak." }] },
  { name: "mashbak_waiting", language: "ar", status: "PENDING", category: "MARKETING", components: [{ type: "BODY", text: "قريبًا" }] },
];
