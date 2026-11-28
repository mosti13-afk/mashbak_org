import { JobLinkSchema } from "@/lib/schemas/job";
import { getViewer } from "@/lib/session";
import { hit } from "@/server/auth/rate-limit";
import { fetchJobFromLink } from "@/server/careers";
import { assertPublicUrl } from "@/server/careers/safe-fetch";
import { sameOrigin } from "@/server/request";

// POST /api/jobs/preview with JSON { url }: share a job from a link (A5; docs/plans/M4.md decision 7), ported from the
// reference GET route. POST keeps the URL out of access logs; same origin, an active member or admin session, 30 calls
// per member per hour, 12 s to read the page through the SSRF-safe fetcher. Answers { ok: true, job } or
// { ok: false, error: "url" | "rate" | "read" | "auth" | "origin" }.
// M4 review: the body is read with a 4 KB cap even when chunked (C12); one preview in flight per member (C9), a second
// concurrent call answers "rate".
export const dynamic = "force-dynamic";

const MAX_BODY = 4096;
/** Members with a preview in flight on this instance (C9). */
const inFlight = new Set<string>();

/** The request body as text, or null beyond MAX_BODY bytes (Content-Length is not trusted: chunked bodies have none). */
async function readBody(req: Request): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

type PreviewError = "url" | "rate" | "read" | "auth" | "origin";
const noStore = { "cache-control": "no-store" };
const STATUS: Record<PreviewError, number> = { url: 400, rate: 429, read: 200, auth: 401, origin: 403 };
const fail = (error: PreviewError) => Response.json({ ok: false, error }, { status: STATUS[error], headers: noStore });

export async function POST(req: Request): Promise<Response> {
  if (!sameOrigin(req)) return fail("origin");
  const v = await getViewer();
  if (!v || (v.status !== "active" && v.role !== "admin")) return fail("auth");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return fail("url");
  let body: unknown = null;
  try {
    const text = await readBody(req);
    if (text === null) return fail("url");
    body = JSON.parse(text);
  } catch { return fail("url"); }
  const r = JobLinkSchema.safeParse(body);
  if (!r.success) return fail("url");
  try { assertPublicUrl(r.data.url); } catch { return fail("url"); }
  if (inFlight.has(v.id)) return fail("rate");
  inFlight.add(v.id);
  try {
    if (!(await hit(`preview:${v.id}`, 30, 3600))) return fail("rate");
    const job = await fetchJobFromLink(r.data.url, { budgetMs: 12_000 });
    return job ? Response.json({ ok: true, job }, { headers: noStore }) : fail("read");
  } finally {
    inFlight.delete(v.id);
  }
}
