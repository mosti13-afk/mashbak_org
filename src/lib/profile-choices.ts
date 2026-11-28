import { locales, type Locale } from "@/i18n/config";
import edit from "@/i18n/messages/profile-edit.json";
import onboarding from "@/i18n/messages/onboarding.json";
import { MENTORING_OPTION, NONE_OPTION, optionIndex, replaceOptions, type OnboardingQuestion } from "./onboarding-answers";

// The profile's chosen answers (PLAN D91, Mostafa 17 Nov 2026: "instead of writing ... a few blocks to choose from, and
// another one's like other, which is I can write"). Goals, challenges and help use the onboarding options; interests
// use the list in profile-edit.json. An option is stored as its label in the member's language and recognised in any
// language by its place in the list; "Other" holds the member's own words, separated by commas. Pure.

export type ChoiceQuestion = OnboardingQuestion | "interests";

/** Options shown as blocks on the profile, as indexes into the question's list. Help leaves out mentoring (a request
 *  an admin approves, which has its own switch) and "not yet". */
export function profileOptions(q: ChoiceQuestion, labels: string[]): number[] {
  return labels.map((_, i) => i).filter((i) => !(q === "help" && (i === MENTORING_OPTION || i === NONE_OPTION.help)) && !(q === "challenges" && i === NONE_OPTION.challenges));
}

const interestIndex = (answer: string) => {
  for (const l of locales) {
    const i = edit[l].interestOptions.indexOf(answer);
    if (i >= 0) return i;
  }
  return -1;
};
const indexOf = (q: ChoiceQuestion, answer: string) => (q === "interests" ? interestIndex(answer) : optionIndex(q, answer));

/** The options ticked for what is saved, and the saved words that are no option (shown in "Other"). */
export function splitSaved(q: ChoiceQuestion, saved: readonly string[] | null | undefined): { ticked: Set<number>; own: string[] } {
  const ticked = new Set<number>();
  const own: string[] = [];
  for (const s of saved ?? []) {
    const i = indexOf(q, s);
    if (i >= 0) ticked.add(i); else if (s.trim()) own.push(s.trim());
  }
  return { ticked, own };
}

/** The member's own words from an "Other" field: split at commas (Latin and Arabic) and lines, trimmed, no repeats.
 *  Words already saved (`kept`) that still appear in the text stay whole, commas and length included, so saving the
 *  profile does not cut up an older answer (review 17 Nov 2026). */
export function ownWords(text: unknown, max = 80, kept: readonly string[] = []): string[] {
  let rest = String(text ?? "");
  const whole: string[] = [];
  // Only as a whole item: at the start or end, or between commas or lines, never inside longer words (review 17 Nov)
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const k of [...kept].map((x) => x.trim()).filter((x) => x.length >= 2).sort((a, b) => b.length - a.length)) {
    const item = new RegExp(`(^|[,،\\n])\\s*${esc(k)}\\s*(?=[,،\\n]|$)`);
    if (item.test(rest)) { whole.push(k); rest = rest.replace(item, "$1\n"); }
  }
  const split = rest.split(/[,،\n]+/).map((s) => s.replace(/\s+/g, " ").trim().slice(0, max)).filter((s) => s.length >= 2);
  const order = (w: string) => { const i = String(text ?? "").indexOf(w); return i < 0 ? Infinity : i; };
  return [...new Set([...whole, ...split])].sort((a, b) => order(a) - order(b));
}

/** What to save: the ticked options shown on the profile, in the member's language, then their own words (`saved`:
 *  what is stored now, so its own words are kept whole); at most `limit` items. */
export function chosen(q: ChoiceQuestion, locale: Locale, ticked: unknown[], other: unknown, limit: number, saved: readonly string[] | null = null): string[] {
  const list = q === "interests" ? edit[locale].interestOptions : null;
  const shown = new Set(profileOptions(q, list ?? onboarding[locale][q as OnboardingQuestion].options));
  const idx = ticked.map(Number).filter((i) => Number.isInteger(i) && i >= 0);
  const labels = list ? idx.filter((i) => i < list.length && shown.has(i)).map((i) => list[i]) : replaceOptions(q as OnboardingQuestion, locale, [], idx.filter((i) => shown.has(i)));
  return [...new Set([...labels, ...ownWords(other, 80, splitSaved(q, saved).own)])].slice(0, limit);
}
