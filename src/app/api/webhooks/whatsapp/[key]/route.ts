import { createHash, timingSafeEqual } from "node:crypto";
import { handleMetaWebhook } from "@/server/notify/webhook";
import { readCapped } from "@/server/notify/webhook-body";
import { dualhookFilter } from "@/server/notify/webhook-dualhook";

// WhatsApp webhooks through Dualhook's Webhook Override (PLAN D90): /api/webhooks/whatsapp/<path key>. Off (404) unless
// WHATSAPP_VIA=dualhook and the secret WHATSAPP_WEBHOOK_PATH_KEY are set. Meta signs these with Dualhook's app secret,
// so the checks are the path key (constant time), then size, then the payload's account and phone number
// (src/server/notify/webhook-dualhook.ts). GET answers Meta's subscription check with the same verify token as the
// signed route. Exempt from the staging gate like the signed route (src/proxy.ts matches the /api/webhooks/ prefix).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest();

type Ctx = { params: Promise<{ key: string }> };

/** The path key matches (constant time on digests), and the route is switched on. */
async function allowed(ctx: Ctx): Promise<boolean> {
  const want = process.env.WHATSAPP_WEBHOOK_PATH_KEY ?? "";
  if (process.env.WHATSAPP_VIA !== "dualhook" || want.length < 32) return false;
  const { key } = await ctx.params;
  return typeof key === "string" && key.length <= 256 && timingSafeEqual(sha(key), sha(want));
}

export async function GET(req: Request, ctx: Ctx): Promise<Response> {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN ?? "";
  if (!expected || !(await allowed(ctx))) return text("not found", 404);
  const q = new URL(req.url).searchParams;
  const token = q.get("hub.verify_token") ?? "";
  const challenge = q.get("hub.challenge") ?? "";
  if (q.get("hub.mode") === "subscribe" && token.length <= 512 && timingSafeEqual(sha(token), sha(expected)) && /^[A-Za-z0-9._~-]{1,128}$/.test(challenge)) {
    // Meta's own check code is digits; a relay may send letters too (17 Nov 2026), echoed as plain text only
    return text(challenge, 200);
  }
  return text("forbidden", 403);
}

export async function POST(req: Request, ctx: Ctx): Promise<Response> {
  if (!(await allowed(ctx))) return text("not found", 404);
  const bytes = await readCapped(req);
  if (!bytes) return text("too large", 413);
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return text("ok", 200);
  }
  // Only `messages` changes for our account and number are handled; the rest is dropped, 200 so Meta does not retry.
  // A message change for another account or number means a wrong setting: counts only in the log, never the payload.
  const f = dualhookFilter(payload, process.env.WHATSAPP_WABA_ID ?? "", process.env.WHATSAPP_PHONE_NUMBER_ID ?? "");
  if (!f.payload) {
    if (f.dropped) console.warn(JSON.stringify({ severity: "WARNING", message: "whatsapp webhook (dualhook) dropped", kept: 0, dropped: f.dropped }));
    return text("ok", 200);
  }
  try {
    await handleMetaWebhook(f.payload);
    return text("ok", 200);
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "whatsapp webhook (dualhook) failed", error: e instanceof Error ? e.message : String(e) }));
    return text("error", 500);
  }
}
