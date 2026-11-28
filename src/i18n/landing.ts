import type { Locale } from "./config";
import data from "./messages/landing-page.json";

/* Landing page copy (H/03-content/landing-page.json). The hero demo uses illustrative names only (no real people or companies). */
export type LandingDict = typeof data.ar;
export const landingDict: Record<Locale, LandingDict> = data;
