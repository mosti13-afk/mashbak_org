import type { Locale } from "./config";
import data from "./messages/app-shell-navigation.json";

/* App shell and navigation copy (H/03-content/app-shell-navigation.json). */
export type ShellDict = typeof data.ar;
export const shellDict: Record<Locale, ShellDict> = data;
