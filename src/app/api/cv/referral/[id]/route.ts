import { repo } from "@/lib/data";
import { signedReadUrl } from "@/server/storage";
import { activeViewer, fail, notFound, redirectTo } from "@/server/storage/http";
import { UUID } from "@/server/storage/names";

// The CV a referral request was sent with (docs/plans/M3.md decision 9): allowed exactly when the session viewer can
// read the referral row under RLS (requester, chosen insider, the poster when no insider, admin). Others get 404.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!(await activeViewer())) return fail("auth");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return notFound();
  const cv = await repo.getReferralCv(id);
  if (cv?.cv_file) return redirectTo(await signedReadUrl(cv.cv_file, { filename: "cv.pdf", contentType: "application/pdf" }));
  if (cv?.cv_url) return redirectTo(cv.cv_url);
  return notFound();
}
