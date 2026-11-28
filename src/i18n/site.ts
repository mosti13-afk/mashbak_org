import type { Locale } from "./config";
import data from "./messages/public-site.json";

/* Public site copy (H/03-content/public-site.json). */
export type SiteDict = typeof data.ar;
export const siteDict: Record<Locale, SiteDict> = data;
