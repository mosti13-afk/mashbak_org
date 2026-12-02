import { locales, type Locale } from "@/i18n/config";
import copy from "@/i18n/messages/onboarding.json";

// Welcome page answers (product decision 11 Nov 2026). An answer is stored as its label in the member's language, and
// the three translations list the options in the same order, so an option is identified by its index in any language.

export type OnboardingQuestion = "goals" | "challenges" | "help";

/** The options that answer the question with "nothing" (UX review 13 Nov 2026, items 24 and 25): "Nothing specific right
 *  now" and "Not yet, I'm here to learn". They complete the question and are never saved, so the profile does not say
 *  "I can help with: not yet". */
export const NONE_OPTION: Partial<Record<OnboardingQuestion, number>> = { challenges: 8, help: 5 };
/** "Career mentoring" among the help options: a request to be a mentor, approved by an admin (13 Nov 2026). */
export const MENTORING_OPTION = 4;
/** "Finding a mentor" among the goals: the member may look for a mentor, and it is not shown as a label on the profile. */
export const MENTOR_GOAL = 4;
export const withoutNone = (q: OnboardingQuestion, ticked: number[]) => ticked.filter((i) => i !== NONE_OPTION[q]);

/** Option labels that were renamed: answers saved under the old label still count as that option. */
const RENAMED: Partial<Record<OnboardingQuestion, Record<string, number>>> = {
  help: { "دردشة قصيرة عن مجالي": 1 }, // تشبيك since 17 Nov 2026 (D91); migration 0036 renames saved answers too
};

/** The option this saved answer stands for, in any language, or -1 for the member's own words. */
export function optionIndex(q: OnboardingQuestion, answer: string): number {
  const old = RENAMED[q]?.[answer];
  if (old !== undefined) return old;
  for (const l of locales) {
    const i = copy[l][q].options.indexOf(answer);
    if (i >= 0) return i;
  }
  return -1;
}

/** The options to show ticked: every option saved, whatever the language it was saved in. */
export function savedOptions(q: OnboardingQuestion, saved: string[] | null | undefined): Set<number> {
  return new Set((saved ?? []).map((s) => optionIndex(q, s)).filter((i) => i >= 0));
}

/**
 * The answers after the welcome page is saved. The page shows every saved option as a ticked chip, so the ticked chips
 * replace them: an unticked option goes, and an option saved in another language stays once, in this language. The
 * member's own words, which the page does not show as chips, keep their place.
 */
export function replaceOptions(q: OnboardingQuestion, locale: Locale, saved: string[] | null | undefined, ticked: number[]): string[] {
  const options = copy[locale][q].options;
  const want = new Set(ticked.filter((i) => Number.isInteger(i) && i >= 0 && i < options.length));
  const out: string[] = [];
  const done = new Set<number>();
  for (const s of saved ?? []) {
    const i = optionIndex(q, s);
    if (i < 0) out.push(s);
    else if (want.has(i) && !done.has(i)) {
      out.push(options[i]);
      done.add(i);
    }
  }
  for (const i of want) if (!done.has(i)) out.push(options[i]);
  return out;
}

/** The help options a member can filter the directory by (15 Nov 2026): a referral, a short chat, a CV review, a mock
 *  interview. "Career mentoring" has its own filter (mentors an admin approved). */
export const HELP_FILTERS = [0, 1, 2, 3] as const;
/** One help option in every language: the answer is stored in the language the member answered in. */
export const helpOptionTexts = (i: number): string[] => locales.map((l) => copy[l].help.options[i]).filter(Boolean);
/**
 * What a member offers beyond the two answers nearly everyone ticks ("a referral at my company", "a short chat about
 * my field"). A list of cards that all carry those two reads as one repeated sentence (Mostafa, 15 Nov 2026), so a
 * card shows only the offers that tell members apart; the two common ones are a filter of the directory instead.
 */
export function distinctOffers(offers: string[] | null | undefined): string[] {
  return (offers ?? []).filter((o) => { const i = optionIndex("help", o); return i !== 0 && i !== 1 && i !== NONE_OPTION.help; });
}

/**
 * The challenges that fit a goal (PLAN D92, Mostafa 17 Nov 2026: the question showed nine answers, "too many"). After
 * the goal is chosen the challenge question shows only these, most likely first, then "Nothing specific right now" and
 * "Other". Indexes into the goals and the challenges options.
 */
const FIT: Record<number, number[]> = {
  0: [0, 1, 5, 2], // a new job: interviews, knowing someone inside, the CV, salary
  1: [3, 7, 2, 4], // management: the first management role, hiring, salary, language at work
  2: [1, 5, 0, 4], // changing field: knowing someone inside, the CV, interviews, language at work
  3: [6, 1, 4], // growing the network: time for it, knowing someone inside, language at work
  4: [4, 2, 6], // finding a mentor: language at work, salary, time for networking
  5: [6, 7], // helping other members: time for networking, hiring
  6: [2, 4, 6], // growing in the current role (PLAN D109): salary, language at work, time for networking
};
/** A goal in the member's own words only, or none yet */
const FIT_DEFAULT = [1, 0, 6, 4];

/** The challenge options to show for the chosen goals: one from each goal in turn, at most `max`, then any answer
 *  already ticked (`keep`) so a tick is never hidden. Never the "nothing" option, which the list shows by itself. */
export function challengesFor(goals: number[], keep: number[] = [], max = 4): number[] {
  const lists = goals.map((g) => FIT[g]).filter(Boolean);
  if (!lists.length) lists.push(FIT_DEFAULT);
  const out: number[] = [];
  for (let k = 0; out.length < max && lists.some((l) => k < l.length); k++) {
    for (const l of lists) if (k < l.length && !out.includes(l[k]) && out.length < max) out.push(l[k]);
  }
  for (const i of keep) if (i !== NONE_OPTION.challenges && !out.includes(i)) out.push(i);
  return out;
}
/** "A new job" among the goals: it answers "open to job offers?" with yes (PLAN D92) */
export const JOB_GOAL = 0;

