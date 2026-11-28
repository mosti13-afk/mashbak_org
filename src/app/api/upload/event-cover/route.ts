import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { deleteObject, putObject } from "@/server/storage";
import { fail, logUploadError, noStore, readFileField, uploadGate } from "@/server/storage/http";
import { toCover } from "@/server/storage/images";
import { mediaUrl, UUID } from "@/server/storage/names";
import { setEventCover } from "@/server/storage/profile-files";

// Event cover (admin, docs/plans/M3.md decision 9): at most 8 MB, kept whole (1600 px on the longer side), WebP. The event must exist.
export const dynamic = "force-dynamic";
const MAX = 8 * 1024 * 1024;

export async function POST(req: Request): Promise<Response> {
  const v = await uploadGate(req, MAX, { admin: true });
  if (v instanceof Response) return v;
  const file = await readFileField(req, "file", MAX);
  if (file instanceof Response) return file;
  const eventId = String(file.form.get("event_id") ?? "");
  if (!UUID.test(eventId)) return fail("type", 400);
  let webp: Buffer;
  try {
    webp = await toCover(file.bytes);
  } catch {
    return fail("type");
  }
  try {
    const object = `events/${eventId}/${randomUUID()}.webp`;
    await putObject(object, webp, "image/webp");
    const prev = await setEventCover(eventId, object, v.id);
    if (prev === undefined) {
      await deleteObject(object);
      return Response.json({ error: "not_found" }, { status: 404, headers: noStore });
    }
    if (prev) await deleteObject(prev).catch((e) => logUploadError("cover delete", e));
    try { revalidatePath("/", "layout"); } catch { /* outside a request (tests) */ }
    return Response.json({ ok: true, url: mediaUrl(object) }, { headers: noStore });
  } catch (e) {
    logUploadError("event-cover", e);
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}
