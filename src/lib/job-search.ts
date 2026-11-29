// "Are you open to job offers?" (PLAN D69, D104). Mostafa, 29 Nov 2026: the middle answer "only for something
// exceptional" is back, between yes and no. The order here is the order of the options in guidance.json
// (`next.jobSearch.options`). Pure.

export const JOB_SEARCH = ["yes", "maybe", "no"] as const;
export type JobSearch = (typeof JOB_SEARCH)[number];
export const isJobSearch = (x: unknown): x is JobSearch => (JOB_SEARCH as readonly string[]).includes(String(x));

/** The label of a saved answer, from the options in the reader's language; "" when nothing was answered. */
export const jobSearchLabel = (options: readonly string[], answer: string | null | undefined): string =>
  isJobSearch(answer) ? (options[JOB_SEARCH.indexOf(answer)] ?? "") : "";
