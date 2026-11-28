import "server-only";
import { cleanText, networkOutcome, readJson, retryAfterSec, timeoutOf } from "./http";
import type { SendOutcome, SmsDriver, VerifyChannel, VerifyCheck, VerifyStart } from "./types";

// Twilio SMS (Messages API) and Twilio Verify (docs/plans/M5.md decisions 1, 3 and 9), called with fetch on fixed
// hosts, Basic auth. Never throw. Credentials are read where used, never exported.

/** SMS body cap in code points (decision: at most 320 characters, cut on a code point boundary). */
export const SMS_MAX = 320;
/** Throttled: Twilio's "too many requests" (decision 3). */
const THROTTLE_CODES = new Set([20429]);
/** Permanent: invalid number, unreachable, unsubscribed (STOP), not a mobile, invalid parameter, max send attempts. */
const PERMANENT_CODES = new Set([21211, 21408, 21610, 21614, 60200, 60203]);

interface TwilioError { code?: unknown; message?: unknown }

/** Linear: at most `max` code points, never splitting a surrogate pair. */
export function cutCodePoints(s: string, max: number): string {
  let out = "";
  let n = 0;
  for (const ch of s) {
    if (n++ >= max) break;
    out += ch;
  }
  return out;
}

export function classifyTwilioError(status: number, body: unknown, retryAfter: string | null): SendOutcome {
  const b = (body && typeof body === "object" ? body : {}) as TwilioError;
  const code = typeof b.code === "number" && Number.isFinite(b.code) ? b.code : null;
  const error = `twilio ${code ?? `http ${status}`}: ${cleanText(b.message ?? `HTTP ${status}`)}`;
  if (status === 429 || (code !== null && THROTTLE_CODES.has(code))) return { status: "throttled", error, retryAfterSec: retryAfterSec(retryAfter) };
  if (code !== null && PERMANENT_CODES.has(code)) return { status: "failed", error };
  if (status >= 500) return { status: "retry", error };
  return { status: "failed", error };
}

const basic = (sid: string, token: string) => `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`;

async function post(url: string, auth: string, form: Record<string, string>, timeoutMs: number, doFetch: typeof fetch): Promise<Response> {
  return doFetch(url, {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(timeoutOf(timeoutMs)),
  });
}

export function twilioSmsDriver(cfg: { sid: string; token: string; messagingServiceSid?: string; from?: string; fetchImpl?: typeof fetch }): SmsDriver {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.sid)}/Messages.json`;
  const auth = basic(cfg.sid, cfg.token);
  const sender: Record<string, string> = cfg.messagingServiceSid ? { MessagingServiceSid: cfg.messagingServiceSid } : { From: cfg.from ?? "" };
  return {
    name: "twilio",
    async send(m) {
      let res: Response;
      try {
        res = await post(url, auth, { ...sender, To: m.to, Body: cutCodePoints(m.body, SMS_MAX) }, m.timeoutMs, cfg.fetchImpl ?? fetch);
      } catch (e) {
        return networkOutcome("twilio", e);
      }
      const json = await readJson(res);
      if (res.ok) {
        const sid = (json as { sid?: unknown } | undefined)?.sid;
        return typeof sid === "string" && sid.length <= 64 ? { status: "sent", providerMessageId: sid } : { status: "sent" };
      }
      return classifyTwilioError(res.status, json, res.headers.get("retry-after"));
    },
  };
}

function verifyConfig() {
  const sid = process.env.TWILIO_ACCOUNT_SID ?? "";
  const token = process.env.TWILIO_AUTH_TOKEN ?? "";
  const service = process.env.TWILIO_VERIFY_SERVICE_SID ?? "";
  if (!sid || !token || !service) return null;
  return { auth: basic(sid, token), base: `https://verify.twilio.com/v2/Services/${encodeURIComponent(service)}` };
}

/** Starts a Twilio Verify verification (the code goes out by SMS or WhatsApp; Twilio keeps it). Never throws. */
export async function twilioVerifyStart(to: string, channel: VerifyChannel, timeoutMs: number): Promise<VerifyStart> {
  const cfg = verifyConfig();
  if (!cfg) return { ok: false, error: "failed" };
  if (channel !== "sms" && channel !== "whatsapp") return { ok: false, error: "invalid" }; // lesson k
  try {
    const res = await post(`${cfg.base}/Verifications`, cfg.auth, { To: to, Channel: channel }, timeoutMs, fetch);
    if (res.ok) return { ok: true };
    const json = (await readJson(res)) as TwilioError | undefined;
    const code = typeof json?.code === "number" ? json.code : null;
    if (res.status === 429 || code === 20429 || code === 60203) return { ok: false, error: "rate" };
    if (code === 60200 || code === 21211 || code === 21614 || code === 60205 || code === 21408) return { ok: false, error: "invalid" };
    return { ok: false, error: "failed" };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Checks a code with Twilio Verify: approved, wrong (still pending), expired (404: expired, used or cancelled), failed. */
export async function twilioVerifyCheck(to: string, code: string, timeoutMs: number): Promise<VerifyCheck> {
  const cfg = verifyConfig();
  if (!cfg) return "failed";
  try {
    const res = await post(`${cfg.base}/VerificationCheck`, cfg.auth, { To: to, Code: code }, timeoutMs, fetch);
    const json = (await readJson(res)) as { status?: unknown } | undefined;
    if (res.status === 404) return "expired";
    if (!res.ok) return "failed";
    if (json?.status === "approved") return "approved";
    if (json?.status === "pending") return "wrong";
    return json?.status === "canceled" || json?.status === "expired" ? "expired" : "failed";
  } catch {
    return "failed";
  }
}
