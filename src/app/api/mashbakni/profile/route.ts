import { ProfileRequestSchema } from "@/lib/schemas/ai";
import { guard, NO_STORE } from "@/server/ai/http";
import { suggestProfile } from "@/server/ai/profile";

// POST /api/mashbakni/profile (docs/plans/M5.md section 2 "Routes", decision 16; CL-14): the /api/mashbakni guards, then
// ProfileRequestSchema; JSON { headline, bio, ai }. The template (ai: false) on the same cases as the pitch and when the
// model's answer holds a number the input does not (inventedNumbers). A suggestion only: nothing is saved here.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const g = await guard(req, ProfileRequestSchema);
  if ("error" in g) return g.error;
  const { locale, requestId, ...input } = g.body;
  return Response.json(await suggestProfile(g.viewer, input, locale, requestId), { headers: NO_STORE });
}
