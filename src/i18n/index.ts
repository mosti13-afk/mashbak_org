import type { Locale } from "./config";
import data from "./messages/app-dictionary.json";

/** Main app dictionary (copy from H/03-content/app-dictionary.json). */
export type Dict = typeof data.ar;

const dicts: Record<Locale, Dict> = data;

export function getDict(locale: Locale): Dict {
  return dicts[locale] ?? dicts.ar;
}

export * from "./config";
