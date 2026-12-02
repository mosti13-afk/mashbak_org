import type { Profile } from "./types";

/*
 * How complete a profile is (Mostafa, 15 Nov 2026, PLAN D81: "for your profile to be complete you have to add the CV,
 * the about me and all the other things"; the more the profile says, the better the jobs and people we suggest).
 * In the order that helps the matching most. "Link to your company" counts only for a member who named a company
 * (a member between jobs could never finish it). The areas of expertise count since PLAN D93. Pure.
 */
export const COMPLETION_ITEMS = ["role", "field", "bio", "expertise", "cv", "interests", "help", "city", "years", "photo", "linkedin", "companyLink"] as const;
export type CompletionItem = (typeof COMPLETION_ITEMS)[number];

type P = Pick<Profile, "headline" | "sector" | "bio" | "expertise" | "cv_file" | "cv_url" | "interests" | "help_offers" | "city" | "years_experience" | "avatar_url" | "linkedin_url" | "company" | "company_id">;

export function profileCompletion(p: P): { percent: number; missing: CompletionItem[]; total: number } {
  const has = (x: unknown) => (Array.isArray(x) ? x.length > 0 : typeof x === "string" ? x.trim().length > 0 : x !== null && x !== undefined);
  const real = (url: string | null | undefined) => has(url) && !/^\/avatars\/(female|male)\.svg$/.test(url ?? "");
  const state: [CompletionItem, boolean][] = [
    ["role", has(p.headline)], ["field", has(p.sector)], ["bio", has(p.bio)], ["expertise", has(p.expertise)], ["cv", has(p.cv_file) || has(p.cv_url)],
    ["interests", has(p.interests)], ["help", has(p.help_offers)], ["city", has(p.city)], ["years", p.years_experience !== null && p.years_experience !== undefined],
    ["photo", real(p.avatar_url)], ["linkedin", has(p.linkedin_url)],
    ...(has(p.company) ? [["companyLink", has(p.company_id)] as [CompletionItem, boolean]] : []),
  ];
  const done = state.filter(([, ok]) => ok).length;
  return { percent: Math.round((done / state.length) * 100), missing: state.filter(([, ok]) => !ok).map(([k]) => k), total: state.length };
}

/*
 * What the member's own profile lacks before a تشبيك request (PLAN D106): the three things the other member looks at
 * before answering, in the order they are filled in. The request form names them and links to the part that holds the
 * first one; the request is never blocked. Pure.
 */
export const REQUEST_READY_ITEMS = ["photo", "role", "help"] as const satisfies readonly CompletionItem[];

export function requestReadiness(p: P): CompletionItem[] {
  const { missing } = profileCompletion(p);
  return REQUEST_READY_ITEMS.filter((k) => missing.includes(k));
}
