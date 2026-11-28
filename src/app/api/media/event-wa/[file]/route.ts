import { withService } from "@/server/db";
import { readObject } from "@/server/storage";
import { notFound } from "@/server/storage/http";
import { toCampaignImage } from "@/server/storage/images";
import { isObjectName } from "@/server/storage/names";

// The cover of a published event as JPEG (PLAN D84): Meta fetches it as the header image of the event WhatsApp
// messages and takes only JPEG or PNG, while covers are kept as WebP. Public like the cover itself (published events
// only). The last few conversions are kept in memory, since Meta may fetch the same image once per message.
export const dynamic = "force-dynamic";

const UUID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$/;
const cache = new Map<string, Buffer>();

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }): Promise<Response> {
  const m = UUID.exec((await ctx.params).file);
  if (!m) return notFound();
  const cover = (
    await withService((c) => c.query<{ cover_url: string | null }>("select cover_url from events where id = $1 and status = 'published'", [m[1]]))
  ).rows[0]?.cover_url;
  const prefix = `/api/media/event/${m[1]}/`;
  if (!cover?.startsWith(prefix)) return notFound();
  const name = `events/${m[1]}/${cover.slice(prefix.length)}`;
  if (!isObjectName(name)) return notFound();
  let jpg = cache.get(name);
  if (!jpg) {
    const obj = await readObject(name);
    if (!obj) return notFound();
    try {
      jpg = await toCampaignImage(Buffer.from(obj.body));
    } catch {
      return notFound();
    }
    if (cache.size >= 8) cache.delete(cache.keys().next().value as string);
    cache.set(name, jpg);
  }
  return new Response(new Uint8Array(jpg), {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" },
  });
}
