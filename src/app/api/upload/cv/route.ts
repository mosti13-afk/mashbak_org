import { randomUUID } from "node:crypto";
import { deleteObject, putObject } from "@/server/storage";
import { activeViewer, fail, logUploadError, noStore, readFileField, uploadGate } from "@/server/storage/http";
import { setCvFile } from "@/server/storage/profile-files";
import { extractCvText, saveCvText } from "@/server/storage/cv-text";
import { sameOrigin } from "@/server/request";

// PDF CV (docs/plans/M3.md decision 9, Q25 B): at most 5 MB, must start with %PDF-. Visible only to the insiders a
// member asks (through the referral) and to admins. A replaced CV that a referral still points at is kept.
export const dynamic = "force-dynamic";
const MAX = 5 * 1024 * 1024;

/** setCvFile returns the previous object only when no referral points at it (checked under the row lock, review R5). */
async function dropIfUnused(object: string | null): Promise<void> {
  if (!object) return;
  await deleteObject(object).catch((e) => logUploadError("cv delete", e));
}

export async function POST(req: Request): Promise<Response> {
  const v = await uploadGate(req, MAX);
  if (v instanceof Response) return v;
  const file = await readFileField(req, "file", MAX);
  if (file instanceof Response) return file;
  if (file.bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return fail("type");
  try {
    const object = `cvs/${v.id}/${randomUUID()}.pdf`;
    await putObject(object, file.bytes, "application/pdf");
    await dropIfUnused(await setCvFile(v.id, object));
    // Its text, for the member's own job matches and Mashbakni (PLAN D81); a failure here never fails the upload
    await saveCvText(v.id, object, await extractCvText(file.bytes)).catch((e) => logUploadError("cv text", e));
    return Response.json({ ok: true, url: "/api/cv/me" }, { headers: noStore });
  } catch (e) {
    logUploadError("cv", e);
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}

export async function DELETE(req: Request): Promise<Response> {
  if (!sameOrigin(req)) return fail("origin");
  const v = await activeViewer();
  if (!v) return fail("auth");
  try {
    await dropIfUnused(await setCvFile(v.id, null));
    await saveCvText(v.id, null, null).catch((e) => logUploadError("cv text remove", e));
    return Response.json({ ok: true, url: null }, { headers: noStore });
  } catch (e) {
    logUploadError("cv remove", e);
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}
