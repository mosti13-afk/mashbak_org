import type { L10n, Locale } from "@/i18n/config";
import { locales, tr } from "@/i18n/config";
import type { SiteSettings } from "./types";

/* Typed views over the live-style settings keys. Every text is a {ar,en,he} object. */

export interface Section {
  badgeText?: L10n;
  badgeIconSvg?: string;
  primaryColorTitle?: L10n;
  primaryColorTitle1?: L10n;
  secondaryColorTitle?: L10n;
  primaryColorTitle2?: L10n;
  description?: L10n;
}

export function txt(v: unknown, locale: Locale): string {
  if (v && typeof v === "object") return tr(v as L10n, locale);
  return typeof v === "string" ? v : "";
}

/**
 * One heading from the title parts a settings section stores (the old site coloured them separately). Some parts carry
 * their own spaces ("Our" + " Values") and some do not ("What makes" + "Mashbak"), so: one space between parts, never
 * two, and none before a part that is only closing punctuation ("stand out" + "?"). Text inside a part is left alone.
 * Parts come from settings JSON, so one that is not text (a number, null) is skipped rather than failing the page.
 */
export function joinTitle(...parts: unknown[]): string {
  let title = "";
  for (const part of parts) {
    const p = typeof part === "string" ? part.replace(/\s+/g, " ").trim() : "";
    if (!p) continue;
    title += title && !/^[?؟!.,،:;]+$/.test(p) ? ` ${p}` : p;
  }
  return title;
}

/**
 * A section's whole heading in one language. Each part is read in that language only: an empty part means "nothing
 * here" and must not borrow another language's word mid-heading (tr() would, and gave "قيمنا Values"). Only a heading
 * with no text at all in that language falls back, as a whole, in the same order as tr().
 */
export function sectionTitle(sec: Section | undefined, locale: Locale): string {
  if (!sec) return "";
  const parts = [sec.primaryColorTitle1 ?? sec.primaryColorTitle, sec.secondaryColorTitle, sec.primaryColorTitle2];
  for (const l of [locale, ...locales]) {
    // a part saved as a bare string (not a language object) counts in every language, as txt() read it
    const title = joinTitle(...parts.map((p: unknown) => (typeof p === "string" ? p : (p as L10n | undefined)?.[l])));
    if (title) return title;
  }
  return "";
}

export function hero(s: SiteSettings) {
  const h = s.HERO_SECTION ?? {};
  return h as Section & {
    primaryButtonText?: L10n; secondaryButtonText?: L10n; statsNumber?: string | L10n; statsLabel?: L10n;
    statsAvatars?: string[]; floatingAvatars?: string[];
    slides?: { title: L10n; highlight: L10n; description: L10n }[];
  };
}

export function contact(s: SiteSettings) {
  return (s.CONTACT_INFO ?? {}) as {
    headOfficeAddress?: L10n; headOfficeLocationUrl?: string; phoneNumber?: string; email?: string;
    whatsappUrl?: string; linkedInUrl?: string; instagramUrl?: string;
  };
}

export function workingHours(s: SiteSettings) {
  return (s.WORKING_HOURS ?? []) as { title: L10n; value: L10n; valueHexColor?: string }[];
}

/** The "coming soon" card for the annual conference is on (COMING_EVENT, D101). Off when the key is missing. */
export const comingEvent = (s: SiteSettings) => s.COMING_EVENT === true;

export function num(s: SiteSettings, key: string, fallback: number): number {
  const v = Number(s[key]);
  return Number.isFinite(v) ? v : fallback;
}

/** Splits "+450" into a display number that never contradicts itself across pages (bug report #1). */
export function memberCount(s: SiteSettings, live?: number, locale: Locale = "ar"): string {
  const fixed = txt(hero(s).statsNumber, locale);
  if (fixed) return fixed;
  return live ? `${live}` : "";
}

export interface HeroFacts { members: string; companies: string; since: string }

/** Hero facts (docs/plans/M2.md decision 13, Q23): admin-editable HERO_FACTS, falling back to the agreed defaults. */
export function heroFacts(s: SiteSettings, locale: Locale): HeroFacts {
  const f = (s.HERO_FACTS ?? {}) as { members?: L10n | string; companies?: L10n | string; since?: string | number };
  return {
    members: txt(f.members, locale) || txt(hero(s).statsNumber, locale) || "+500",
    companies: txt(f.companies, locale) || "+300",
    since: f.since ? String(f.since) : "2017",
  };
}
