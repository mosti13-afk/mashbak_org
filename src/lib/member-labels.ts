import { fieldsOf } from "./fields";
import type { Locale } from "@/i18n/config";
import copy from "@/i18n/messages/onboarding.json";
import places from "@/i18n/messages/place-names.json";
import { optionIndex, type OnboardingQuestion } from "./onboarding-answers";
import type { DropdownOption } from "./types";

// Stored list values in the page's language (review 16 Nov 2026, UX-03): a Hebrew or English page showed Arabic
// fields, cities and offers. The stored values stay as they are (Arabic keys, or the answer in the language the member
// answered in); only what is shown changes. A label an admin wrote in Admin > lists wins; then the names in
// place-names.json (fields of work and localities); a value with neither shows as stored.

/** An onboarding answer (a goal, a challenge, an offer of help) in the page's language, or the member's own words. */
export function answerIn(q: OnboardingQuestion, answer: string, locale: Locale): string {
  const i = optionIndex(q, answer);
  return i >= 0 ? copy[locale][q].options[i] ?? answer : answer;
}

type Kind = "WORK_SECTOR" | "CITY";
const GROUP: Record<Kind, "fields" | "cities"> = { WORK_SECTOR: "fields", CITY: "cities" };
// The file's keys write "a - b" as "a-b" (no spaced hyphen in copy), so stored keys are looked up the same way
const norm = (key: string) => key.trim().replace(/\s*-\s*/g, "-");

/** One stored value of a list in the page's language. */
export function listLabel(dropdowns: DropdownOption[], type: Kind, key: string | null | undefined, locale: Locale): string {
  if (!key) return "";
  const own = dropdowns.find((o) => o.type === type && o.key === key)?.label?.[locale];
  if (own) return own;
  const names = places[locale][GROUP[type]] as Record<string, string>;
  return names[norm(key)] ?? key;
}

/** A member's field of work and city in the page's language. */
export function placeLabels(dropdowns: DropdownOption[], m: { sector?: string | null; sector_2?: string | null; sector_3?: string | null; city?: string | null }, locale: Locale) {
  return { field: fieldLabel(dropdowns, m, locale), city: listLabel(dropdowns, "CITY", m.city, locale) };
}

/** A member's one to three fields of work (PLAN D107, D125) as one label in the page's language. */
export function fieldLabel(dropdowns: DropdownOption[], m: { sector?: string | null; sector_2?: string | null; sector_3?: string | null }, locale: Locale) {
  return fieldsOf(m).map((k) => listLabel(dropdowns, "WORK_SECTOR", k, locale)).filter(Boolean).join(locale === "ar" ? "، " : ", ");
}

/** The approved, active options of a list for a filter or a form, labelled in the page's language. */
export function listOptions(dropdowns: DropdownOption[], type: Kind, locale: Locale) {
  return dropdowns
    .filter((o) => o.type === type && o.is_active && o.status === "approved")
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((o) => ({ value: o.key, label: listLabel(dropdowns, type, o.key, locale) }));
}
