import { createHash, timingSafeEqual } from "node:crypto";
import { handleMetaWebhook, verifyMetaSignature } from "@/server/notify/webhook";
import { readCapped } from "@/server/notify/webhook-body";

// Meta WhatsApp webhook (docs/plans/M5.md decision 8): GET answers the subscription check, POST takes delivery
// statuses and opt-out replies. Order for POST: configured (else 404), size (256 KB, else 413), X-Hub-Signature-256
// over the raw body (else 401), then JSON.parse; always 200 after a valid signature so Meta does not retry forever,
// 500 only when the database failed (Meta retries; handled events are not repeated). Exempt from the staging gate in
// src/proxy.ts (Meta cannot send basic auth).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest();

export async function GET(req: Request): Promise<Response> {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN ?? "";
  if (!expected) return text("not configured", 404);
  const q = new URL(req.url).searchParams;
  const token = q.get("hub.verify_token") ?? "";
  const challenge = q.get("hub.challenge") ?? "";
  // Constant time on fixed-length digests; the challenge is echoed only as 1 to 64 digits.
  if (q.get("hub.mode") === "subscribe" && token.length <= 512 && timingSafeEqual(sha(token), sha(expected)) && /^\d{1,64}$/.test(challenge)) {
    return text(challenge, 200);
  }
  return text("forbidden", 403);
}

export async function POST(req: Request): Promise<Response> {
  const secret = process.env.WHATSAPP_APP_SECRET ?? "";
  if (!secret) return text("not configured", 404);
  const bytes = await readCapped(req);
  if (!bytes) return text("too large", 413);
  let raw: string;
  try {
    raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes); // valid UTF-8, so the HMAC over the string equals the bytes'
  } catch {
    return text("unauthorized", 401);
  }
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), secret)) return text("unauthorized", 401);
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return text("ok", 200); // signed but not JSON: nothing to do, and no retries
  }
  try {
    await handleMetaWebhook(payload);
    return text("ok", 200);
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "whatsapp webhook failed", error: e instanceof Error ? e.message : String(e) }));
    return text("error", 500);
  }
}
