import { readObject, storageDriver } from "@/server/storage";
import { notFound } from "@/server/storage/http";
import { verifyToken } from "@/server/storage/local";

// Local driver downloads (development and tests): the HMAC token stands in for a V4 signed URL (same 5-minute expiry).
// 404 when the bucket driver is active.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  if (storageDriver() !== "local") return notFound();
  const claims = verifyToken((await ctx.params).token);
  if (!claims) return notFound();
  const obj = await readObject(claims.name);
  if (!obj) return notFound();
  return new Response(new Uint8Array(obj.body), {
    headers: {
      "content-type": claims.contentType,
      "content-disposition": `attachment; filename="${claims.filename.replace(/[^\w.-]/g, "_")}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
