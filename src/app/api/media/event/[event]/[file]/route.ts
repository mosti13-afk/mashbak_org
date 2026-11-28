import { readObject } from "@/server/storage";
import { activeViewer, notFound } from "@/server/storage/http";
import { isObjectName } from "@/server/storage/names";
import { eventStatus } from "@/server/storage/profile-files";

// Event covers: anyone while the event is published or cancelled (public event pages show covers, M2; a cancelled
// event keeps its public page, review 16 Nov 2026 SEO-12), admins otherwise (drafts).
export const dynamic = "force-dynamic";
const PUBLIC = new Set(["published", "cancelled"]);

export async function GET(_req: Request, ctx: { params: Promise<{ event: string; file: string }> }): Promise<Response> {
  const { event, file } = await ctx.params;
  const name = `events/${event}/${file}`;
  if (!isObjectName(name)) return notFound();
  const ev = await eventStatus(event);
  if (!ev) return notFound();
  const status = ev.status;
  if (!PUBLIC.has(status)) {
    const v = await activeViewer();
    if (v?.role !== "admin") return notFound();
  } else if (ev.closed && !(await activeViewer())) {
    // A closed group's event is not public: its cover is for signed-in members (code review of PR #40)
    return notFound();
  }
  const obj = await readObject(name);
  if (!obj) return notFound();
  return new Response(new Uint8Array(obj.body), {
    headers: {
      "content-type": obj.contentType,
      "cache-control": ev.closed ? "private, no-store" : status === "published" ? "public, max-age=86400" : status === "cancelled" ? "public, max-age=3600" : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
