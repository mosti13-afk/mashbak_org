import "server-only";
import { isProduction, WHATSAPP_API_HOST, WHATSAPP_API_VERSION } from "@/lib/env";
import { DEMO_TEMPLATES, readCatalog, type TemplateCatalog } from "./meta-template-rules";

// The approved templates of the WhatsApp Business account (PLAN D86), read from
// GET graph.facebook.com/<version>/<WHATSAPP_WABA_ID>/message_templates with the same token that sends (the same path on
// api.dualhook.com with WHATSAPP_VIA=dualhook, D90), every page followed. Kept in memory for five minutes; the
// page's "Refresh" link reads Meta again and replaces the whole list. Never throws: when a read fails and an earlier
// list exists, that list comes back marked `stale` and `error` so the page says the refresh failed (25 Nov 2026:
// it used to keep the old list silently); with no earlier list the page falls back to typing the template name.
// Outside production without a WABA, sample templates stand in. The account is WHATSAPP_WABA_ID, the one that owns
// the sending number (production: the Dualhook account, D90); a template made in another account is not listed.

const TTL_MS = 5 * 60_000;
let cache: { at: number; value: TemplateCatalog } | null = null;

const NONE = (error: boolean): TemplateCatalog => ({ source: "none", templates: [], unsupported: [], pending: [], error });

export async function templateCatalog(opts: { fresh?: boolean; fetchImpl?: typeof fetch } = {}): Promise<TemplateCatalog> {
  const token = process.env.WHATSAPP_TOKEN ?? "";
  const waba = process.env.WHATSAPP_WABA_ID ?? "";
  if (!token || !/^[0-9]{5,25}$/.test(waba)) return isProduction ? NONE(false) : readCatalog(DEMO_TEMPLATES, "demo");
  if (!opts.fresh && cache && Date.now() - cache.at < TTL_MS) return cache.value;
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
    return value;
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "whatsapp templates list failed", waba, fresh: !!opts.fresh, error: e instanceof Error ? e.message : String(e) }));
    return cache ? { ...cache.value, error: true, stale: true } : NONE(true);
  }
}

/** Tests only. */
export function resetTemplateCache(): void {
  cache = null;
}
