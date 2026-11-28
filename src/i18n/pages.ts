import type { Locale } from "./config";
import data from "./messages/site-pages.json";

/* Public pages copy written for V2 (docs/plans/M2.md decision 12): SEO titles, privacy policy, accessibility statement, extras. */
export type PagesDict = typeof data.ar;
export type SeoPage = keyof PagesDict["seo"];
export const pagesDict: Record<Locale, PagesDict> = data;
