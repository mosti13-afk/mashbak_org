import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n";

// Page titles in the member area (review 16 Nov 2026, A11Y-02, WCAG 2.4.2): every page had the site's default title,
// so a screen reader announced the same words after every move. Each page names itself with the words already on its
// h1; the locale layout's template adds « | مشبك».

type Params = { params: Promise<{ locale: string }> };

/** The locale of a member page's params (an unknown one reads as Arabic; the page itself answers 404). */
export async function localeOf(params: Promise<{ locale: string }>): Promise<Locale> {
  const { locale } = await params;
  return isLocale(locale) ? locale : "ar";
}

/** `generateMetadata` for a page whose title is a fixed word: `export const generateMetadata = memberTitle((l) => S[l].events)`. */
export function memberTitle(pick: (locale: Locale) => string) {
  return async ({ params }: Params): Promise<Metadata> => ({ title: pick(await localeOf(params)) });
}
