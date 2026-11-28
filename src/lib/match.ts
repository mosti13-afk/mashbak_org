import type { JobWithPoster, Profile } from "./types";

/*
 * Transparent, rule-based matching for "why this fits you" (spec 7.10), ported from H/06-source-code/src/lib/match.ts
 * (docs/plans/M3.md decision 10). No AI call: the reasons are facts the member can verify (a company they follow, a
 * managerial role matching a stated goal, colleagues inside). Change from the reference: fit() returns reason keys; the
 * page maps them to opportunitiesDict[locale].fit (the reference R table, moved verbatim).
 */
export const MGMT = /manag|lead|head|director|إدار|مدير|قياد|ניהול|מנהל|הובל|ראש צוות/i;

export type FitReason = "follow" | "mgmt" | "sector" | "insiders";

type FitJob = Pick<JobWithPoster, "company_id" | "is_managerial" | "title" | "description" | "insiders_count">;
type FitViewer = Pick<Profile, "career_goals" | "headline" | "years_experience" | "sector"> & Partial<Pick<Profile, "current_interests">>;

export function wantsManagement(v: FitViewer) {
  // Only what the member chose (UX review 13 Nov 2026, item 4): management as a goal, or the first management role as the
  // challenge. Years of experience without a manager title no longer count: a VP, an accountant and a career changer
  // were each told that a management role "fits your goal".
  return [...(v.career_goals ?? []), ...(v.current_interests ?? [])].some((g) => MGMT.test(g));
}

export function fit(j: FitJob, v: FitViewer, followed: string[]): { score: number; reasons: FitReason[] } {
  const wantsMgmt = wantsManagement(v);
  const sector = (v.sector ?? "").toLowerCase();
  const reasons: FitReason[] = [];
  let score = 0;
  if (j.company_id && followed.includes(j.company_id)) { reasons.push("follow"); score += 3; }
  if (j.is_managerial && wantsMgmt) { reasons.push("mgmt"); score += 2; }
  if (sector && `${j.title} ${j.description ?? ""}`.toLowerCase().includes(sector)) { reasons.push("sector"); score += 1; }
  const n = Math.min(j.insiders_count ?? 0, 3);
  if (n && reasons.length < 2) reasons.push("insiders");
  score += n;
  return { score, reasons: reasons.slice(0, 2) };
}

/** Ranks jobs by fit, highest first; ties keep the input order (newest first from the repo). */
export function rankJobs<J extends FitJob>(jobs: J[], v: FitViewer, followed: string[]) {
  return jobs.map((j, idx) => ({ j, idx, ...fit(j, v, followed) })).sort((a, z) => z.score - a.score || a.idx - z.idx);
}
