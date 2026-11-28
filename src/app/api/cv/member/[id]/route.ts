import { signedReadUrl } from "@/server/storage";
import { activeViewer, fail, notFound, redirectTo } from "@/server/storage/http";
import { UUID } from "@/server/storage/names";
import { profileCv } from "@/server/storage/profile-files";

// Any member's CV, for admins only (Q25 B).
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const v = await activeViewer();
  if (!v) return fail("auth");
  if (v.role !== "admin") return fail("auth", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return notFound();
  const cv = await profileCv(id);
  if (cv?.cv_file) return redirectTo(await signedReadUrl(cv.cv_file, { filename: "cv.pdf", contentType: "application/pdf" }));
  if (cv?.cv_url) return redirectTo(cv.cv_url);
  return notFound();
}
