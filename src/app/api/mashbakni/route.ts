import { ChatRequestSchema } from "@/lib/schemas/ai";
import { chatResponse } from "@/server/ai/chat";
import { guard } from "@/server/ai/http";

// POST /api/mashbakni (docs/plans/M5.md section 2 "Routes", decisions 10 to 13): same origin or 403; active member or
// admin or 401; body at most 64 KB (413); ChatRequestSchema or 400; reserveAiCall(chat). A refused reservation answers
// 200 text with the localized message and X-Mashbakni-Limit: off | daily | cap | duplicate; otherwise the answer streams
// as text/plain through the link filter, stops when the member stops (request aborted) or after 90 s, then settles.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const g = await guard(req, ChatRequestSchema);
  if ("error" in g) return g.error;
  return chatResponse(g.viewer, g.body, req.signal);
}
