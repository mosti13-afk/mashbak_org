import "server-only";
import { waDigits } from "@/lib/phone";
import { cleanText, networkOutcome, readJson, retryAfterSec, timeoutOf } from "./http";
import type { SendOutcome, WhatsAppDriver, WhatsAppMessage, WhatsAppText } from "./types";

// Meta WhatsApp Cloud API driver (docs/plans/M5.md decisions 1 and 3): one template message per call to
// POST https://graph.facebook.com/<version>/<phone-number-id>/messages, bearer token, fixed host (no SSRF surface).
// With WHATSAPP_VIA=dualhook (D90) the same call goes to api.dualhook.com, Dualhook's Graph-compatible runtime.
// Never throws; every outcome is a SendOutcome.

/** Meta throughput codes: wait and try again later, the attempt does not count (decision 3). */
const THROTTLE_CODES = new Set([4, 80007, 130429, 131056]);
/** Permanent: invalid parameter, undeliverable, not a WhatsApp user, template errors, expired token (decision 3). */
const PERMANENT_CODES = new Set([100, 131026, 131051, 190]);
const isTemplateCode = (c: number) => c >= 132000 && c <= 132015;

interface GraphError { error?: { code?: unknown; message?: unknown; error_subcode?: unknown } }

/** Classifies a Graph error body and HTTP status into a SendOutcome (decision 3). Pure. */
export function classifyMetaError(status: number, body: unknown, retryAfter: string | null): SendOutcome {
  const err = (body && typeof body === "object" ? (body as GraphError).error : undefined) ?? undefined;
  const code = typeof err?.code === "number" && Number.isFinite(err.code) ? err.code : null;
  const error = `meta ${code ?? `http ${status}`}: ${cleanText(err?.message ?? `HTTP ${status}`)}`;
  if (status === 429 || (code !== null && THROTTLE_CODES.has(code))) return { status: "throttled", error, retryAfterSec: retryAfterSec(retryAfter) };
  if (code !== null && (PERMANENT_CODES.has(code) || isTemplateCode(code))) return { status: "failed", error };
  if (status >= 500) return { status: "retry", error };
  return { status: "failed", error }; // any other 4xx will not succeed on a retry
}

/** Template components: an image header when the message carries one, then the body parameters. Pure. */
export function components(m: Pick<WhatsAppMessage, "params" | "image" | "buttons" | "link">): object[] {
  const out: object[] = [];
  if (m.image) out.push({ type: "header", parameters: [{ type: "image", image: { link: m.image } }] });
  if (m.params.length) out.push({ type: "body", parameters: m.params.map((text) => ({ type: "text", text })) });
  (m.buttons ?? []).forEach((payload, i) => out.push({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload }] }));
  // A "_link" template's one URL button comes after any quick replies (D105)
  if (m.link) out.push({ type: "button", sub_type: "url", index: String((m.buttons ?? []).length), parameters: [{ type: "text", text: m.link }] });
  return out;
}

export function metaDriver(cfg: { token: string; phoneNumberId: string; version: string; host?: "graph.facebook.com" | "api.dualhook.com"; fetchImpl?: typeof fetch }): WhatsAppDriver {
  const url = `https://${cfg.host ?? "graph.facebook.com"}/${encodeURIComponent(cfg.version)}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
  /** One POST to the messages endpoint; the answer as a SendOutcome. */
  async function post(body: string, timeoutMs: number): Promise<SendOutcome> {
    const doFetch = cfg.fetchImpl ?? fetch;
    let res: Response;
    try {
      res = await doFetch(url, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(timeoutOf(timeoutMs)),
      });
    } catch (e) {
      return networkOutcome("meta", e);
    }
    const json = await readJson(res);
    if (res.ok) {
      const id = (json as { messages?: { id?: unknown }[] } | undefined)?.messages?.[0]?.id;
      return typeof id === "string" && id.length <= 256 ? { status: "sent", providerMessageId: id } : { status: "sent" };
    }
    return classifyMetaError(res.status, json, res.headers.get("retry-after"));
  }
  return {
    name: "meta",
    /** A free-text answer in an open conversation (PLAN D83). */
    async sendText(m: WhatsAppText) {
      return post(JSON.stringify({ messaging_product: "whatsapp", to: waDigits(m.to), type: "text", text: { body: m.text, preview_url: false } }), m.timeoutMs);
    },
    async send(m) {
      const doFetch = cfg.fetchImpl ?? fetch;
      const body = JSON.stringify({
        messaging_product: "whatsapp",
        to: waDigits(m.to),
        type: "template",
        template: {
          name: m.name,
          language: { code: m.lang },
          ...(components(m).length ? { components: components(m) } : {}),
        },
      });
      let res: Response;
      try {
        res = await doFetch(url, {
          method: "POST",
          headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
          body,
          signal: AbortSignal.timeout(timeoutOf(m.timeoutMs)),
        });
      } catch (e) {
        return networkOutcome("meta", e);
      }
      const json = await readJson(res);
      if (res.ok) {
        const id = (json as { messages?: { id?: unknown }[] } | undefined)?.messages?.[0]?.id;
        // A 2xx is an accepted message even when the body could not be read.
        return typeof id === "string" && id.length <= 256 ? { status: "sent", providerMessageId: id } : { status: "sent" };
      }
      return classifyMetaError(res.status, json, res.headers.get("retry-after"));
    },
  };
}
