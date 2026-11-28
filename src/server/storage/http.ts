import "server-only";
import { getViewer } from "@/lib/session";
import type { Profile } from "@/lib/types";
import { hit } from "@/server/auth/rate-limit";
import { sameOrigin } from "@/server/request";

// Shared checks for the upload, media and CV routes (docs/plans/M3.md decision 9). Never logs file contents or names.

export type UploadError = "type" | "size" | "rate" | "auth" | "origin";
const STATUS: Record<UploadError, number> = { type: 415, size: 413, rate: 429, auth: 401, origin: 403 };

export const noStore = { "cache-control": "no-store" };

export function fail(error: UploadError, status = STATUS[error]): Response {
  return Response.json({ error }, { status, headers: noStore });
}

export const notFound = () => new Response(null, { status: 404, headers: noStore });

/** 302 to a (possibly relative) URL, never cached. */
export const redirectTo = (url: string) => new Response(null, { status: 302, headers: { location: url, ...noStore } });

/** Active member or admin session; null otherwise. */
export async function activeViewer(): Promise<Profile | null> {
  const v = await getViewer();
  return v && (v.status === "active" || v.role === "admin") ? v : null;
}

/** Common upload gate: same origin, session, size header, rate limit. Returns the viewer or an error response. */
export async function uploadGate(req: Request, maxBytes: number, opts: { admin?: boolean } = {}): Promise<Profile | Response> {
  if (!sameOrigin(req)) return fail("origin");
  const v = await activeViewer();
  if (!v) return fail("auth");
  if (opts.admin && v.role !== "admin") return fail("auth", 403);
  // A declared size over the limit is refused before reading; the body itself is capped in readFileField (R7).
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes + MULTIPART_SLACK) return fail("size");
  if (!(await hit(`upload:${v.id}`, 20, 3600))) return fail("rate");
  return v;
}

/** Multipart overhead allowed on top of the file limit (boundaries, part headers, small extra fields). */
const MULTIPART_SLACK = 64 * 1024;

/**
 * Reads the request body as bytes, stopping as soon as it exceeds limit (null then). Content-Length is only a hint:
 * a chunked body or a lying header is cut off here instead of being buffered whole by formData() (review R7).
 */
export async function readBodyCapped(req: Request, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

/** The multipart field as bytes, or an error response (missing field, too large). */
export async function readFileField(req: Request, field: string, maxBytes: number): Promise<{ bytes: Buffer; form: FormData } | Response> {
  let form: FormData;
  try {
    const body = await readBodyCapped(req, maxBytes + MULTIPART_SLACK);
    if (!body) return fail("size");
    form = await new Response(body, { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData();
  } catch {
    return fail("type", 400);
  }
  const f = form.get(field);
  if (!(f instanceof Blob) || f.size === 0) return fail("type", 400);
  if (f.size > maxBytes) return fail("size");
  const bytes = Buffer.from(await f.arrayBuffer());
  if (bytes.length > maxBytes) return fail("size");
  return { bytes, form };
}

export function logUploadError(route: string, e: unknown): void {
  console.error(JSON.stringify({ severity: "ERROR", message: `upload ${route} failed`, error: e instanceof Error ? e.message : "unknown" }));
}
