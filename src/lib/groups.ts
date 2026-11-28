import type { Program } from "./types";

/** The tag a group's posts carry (UX review 13 Nov 2026, item 27): the first part of the group's Arabic name
 *  ("نتAccount | ملتقى المحاسبين" gives "نتAccount"), the same in every language, so filtering works across them. */
export function groupTag(g: Pick<Program, "title" | "slug">): string {
  return ((g.title?.ar || g.title?.en || g.slug).split("|")[0] ?? g.slug).trim().slice(0, 40);
}
