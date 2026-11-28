import { randomUUID } from "node:crypto";
import { deleteObject, putObject } from "@/server/storage";
import { sameOrigin } from "@/server/request";
import { activeViewer, fail, logUploadError, noStore, readFileField, uploadGate } from "@/server/storage/http";
import { toAvatar } from "@/server/storage/images";
import { mediaUrl } from "@/server/storage/names";
import { setAvatar } from "@/server/storage/profile-files";

// Profile photo (docs/plans/M3.md decision 9, Q25 B): any image sharp can read, at most 8 MB in; automatic 512 x 512
// crop, WebP, metadata stripped. The previous photo is deleted after the profile points at the new one. DELETE removes
// the member's own photo (the profile falls back to the initials), with the same guards as the CV route's DELETE.
export const dynamic = "force-dynamic";
const MAX = 8 * 1024 * 1024;

export async function POST(req: Request): Promise<Response> {
  const v = await uploadGate(req, MAX);
  if (v instanceof Response) return v;
  const file = await readFileField(req, "file", MAX);
  if (file instanceof Response) return file;
  let webp: Buffer;
  try {
    webp = await toAvatar(file.bytes);
  } catch {
    return fail("type");
  }
  try {
    const object = `avatars/${v.id}/${randomUUID()}.webp`;
    await putObject(object, webp, "image/webp");
    const prev = await setAvatar(v.id, object);
    if (prev) await deleteObject(prev).catch((e) => logUploadError("avatar delete", e));
    return Response.json({ ok: true, url: mediaUrl(object) }, { headers: noStore });
  } catch (e) {
    logUploadError("avatar", e);
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}

export async function DELETE(req: Request): Promise<Response> {
  if (!sameOrigin(req)) return fail("origin");
  const v = await activeViewer();
  if (!v) return fail("auth");
  try {
    const prev = await setAvatar(v.id, null);
    if (prev) await deleteObject(prev).catch((e) => logUploadError("avatar delete", e));
    return Response.json({ ok: true, url: null }, { headers: noStore });
  } catch (e) {
    logUploadError("avatar remove", e);
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}
