import "server-only";
import type { z } from "zod";
import type { Profile } from "@/lib/types";
import { getViewer } from "@/lib/session";
import { sameOrigin } from "@/server/request";

// Shared guards of the three /api/mashbakni routes (docs/plans/M5.md section 2 "Routes"): same origin or 403, an active
// member or admin or 401, a body of at most 64 KB (413, read with the cap even when chunked), the schema or 400.

export const MAX_BODY = 64 * 1024;
export const NO_STORE = { "Cache-Control": "no-store" } as const;

const plain = (s: string, status: number) =>
  new Response(s, { status, headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } });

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

/** Runs the guards in order; either the viewer and the parsed body, or the error response. */
export async function guard<S extends z.ZodType>(req: Request, schema: S): Promise<{ viewer: Profile; body: z.output<S> } | { error: Response }> {
  if (!sameOrigin(req)) return { error: plain("forbidden", 403) };
  const viewer = await getViewer();
  if (!viewer || (viewer.status !== "active" && viewer.role !== "admin")) return { error: plain("unauthorized", 401) };
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return { error: plain("too large", 413) };
  const text = await readBody(req).catch(() => "");
  if (text === null) return { error: plain("too large", 413) };
  let json: unknown;
  try { json = JSON.parse(text); } catch { return { error: plain("bad request", 400) }; }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return { error: plain("bad request", 400) };
  return { viewer, body: parsed.data };
}

/** Error code for a failed provider call (lesson j: codes only, never messages or content). */
export function errorCode(e: unknown): string {
  const err = e as { name?: string; status?: number };
  if (err?.name === "AbortError" || err?.name === "APIUserAbortError" || err?.name === "TimeoutError") return "aborted";
  if (typeof err?.status === "number") return `api_${err.status}`;
  if (err?.name === "APIConnectionTimeoutError") return "timeout";
  if (err?.name === "APIConnectionError") return "network";
  return "error";
}

/** One JSON log line per AI call (lesson j): ids, counts, latency, cost, codes; never the prompt or the answer. */
export function logCall(f: {
  callId: string; kind: string; mode: string; provider?: string; stop?: string | null; usage?: { input_tokens?: number; output_tokens?: number;
  cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }; latencyMs: number; costUsd?: number; error?: string; status: string;
}): void {
  const line = {
    severity: f.status === "failed" ? "WARNING" : "INFO", message: "ai.call", callId: f.callId, kind: f.kind, mode: f.mode,
    provider: f.provider, status: f.status, stop: f.stop ?? undefined, in: f.usage?.input_tokens, out: f.usage?.output_tokens,
    cacheRead: f.usage?.cache_read_input_tokens ?? undefined, cacheWrite: f.usage?.cache_creation_input_tokens ?? undefined,
    latencyMs: f.latencyMs, costUsd: f.costUsd, error: f.error,
  };
  (f.status === "failed" ? console.warn : console.log)(JSON.stringify(line));
}
