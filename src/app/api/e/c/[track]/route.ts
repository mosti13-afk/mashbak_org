import { clickTarget, recordClick } from "@/server/notify/track";

// The button link in emails to members (PLAN D59): records the first click of that email, then sends the reader to
// the page. The target is a same-site path (clickTarget), answered as a relative Location, so this route cannot
// redirect to another site. No cookie is read or set. HEAD is not counted.
export const dynamic = "force-dynamic";

const headers = (req: Request) => ({
  location: clickTarget(new URL(req.url).searchParams.get("p")), "cache-control": "no-store, private", "x-robots-tag": "noindex",
});

export async function GET(req: Request, ctx: { params: Promise<{ track: string }> }): Promise<Response> {
  const { track } = await ctx.params;
  await recordClick(track, req.headers.get("user-agent"));
  return new Response(null, { status: 302, headers: headers(req) });
}

export function HEAD(req: Request): Response {
  return new Response(null, { status: 302, headers: headers(req) });
}
