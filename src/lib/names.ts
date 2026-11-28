import type { Locale } from "@/i18n/config";

// A member's name in a language (review 16 Nov 2026, CON-07): one rule for every page, email and message, the same as
// displayName in lib/format.ts. Arabic pages lead with the Arabic name; English and Hebrew pages with the name in Latin
// letters (members write it themselves), else the Arabic one. Before this, ten places picked the name inline and a
// Hebrew email greeted with the Arabic name while the Hebrew app greeted with the English one.

type Named =
  | { full_name_ar?: string | null; full_name_en?: string | null }
  | { name_ar?: string | null; name_en?: string | null };

export function nameFor(p: Named | null | undefined, locale: Locale): string {
  if (!p) return "";
  const ar = ("full_name_ar" in p ? p.full_name_ar : "name_ar" in p ? p.name_ar : null) ?? "";
  const en = ("full_name_en" in p ? p.full_name_en : "name_en" in p ? p.name_en : null) ?? "";
  return (locale === "ar" ? ar.trim() || en.trim() : en.trim() || ar.trim());
}
