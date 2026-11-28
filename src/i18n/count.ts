import counts from "@/i18n/messages/counts.json";
import type { Locale } from "@/i18n";

/* A number with its noun in the right grammatical form (product review 11 Nov 2026: "13 سنوات", "1 ردود" and
   "ساعد 1 أعضاء" read as machine text). Arabic has six forms (zero, one, two, 3 to 10, 11 to 99, hundreds), Hebrew
   three, English two; Intl.PluralRules picks the form and counts.json holds the words. */

export type CountNoun = keyof (typeof counts)["ar"];
type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const rules: Record<Locale, Intl.PluralRules> = { ar: new Intl.PluralRules("ar"), en: new Intl.PluralRules("en"), he: new Intl.PluralRules("he") };

export function count(locale: Locale, noun: CountNoun, n: number): string {
  const forms = counts[locale][noun] as Forms;
  const tpl = (n === 0 && forms.zero) || forms[rules[locale].select(n)] || forms.other;
  return tpl.replace("{n}", String(n));
}

/**
 * What an event says about its seats (UX review 13 Nov 2026, item 1: "200 seats left" told every visitor that the room
 * was empty). "N seats left" only when 10 or fewer remain; otherwise "N registered" from 5 registrations; else
 * nothing. A full event is said by the caller, which also knows about the waitlist.
 */
export function seatNote(locale: Locale, capacity: number | null | undefined, registered: number): string | null {
  const left = capacity ? Math.max(0, capacity - registered) : null;
  if (left !== null && left > 0 && left <= 10) return count(locale, "seat", left);
  if (left !== 0 && registered >= 5) return count(locale, "registered", registered);
  return null;
}
