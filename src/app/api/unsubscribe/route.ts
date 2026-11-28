import { isLocale } from "@/i18n/config";
import { SITE_URL } from "@/lib/env";
import { applyUnsubscribe, readUnsubscribeToken } from "@/server/notify/unsubscribe";

// /api/unsubscribe?t= (docs/plans/M4.md decision 13). POST is the RFC 8058 one-click endpoint that mail clients call
// from the List-Unsubscribe-Post header: no session, no origin check, idempotent, 200 (400 for a bad token). GET
// (?t=&l=) redirects 303 to the confirmation page, so opening the link never unsubscribes by itself. The staging
// basic-auth gate skips this path (src/proxy.ts).
export const dynamic = "force-dynamic";

const noStore = { "cache-control": "no-store" };

export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const l = q.get("l") ?? "";
  const locale = isLocale(l) ? l : "ar";
  const t = (q.get("t") ?? "").slice(0, 200);
  return new Response(null, {
    status: 303,
    headers: { location: `${SITE_URL.replace(/\/$/, "")}/${locale}/unsubscribe?t=${encodeURIComponent(t)}`, ...noStore },
  });
}

export async function POST(req: Request): Promise<Response> {
  const parsed = readUnsubscribeToken(new URL(req.url).searchParams.get("t") ?? "");
  if (!parsed) return Response.json({ ok: false }, { status: 400, headers: noStore });
  try {
    const ok = await applyUnsubscribe(parsed.memberId, parsed.category);
    return Response.json({ ok }, { status: ok ? 200 : 400, headers: noStore });
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "one-click unsubscribe failed", error: e instanceof Error ? e.message : String(e) }));
    return Response.json({ ok: false }, { status: 500, headers: noStore });
  }
}
