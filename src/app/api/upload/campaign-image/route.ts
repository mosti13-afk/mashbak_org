import { randomUUID } from "node:crypto";
import { SITE_URL } from "@/lib/env";
import { putObject } from "@/server/storage";
import { fail, logUploadError, noStore, readFileField, uploadGate } from "@/server/storage/http";
import { toCampaignImage } from "@/server/storage/images";

// Header image of a phone-list WhatsApp campaign (admin, PLAN D79): at most 8 MB in, JPEG out (Meta does not take
// WebP headers), stored as campaigns/<uuid>.jpg and served publicly by /api/media/campaign/<file> so Meta can fetch it.
// Returns the absolute URL the campaign payload carries.
export const dynamic = "force-dynamic";
const MAX = 8 * 1024 * 1024;

export async function POST(req: Request): Promise<Response> {
  const v = await uploadGate(req, MAX, { admin: true });
  if (v instanceof Response) return v;
  const file = await readFileField(req, "file", MAX);
  if (file instanceof Response) return file;
  let jpeg: Buffer;
  try {
    jpeg = await toCampaignImage(file.bytes);
  } catch {
    return fail("type");
  }
  try {
    const name = `${randomUUID()}.jpg`;
    await putObject(`campaigns/${name}`, jpeg, "image/jpeg");
    return Response.json({ ok: true, url: `${SITE_URL.replace(/\/+$/, "")}/api/media/campaign/${name}` }, { headers: noStore });
  } catch (e) {
    logUploadError("campaign-image", e);
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}
