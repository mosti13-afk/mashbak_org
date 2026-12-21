import { fieldsOf } from "./fields";
import { isJobSearch, type JobSearch } from "./job-search";
import { MENTOR_GOAL, optionIndex, type OnboardingQuestion } from "./onboarding-answers";
import { profileCompletion } from "./profile-completion";
import { regionOf, type Region } from "./regions";
import type { Profile } from "./types";

/*
 * Community insights for the admin overview (PLAN D107, Mostafa 2 Dec 2026: "information ... for the admin to have
 * insights"). Counts over what active members wrote on their own profiles: who is in the community, what they are
 * looking for, what is hard, what they offer. Totals only, never a name, and nothing new is collected: every number
 * comes from a profile field the member filled in. Pure; the page passes the rows it already loads.
 */
type Row = Pick<Profile, "status" | "sector" | "city" | "career_goals" | "help_offers" | "open_to_mentoring" | "headline" | "bio" | "avatar_url" |
  "linkedin_url" | "company" | "company_id" | "years_experience" | "interests"> & {
  sector_2?: string | null; sector_3?: string | null; current_interests?: string[] | null; job_search?: string | null; mentor_requested_at?: string | null; mentee_requested_at?: string | null;
  expertise?: string[] | null; cv_file?: string | null; cv_url?: string | null;
};

export type Count<K = string> = { key: K; n: number };
export interface CommunityInsights {
  members: number;
  fields: Count[];                       // by WORK_SECTOR key, both fields of a member count
  goals: Count<number>[];                // option index of onboarding "goals"; -1 = in the member's own words
  challenges: Count<number>[];
  help: Count<number>[];
  jobSearch: Record<JobSearch | "unanswered", number>;
  regions: Count<Region | "other">[];
  mentors: { approved: number; requested: number; seeking: number };  // seeking: asked for a mentor (D108) or chose it as a goal
  profile: { average: number; complete: number };  // average completion percent; members at 80% or more
}

const tally = <K>(keys: K[]): Count<K>[] => {
  const m = new Map<K, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].map(([key, n]) => ({ key, n })).sort((a, z) => z.n - a.n || String(a.key).localeCompare(String(z.key)));
};
// one member counts once per option, however the answer was written
const answers = (rows: Row[], q: OnboardingQuestion, pick: (r: Row) => string[] | null | undefined) =>
  tally(rows.flatMap((r) => [...new Set((pick(r) ?? []).map((a) => optionIndex(q, a)))]));

/** Looking for a mentor: the profile switch (PLAN D108) or the goal "Finding a mentor" from the welcome questions. */
export const seeksMentor = (r: { mentee_requested_at?: string | null; career_goals?: string[] | null }) =>
  !!r.mentee_requested_at || (r.career_goals ?? []).some((g) => optionIndex("goals", g) === MENTOR_GOAL);

export function communityInsights(all: Row[]): CommunityInsights {
  const rows = all.filter((r) => r.status === "active");
  const pct = rows.map((r) => profileCompletion(r).percent);
  return {
    members: rows.length,
    fields: tally(rows.flatMap((r) => fieldsOf(r))),
    goals: answers(rows, "goals", (r) => r.career_goals),
    challenges: answers(rows, "challenges", (r) => r.current_interests),
    help: answers(rows, "help", (r) => r.help_offers),
    jobSearch: {
      yes: rows.filter((r) => r.job_search === "yes").length, maybe: rows.filter((r) => r.job_search === "maybe").length,
      no: rows.filter((r) => r.job_search === "no").length, unanswered: rows.filter((r) => !isJobSearch(r.job_search)).length,
    },
    regions: tally(rows.map((r) => regionOf(r.city) ?? ("other" as const))),
    mentors: { approved: rows.filter((r) => r.open_to_mentoring).length, requested: rows.filter((r) => !r.open_to_mentoring && !!r.mentor_requested_at).length, seeking: rows.filter(seeksMentor).length },
    profile: { average: pct.length ? Math.round(pct.reduce((a, b) => a + b, 0) / pct.length) : 0, complete: pct.filter((p) => p >= 80).length },
  };
}
