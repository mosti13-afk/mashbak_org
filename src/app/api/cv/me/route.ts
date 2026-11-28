import { signedReadUrl } from "@/server/storage";
import { activeViewer, fail, notFound, redirectTo } from "@/server/storage/http";
import { profileCv } from "@/server/storage/profile-files";

// The member's own CV: 302 to a 5-minute signed link (or to the CV link when no PDF was uploaded).
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const v = await activeViewer();
  if (!v) return fail("auth");
  const cv = await profileCv(v.id);
  if (cv?.cv_file) return redirectTo(await signedReadUrl(cv.cv_file, { filename: "cv.pdf", contentType: "application/pdf" }));
  if (cv?.cv_url) return redirectTo(cv.cv_url);
  return notFound();
}
