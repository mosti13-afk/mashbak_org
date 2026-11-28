import { recordOpen } from "@/server/notify/track";

// The 1 px image in emails to members (PLAN D59): records the first open of that email, then answers with a
// transparent GIF. No cookie is read or set. HEAD and other methods are not counted.
export const dynamic = "force-dynamic";

const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const HEADERS = { "content-type": "image/gif", "content-length": String(GIF.length), "cache-control": "no-store, private", "x-robots-tag": "noindex" };

export async function GET(req: Request, ctx: { params: Promise<{ track: string }> }): Promise<Response> {
  const { track } = await ctx.params;
  await recordOpen(track, req.headers.get("user-agent"));
  return new Response(GIF, { status: 200, headers: HEADERS });
}

export function HEAD(): Response {
  return new Response(null, { status: 200, headers: HEADERS });
}
