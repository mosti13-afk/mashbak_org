import "server-only";
import { isProduction, WHATSAPP_API_HOST, WHATSAPP_API_VERSION } from "@/lib/env";
import { DEMO_TEMPLATES, readCatalog, readStatuses, type TemplateCatalog } from "./meta-template-rules";

// The approved templates of the WhatsApp Business account (PLAN D86), read from
// GET graph.facebook.com/<version>/<WHATSAPP_WABA_ID>/message_templates with the same token that sends (the same path on
// api.dualhook.com with WHATSAPP_VIA=dualhook, D90), every page followed. Kept in memory for five minutes; the
// page's "Refresh" link reads Meta again and replaces the whole list. Never throws: when a read fails and an earlier
// list exists, that list comes back marked `stale` and `error` so the page says the refresh failed (25 Nov 2026:
// it used to keep the old list silently); with no earlier list the page falls back to typing the template name.
// Outside production without a WABA, sample templates stand in. The account is WHATSAPP_WABA_ID, the one that owns
// the sending number (production: the Dualhook account, D90); a template made in another account is not listed.
//
// Sending (30 Nov 2026): the same read keeps Meta's status of every template, and a template the account lists as not
// approved is not sent on WhatsApp (waTemplateSendable). That morning 42 of the 48 templates went back into Meta's
// review and every send was refused with "132001 Template name does not exist in the translation" for hours; a request
// that goes by WhatsApp only was lost. The minute job (api/cron/outbox) reads the list, so the statuses are at most a
// few minutes old on the instance it reaches; any other instance reads in the background when a message asks.

const TTL_MS = 5 * 60_000;
let cache: { at: number; value: TemplateCatalog } | null = null;
/** Statuses from the last read that succeeded; trusted for STATUS_MAX_AGE_MS, then unknown again. */
const STATUS_MAX_AGE_MS = 30 * 60_000;
let statuses: { at: number; byKey: Map<string, string> } | null = null;
/** When the last read failed: for five minutes only a "Refresh" reads again, so an outage is one error line per five
 *  minutes and not one per minute from the minute job. */
let failedAt = 0;
/** One background read at a time, started at most once a minute. */
let warming = false;
let warmedAt = 0;
/** When each not-approved template was last named in the error log. */
const reported = new Map<string, number>();

const NONE = (error: boolean): TemplateCatalog => ({ source: "none", templates: [], unsupported: [], pending: [], error });

export async function templateCatalog(opts: { fresh?: boolean; fetchImpl?: typeof fetch } = {}): Promise<TemplateCatalog> {
  const token = process.env.WHATSAPP_TOKEN ?? "";
  const waba = process.env.WHATSAPP_WABA_ID ?? "";
  if (!token || !/^[0-9]{5,25}$/.test(waba)) return isProduction ? NONE(false) : readCatalog(DEMO_TEMPLATES, "demo");
  if (!opts.fresh && cache && Date.now() - cache.at < TTL_MS) return cache.value;
  if (!opts.fresh && Date.now() - failedAt < TTL_MS) return cache ? { ...cache.value, error: true, stale: true } : NONE(true);
  const doFetch = opts.fetchImpl ?? fetch;
  try {
    const all: unknown[] = [];
    let url: string | null = `https://${WHATSAPP_API_HOST}/${encodeURIComponent(WHATSAPP_API_VERSION)}/${waba}/message_templates?` +
      new URLSearchParams({ fields: "name,language,status,category,components,parameter_format", limit: "100" }) /* Dualhook allows 1 to 100 a page */;
    const deadline = Date.now() + 20_000; // the whole read, however many pages, so the admin page never hangs
    for (let page = 0; url && page < 20; page++) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error("message_templates read took over 20 s");
      const res: Response = await doFetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(Math.min(8000, left)) });
      const json = (await res.json().catch(() => null)) as { data?: unknown[]; paging?: { next?: unknown } } | null;
      if (!res.ok || !Array.isArray(json?.data)) throw new Error(`message_templates HTTP ${res.status}`);
      all.push(...json.data.slice(0, 100));
      const next = typeof json.paging?.next === "string" ? json.paging.next : null;
      url = next && new URL(next).hostname === WHATSAPP_API_HOST ? next : null; // fixed host, no SSRF surface
    }
    const value: TemplateCatalog = { ...readCatalog(all, "meta"), waba, readAt: new Date().toISOString() };
    cache = { at: Date.now(), value };
    statuses = { at: Date.now(), byKey: readStatuses(all) };
    failedAt = 0;
    return value;
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "whatsapp templates list failed", waba, fresh: !!opts.fresh, error: e instanceof Error ? e.message : String(e) }));
    failedAt = Date.now();
    return cache ? { ...cache.value, error: true, stale: true } : NONE(true);
  }
}

/**
 * False only when the account's list, read at most 30 minutes ago, names this template in this language with a status
 * other than APPROVED (in review after an edit, rejected, paused): Meta refuses such a send, so the caller uses the
 * member's other channels; also false when the list names the template only in other languages (Meta answers 132001).
 * True when the list is unknown, too old, or does not name the template at all: Meta decides then, as before. Says so in the error log once per template and language in 30 minutes, so the alert still reaches us.
 */
export function waTemplateSendable(name: string, lang: string, now = Date.now()): boolean {
  warmTemplateStatuses(now);
  if (!statuses || now - statuses.at > STATUS_MAX_AGE_MS) return true;
  const key = `${name}|${lang}`;
  const status = statuses.byKey.get(key);
  // 14 Dec 2026: mashbak_event_registered exists only in Arabic, and three members whose app is in English or Hebrew
  // lost their seat confirmation to "132001 Template name does not exist in the translation". A template the list names
  // in other languages but not in this one is refused the same way, so the message goes by the other channels.
  if (!status && hasOtherLanguage(statuses.byKey, name)) {
    if (now - (reported.get(key) ?? -Infinity) >= STATUS_MAX_AGE_MS) {
      if (reported.size > 500) reported.clear();
      reported.set(key, now);
      console.log(JSON.stringify({ severity: "WARNING", message: "whatsapp template has no version in this language at Meta: these messages go by the other channels", template: name, lang }));
    }
    return false;
  }
  if (!status || status === "APPROVED") return true; // not named, or named without a status: Meta decides
  if (now - (reported.get(key) ?? -Infinity) >= STATUS_MAX_AGE_MS) {
    if (reported.size > 500) reported.clear();
    reported.set(key, now);
    console.error(JSON.stringify({ severity: "ERROR", message: "whatsapp template not approved at Meta: these messages go by the other channels", template: name, lang, status }));
  }
  return false;
}

function hasOtherLanguage(byKey: Map<string, string>, name: string): boolean {
  for (const k of byKey.keys()) if (k.startsWith(`${name}|`)) return true;
  return false;
}

/** Reads the list in the background when this instance has none or an old one. Never throws, never awaited. */
function warmTemplateStatuses(now: number): void {
  if (warming || now - warmedAt < 60_000 || (cache && now - cache.at < TTL_MS)) return;
  if (!process.env.WHATSAPP_TOKEN || !/^[0-9]{5,25}$/.test(process.env.WHATSAPP_WABA_ID ?? "")) return;
  warming = true;
  warmedAt = now;
  void templateCatalog().finally(() => { warming = false; });
}

/** Tests only. */
export function resetTemplateCache(): void {
  cache = null;
  statuses = null;
  failedAt = 0;
  warming = false;
  warmedAt = 0;
  reported.clear();
}
