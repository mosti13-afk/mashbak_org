import "server-only";
import { isProduction } from "@/lib/env";
import { withService } from "@/server/db";
import { maskRecipient } from "./mask";

// Email goes out from the Microsoft 365 mailbox info@mashbak.org through Microsoft Graph (PLAN D17).
// Auth: an Entra ID app registration with the Mail.Send application permission, limited to that one
// mailbox, client-credentials flow. No mailbox password is ever used.

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Template key for the delivery log, e.g. "login_code". */
  template: string;
  memberId?: string | null;
};
export type SendStatus = "sent" | "failed" | "simulated";

export function allowListed(to: string): boolean {
  return (process.env.SEND_ALLOWLIST ?? "")
    .split(/[,;]/) // deploy.sh passes ";" because gcloud --set-env-vars splits on ","
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(to.toLowerCase());
}

export function graphConfigured(): boolean {
  return !!(process.env.MS_TENANT_ID && process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET && process.env.EMAIL_FROM);
}

/** Real sends need the Graph app credentials and either production or an allow-listed recipient (staging). */
export function emailMode(to: string): "real" | "simulated" {
  return graphConfigured() && (isProduction || allowListed(to)) ? "real" : "simulated";
}

let cachedToken: { value: string; expiresAt: number } | null = null;

/** Client-credentials token, cached until a minute before expiry. The fetch never outlives the caller's budget. */
async function graphToken(timeoutMs = 10_000): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch(`https://login.microsoftonline.com/${process.env.MS_TENANT_ID}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.MS_CLIENT_ID ?? "",
      client_secret: process.env.MS_CLIENT_SECRET ?? "",
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
    signal: AbortSignal.timeout(Math.max(1, Math.min(10_000, timeoutMs))),
  });
  if (!res.ok) throw new Error(`graph token ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
  return body.access_token;
}

export interface GraphMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string | null;
  /** Total budget in ms for the token and send requests together (default 10 s). */
  timeoutMs?: number;
}
export interface GraphResult {
  status: "sent" | "failed";
  error?: string;
  /** Seconds from the Retry-After header of an HTTP 429 answer. */
  retryAfterSec?: number;
  /** HTTP 429: the mailbox hit its send rate; the attempt does not count (docs/plans/M4.md decision 12). */
  throttled?: boolean;
  /** The sendMail request left but no answer came back (timeout, abort, dropped connection): Graph may have accepted
   *  it, so no quick retry (review R10). */
  unknown?: boolean;
}

/** Retry-After as seconds (delta-seconds or an HTTP date); undefined when absent or unreadable. */
export function parseRetryAfter(v: string | null, now = Date.now()): number | undefined {
  if (!v) return undefined;
  if (/^\d+$/.test(v.trim())) return Number(v.trim());
  const at = Date.parse(v);
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - now) / 1000));
}

/** One POST to /users/{from}/sendMail within the budget (token included). Never throws. */
async function postSendMail(body: string, contentType: string, budgetMs: number | undefined): Promise<GraphResult> {
  const end = Date.now() + Math.max(0, budgetMs ?? 10_000);
  const left = () => end - Date.now();
  let token: string;
  try {
    if (left() <= 0) return { status: "failed", error: "no time left" };
    token = await graphToken(left());
  } catch (e) {
    return { status: "failed", error: e instanceof Error ? e.message : String(e) };
  }
  if (left() <= 0) return { status: "failed", error: "no time left" };
  try {
    const from = process.env.EMAIL_FROM ?? "";
    const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(from)}/sendMail`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": contentType },
      body,
      signal: AbortSignal.timeout(Math.max(1, left())),
    });
    // Graph answers 202 Accepted; 429 means the mailbox hit its send rate (the outbox retries after Retry-After).
    if (res.status === 202) return { status: "sent" };
    const error = `graph sendMail ${res.status}: ${(await res.text()).slice(0, 300)}`;
    return res.status === 429
      ? { status: "failed", error, throttled: true, retryAfterSec: parseRetryAfter(res.headers.get("retry-after")) }
      : { status: "failed", error };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    // Any error once the sendMail request started (timeout, abort, socket hang up) leaves the outcome unknown (review R10).
    return { status: "failed", error, unknown: true };
  }
}

/** One sendMail call through Microsoft Graph (JSON, not saved to Sent Items). Never throws: failures come back as status "failed". */
export async function graphSend(m: GraphMessage): Promise<GraphResult> {
  const replyTo = m.replyTo || process.env.EMAIL_REPLY_TO;
  const body = JSON.stringify({
    message: {
      subject: m.subject,
      body: { contentType: "HTML", content: m.html },
      toRecipients: [{ emailAddress: { address: m.to } }],
      ...(replyTo ? { replyTo: [{ emailAddress: { address: replyTo } }] } : {}),
    },
    saveToSentItems: false,
  });
  return postSendMail(body, "application/json", m.timeoutMs);
}

/**
 * One sendMail call with a MIME message (base64 body, Content-Type text/plain), for List-Unsubscribe headers on bulk
 * mail behind EMAIL_LIST_UNSUBSCRIBE_HEADER (docs/plans/M4.md decision 13). MIME sends take no saveToSentItems, so
 * the mailbox keeps a copy in Sent Items (risk R2). Never throws.
 */
export async function graphSendMime(mime: string, timeoutMs?: number): Promise<GraphResult> {
  return postSendMail(Buffer.from(mime, "utf8").toString("base64"), "text/plain", timeoutMs);
}

/**
 * Sends one email from info@mashbak.org, or simulates it. Every attempt is logged (Cloud Logging JSON line and
 * message_log). Never throws: a failed send must not break the user's flow (docs/specs/04-notifications.md).
 */
export async function sendEmail(m: EmailMessage): Promise<SendStatus> {
  let status: SendStatus = "simulated";
  let error: string | null = null;
  if (emailMode(m.to) === "real") {
    const r = await graphSend(m);
    status = r.status;
    error = r.error ?? null;
  }
  console.log(JSON.stringify({ severity: status === "failed" ? "ERROR" : "INFO", message: `${status} email ${m.template} to ${maskRecipient(m.to)}`, error }));
  try {
    await withService((c) =>
      c.query("insert into message_log (channel, template, recipient, member_id, status, error) values ('email', $1, $2, $3, $4, $5)", [
        m.template,
        m.to,
        m.memberId ?? null,
        status,
        error,
      ]),
    );
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "message_log write failed", error: e instanceof Error ? e.message : String(e) }));
  }
  return status;
}
