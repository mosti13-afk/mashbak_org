import { PitchRequestSchema } from "@/lib/schemas/ai";
import { guard, NO_STORE } from "@/server/ai/http";
import { draftPitch } from "@/server/ai/pitch";

// POST /api/mashbakni/pitch (docs/plans/M5.md section 2 "Routes", decision 16): the /api/mashbakni guards, then
// PitchRequestSchema; JSON { text, ai }. The template text (ai: false) when AI is off, at the cap or the daily limit, on a
// 20 s timeout, an error or a refusal; { text: "" } for a job the member cannot see.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const g = await guard(req, PitchRequestSchema);
  if ("error" in g) return g.error;
  const { locale, jobId, insiderId, requestId } = g.body;
  return Response.json(await draftPitch(g.viewer, jobId, insiderId, locale, requestId), { headers: NO_STORE });
}
