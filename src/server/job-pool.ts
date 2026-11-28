import { repo } from "@/lib/data";
import { jobSearchTerms } from "@/lib/recommend";
import { cvTextFor } from "@/server/storage/cv-text";
import type { JobWithPoster, Profile } from "@/lib/types";

/**
 * The jobs recommendations are picked from, for the home page and the jobs page alike (UX review 13 Nov 2026, item 21:
 * the two pages showed different lists): the open jobs at followed companies, the newest 150, and the jobs whose title
 * names the member's role, field or a stated interest, however old (a product manager's eight jobs were all older than
 * the newest 150; 14 Nov 2026: the field and the interests are also looked up by the words job titles use for them).
 * Without the member's own posts.
 */
export async function jobPool(v: Pick<Profile, "id" | "headline" | "interests" | "sector" | "bio"> & { cv_text?: string | null }, followed: string[]): Promise<JobWithPoster[]> {
  const lists = await Promise.all([
    followed.length ? repo.listJobs({ viewerId: v.id, companyIds: followed, limit: 8 }) : Promise.resolve([]),
    repo.listJobs({ viewerId: v.id, limit: 150 }),
    ...jobSearchTerms(v).map((q) => repo.listJobs({ viewerId: v.id, q, limit: 40 }).catch(() => [])),
  ]);
  return [...new Map(lists.flat().filter((j) => j.is_open !== false && j.posted_by !== v.id).map((j) => [j.id, j])).values()];
}

/** The member as the job recommendations read them (D78, D81): the profile, the industry of the member's own company
 *  and the text of their CV (private; read once from the PDF). */
export async function jobViewer<V extends Pick<Profile, "id" | "company_id">>(v: V): Promise<V & { company_sector: string | null; cv_text: string }> {
  const [c, cv] = await Promise.all([v.company_id ? repo.getCompany(v.company_id).catch(() => null) : null, cvTextFor(v.id)]);
  return { ...v, company_sector: c?.sector ?? null, cv_text: cv };
}
