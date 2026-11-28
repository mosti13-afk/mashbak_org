import { z } from "zod";
import { recordEvent } from "@/server/analytics";
import { sameOrigin } from "@/server/request";

// Cookieless analytics beacon (docs/plans/M2.md decision 5). Same-origin only, bodies up to 1 KB, no cookies and no
// X-Forwarded-For read. application_submitted is recorded on the server only, so the beacon cannot send it.
export const dynamic = "force-dynamic";

const Body = z.object({
  e: z.enum(["page_view", "application_started", "application_step2", "application_step3"]).default("page_view"),
  p: z.string().max(200),
  r: z.string().max(500).optional(),
});

const NO_STORE = { "cache-control": "no-store" };
const status = (code: number) => new Response(null, { status: code, headers: NO_STORE });

export async function POST(req: Request): Promise<Response> {
  if (!sameOrigin(req)) return status(403);
  if (Number(req.headers.get("content-length") ?? 0) > 1024) return status(413);
  const text = await req.text().catch(() => "");
  if (text.length > 1024) return status(413);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return status(400);
  }
  const b = Body.safeParse(json);
  if (!b.success) return status(400);
  await recordEvent({ event: b.data.e, path: b.data.p, referrer: b.data.r ?? null, userAgent: req.headers.get("user-agent") ?? "", host: req.headers.get("host") });
  return status(204);
}

const notAllowed = () => new Response(null, { status: 405, headers: { ...NO_STORE, allow: "POST" } });
export { notAllowed as GET, notAllowed as PUT, notAllowed as PATCH, notAllowed as DELETE };
