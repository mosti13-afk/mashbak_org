import type { Locale } from "@/i18n/config";
import onboarding from "@/i18n/messages/onboarding.json";
import edit from "@/i18n/messages/profile-edit.json";
import { optionIndex, type OnboardingQuestion } from "./onboarding-answers";
import type { CompletionItem } from "./profile-completion";
import type { Profile } from "./types";

// The profile in parts (PLAN D92, Mostafa 17 Nov 2026: the one long form was "too crowded", and a label on every field
// saying who sees it was "too distracting"). The profile page is a short list in two groups, said once each: what
// members see, and what stays private (the member, the Mashbak team and Mashbakni). A line opens one part on its own
// short page (/app/profile/edit/<part>) with one Save. Pure.
// PLAN D93 (Mostafa 22 Nov 2026: nine parts were still "too many things"): five parts. Members see the name and work,
// the bio with the areas of expertise, and how the member helps. Private: what the member is looking for (goals, job
// search, challenges and interests, which members no longer see), and the CV with the phone.

export const PUBLIC_SECTIONS = ["basics", "about", "help"] as const;
export const PRIVATE_SECTIONS = ["looking", "contact"] as const;
export const PROFILE_SECTIONS = [...PUBLIC_SECTIONS, ...PRIVATE_SECTIONS] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];
export const isProfileSection = (s: unknown): s is ProfileSection => (PROFILE_SECTIONS as readonly string[]).includes(String(s));
export const isPublicSection = (s: ProfileSection) => (PUBLIC_SECTIONS as readonly string[]).includes(s);

/** The parts of D92 that were folded into another part: an old link or bookmark opens the part that holds them now. */
export const MOVED_SECTIONS: Record<string, ProfileSection> = { work: "basics", goals: "looking", challenges: "looking", cv: "contact" };

/** Where a missing item of the completion bar is filled in (PLAN D81): the bar opens that part. */
export const COMPLETION_SECTION: Record<CompletionItem, ProfileSection> = {
  role: "basics", field: "basics", city: "basics", years: "basics", linkedin: "basics", companyLink: "basics", photo: "basics",
  bio: "about", expertise: "about", help: "help", interests: "looking", cv: "contact",
};

/** A saved answer in the reader's language: an option is stored as its label in the language it was chosen in. */
export function localAnswer(q: OnboardingQuestion | "interests", answer: string, locale: Locale): string {
  if (q === "interests") {
    for (const l of Object.keys(edit) as Locale[]) {
      const i = edit[l].interestOptions.indexOf(answer);
      if (i >= 0) return edit[locale].interestOptions[i] ?? answer;
    }
    return answer;
  }
  const i = optionIndex(q, answer);
  return i >= 0 ? (onboarding[locale][q].options[i] ?? answer) : answer;
}

type P = Pick<Profile, "full_name_ar" | "full_name_en" | "headline" | "company" | "bio" | "expertise" | "interests" | "help_offers" | "career_goals" | "current_interests"
  | "job_fields" | "job_roles" | "job_search" | "cv_file" | "cv_url" | "phone" | "job_regions" | "job_modes" | "job_types">;

/**
 * One line saying what a part holds now, for the list; "" when the part is empty (the list then offers to add it).
 * `labels`: the job field names and the "PDF uploaded" text, in the reader's language.
 */
export function sectionSummary(s: ProfileSection, v: P, locale: Locale, labels: { name: string; jobField: (k: string) => string; cv: string; jobPref?: (k: string) => string }): string {
  const sep = locale === "ar" ? "، " : ", ";
  const list = (q: OnboardingQuestion | "interests", a: string[] | null | undefined) => (a ?? []).map((x) => localAnswer(q, x, locale)).filter(Boolean);
  switch (s) {
    case "basics": return [labels.name, v.headline, v.company].map((x) => x?.trim()).filter(Boolean).join(" · ");
    case "about": return (v.bio ?? "").replace(/\s+/g, " ").trim() || (v.expertise ?? []).join(sep);
    case "help": return list("help", v.help_offers).join(sep);
    // what the member wants first (goals), then the work they look for, then challenges and interests
    // the work preferences (PLAN D95: region, work mode, employment type) stand with the work they look for
    case "looking": return [...list("goals", v.career_goals), ...(v.job_fields ?? []).map(labels.jobField), ...(v.job_roles ?? []),
      ...(labels.jobPref ? [...(v.job_regions ?? []), ...(v.job_modes ?? []), ...(v.job_types ?? [])].map(labels.jobPref) : []),
      ...list("challenges", v.current_interests), ...list("interests", v.interests)].filter(Boolean).join(sep);
    // the CV first, then the number
    // The number keeps its left-to-right order inside an Arabic or Hebrew line (isolate marks around it)
    case "contact": return [v.cv_file || v.cv_url ? labels.cv : "", v.phone ? `\u2066${v.phone}\u2069` : ""].filter(Boolean).join(" · ");
  }
}
