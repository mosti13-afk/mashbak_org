import { notFound } from "next/navigation";
import { getDict, isLocale, type Locale } from "@/i18n";

export type LocaleParams = { params: Promise<{ locale: string }> };
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function pageLocale(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { locale: locale as Locale, t: getDict(locale as Locale) };
}

export function sp(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

/** Rows one "Show more" step adds to a long member list (jobs, directory), and the last step a page takes. */
export const LIST_STEP = 300;
const MAX_MORE = 4;

/**
 * Window of a "Show more" list from its `more` query parameter (a whole number from 0 to 4; above 4 counts as 4,
 * anything else as 0): `size` rows are shown, and the repo is asked for `fetch` (one row more) so that
 * `hasMore(rows returned)` knows whether a next step exists without a count query. No next step after the last one.
 */
export function listWindow(raw: string | undefined, step = LIST_STEP, maxMore = MAX_MORE) {
  const more = /^\d{1,3}$/.test(raw ?? "") ? Math.min(Number(raw), maxMore) : 0;
  const size = step * (more + 1);
  return { more, size, fetch: size + 1, hasMore: (rows: number) => rows > size && more < maxMore };
}

/** What a member sees before "Show more" on a phone (member experience review, 13 Nov 2026: 300 jobs were 47 screens
 *  long). The same 1,500 rows stay reachable: 75 steps of 20 jobs, 50 steps of 30 members. */
export const JOBS_STEP = 20;
export const JOBS_MORE = 74;
export const MEMBERS_STEP = 30;
export const MEMBERS_MORE = 49;

/** Orders each block of `step` rows on its own, so rows already shown keep their place when "Show more" adds rows. */
export function orderBlocks<T>(rows: T[], order: (block: T[]) => T[], step = LIST_STEP): T[] {
  const out: T[] = [];
  for (let i = 0; i < rows.length; i += step) out.push(...order(rows.slice(i, i + step)));
  return out;
}

/** Rows on one page of an Admin list (site review, 13 Nov 2026: Admin jobs was 127 phone screens and 3.4 MB of HTML). */
export const ADMIN_PAGE = 30;

/**
 * One page of an Admin list from its `page` query parameter (a whole number from 1; anything else, or a page past
 * the end, counts as the nearest valid page). `from` and `to` are the 1-based positions of the first and last row shown.
 */
export function pageSlice<T>(rows: T[], raw: string | undefined, size = ADMIN_PAGE) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = /^\d{1,6}$/.test(raw ?? "") ? Math.min(Math.max(Number(raw), 1), pages) : 1;
  const start = (page - 1) * size;
  const shown = rows.slice(start, start + size);
  return { page, pages, total: rows.length, from: shown.length ? start + 1 : 0, to: start + shown.length, rows: shown };
}
