import "server-only";
import type { SendOutcome } from "./types";

// Shared HTTP helpers for the Meta and Twilio drivers (docs/plans/M5.md decision 3). Pure.

/** Error codes of a fetch that failed before the request was written (DNS, connect, TLS): safe to retry. */
const NOT_SENT = new Set([
  "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "EADDRNOTAVAIL", "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_CONNECT", "CERT_HAS_EXPIRED", "DEPTH_ZERO_SELF_SIGNED_CERT", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "ERR_TLS_CERT_ALTNAME_INVALID",
  "SELF_SIGNED_CERT_IN_CHAIN",
]);

function codeOf(e: unknown): string | undefined {
  const x = e as { code?: unknown; cause?: { code?: unknown; cause?: { code?: unknown } } } | null;
  const c = x?.cause?.code ?? x?.cause?.cause?.code ?? x?.code;
  return typeof c === "string" ? c : undefined;
}

/** Linear, no PII: digit runs of 7 or more (phone numbers) are masked, then the text is cut (lesson j). */
export function cleanText(s: unknown, max = 160): string {
  return String(s ?? "").slice(0, max * 2).replace(/\d{7,}/g, "#").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * A fetch that threw: "retry" when the request never left (DNS, refused connection, TLS), else "unknown" (timeout,
 * abort or reset after it was written: the provider may have accepted it; decision 3, like email.ts review R10).
 */
export function networkOutcome(provider: string, e: unknown): SendOutcome {
  const code = codeOf(e);
  const name = (e as { name?: unknown } | null)?.name;
  const label = code ?? (typeof name === "string" ? name : "error");
  if (code && NOT_SENT.has(code)) return { status: "retry", error: `${provider} network ${label}: not sent` };
  return { status: "unknown", error: `${provider} network ${label}: no answer` };
}

/** Retry-After as seconds (delta-seconds or an HTTP date); undefined when absent or unreadable. */
export function retryAfterSec(v: string | null, now = Date.now()): number | undefined {
  if (!v || v.length > 64) return undefined;
  const t = v.trim();
  if (/^\d{1,6}$/.test(t)) return Number(t);
  const at = Date.parse(t);
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - now) / 1000));
}

/** Reads at most 64 KB of a response body and parses it as JSON; undefined when it is not JSON (lesson i). */
export async function readJson(res: Response): Promise<unknown> {
  try {
    const text = await res.text();
    if (text.length > 65_536) return undefined;
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Positive timeout for AbortSignal.timeout, at most 20 s. */
export const timeoutOf = (ms: number) => Math.max(1, Math.min(20_000, Math.floor(Number.isFinite(ms) ? ms : 10_000)));
