import { readObject } from "@/server/storage";
import { notFound } from "@/server/storage/http";
import { isObjectName } from "@/server/storage/names";

// Campaign header images (PLAN D79): public, because Meta fetches them when it delivers the template; the random uuid
// name is the only way to find one, and they show only what the admin put in a message sent to people outside Mashbak.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }): Promise<Response> {
  const { file } = await ctx.params;
  const name = `campaigns/${file}`;
  if (!isObjectName(name)) return notFound();
  const obj = await readObject(name);
  if (!obj) return notFound();
  return new Response(new Uint8Array(obj.body), {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" },
  });
}
