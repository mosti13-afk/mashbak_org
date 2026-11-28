import { withService } from "@/server/db";
import { readObject } from "@/server/storage";
import { notFound } from "@/server/storage/http";
import { isObjectName } from "@/server/storage/names";
import { toShareCard } from "@/server/storage/share-card";

// The share image of a public event page (review 16 Nov 2026, SEO-03): its cover, whole, on a 1200x630 white JPEG, so
// previews show the poster instead of a cropped strip. Public like the cover itself (published and cancelled events,
// whose pages are public); robots.txt allows /api/media/event-og/. The last few cards are kept in memory.
export const dynamic = "force-dynamic";

const FILE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$/;
const cache = new Map<string, Buffer>();

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }): Promise<Response> {
  const m = FILE.exec((await ctx.params).file);
  if (!m) return notFound();
  const cover = (
    await withService((c) =>
      c.query<{ cover_url: string | null }>("select e.cover_url from events e where e.id = $1 and e.status in ('published', 'cancelled') and not exists (select 1 from programs p where p.id = e.program_id and p.is_group and p.group_closed)", [m[1]]),
    )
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
      jpg = await toShareCard(Buffer.from(obj.body));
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
