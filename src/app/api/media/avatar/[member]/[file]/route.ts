import { readObject } from "@/server/storage";
import { activeViewer, fail, notFound } from "@/server/storage/http";
import { isObjectName } from "@/server/storage/names";

// Profile photos for signed-in members and admins (02-data-model rule 5). File names never repeat, so browsers may
// keep them for a year; private, so no shared cache holds them.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ member: string; file: string }> }): Promise<Response> {
  if (!(await activeViewer())) return fail("auth");
  const { member, file } = await ctx.params;
  const name = `avatars/${member}/${file}`;
  if (!isObjectName(name)) return notFound();
  const obj = await readObject(name);
  if (!obj) return notFound();
  return new Response(new Uint8Array(obj.body), {
    headers: { "content-type": obj.contentType, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}
