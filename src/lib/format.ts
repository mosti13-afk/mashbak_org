import type { Locale } from "@/i18n/config";
import type { Profile, MiniProfile } from "./types";

const TZ = "Asia/Jerusalem";
const INTL_LOCALE: Record<Locale, string> = { ar: "ar-u-nu-latn", en: "en-GB", he: "he-IL" };

/** Intl locale tag per page locale. Arabic keeps Western digits 0 to 9 (Q29 c). */
export function intlLocale(locale: Locale): string {
  return INTL_LOCALE[locale];
}

const yearIn = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric" }).format(d);
/** The year of a date when it is not this year in Asia/Jerusalem ("2027"), else "". */
export function otherYear(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = yearIn(d);
  return y === yearIn(new Date()) ? "" : y;
}

/** A date. Asked with an hour it keeps the 24-hour clock in every locale (CON-06, 16 Nov 2026: Arabic defaulted to
    "07:00 م" where every other screen says 19:00); prefer fmtDateTime for a date with its time.
    A day and a month asked without a year mean this year: a date in another year gets its year (audit 22 Nov 2026, B3:
    in November the conference of 15 January 2027 read as "Friday, 15 January"). */
export function fmtDate(iso: string, locale: Locale, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) {
  const clock = opts.hour !== undefined && opts.hour12 === undefined && opts.hourCycle === undefined ? { hour12: false } : {};
  const year = opts.year === undefined && opts.day !== undefined && opts.month !== undefined && otherYear(iso) ? { year: "numeric" as const } : {};
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, ...opts, ...year, ...clock }).format(new Date(iso));
}
export function fmtTime(iso: string, locale: Locale) {
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}
/**
 * A date and its time, the one shape for "when" (CON-06): "الخميس، 19 نوفمبر · 19:00". The date part takes `dateOpts`
 * (no hour or minute; they are dropped), the time is always 24-hour. In markup wrap the time in `dir="ltr"` when it
 * stands alone; inside this string the digits already read left to right.
 */
export function fmtDateTime(iso: string, locale: Locale, dateOpts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the time parts are dropped on purpose
  const { hour, minute, second, hour12, hourCycle, ...date } = dateOpts;
  return `${fmtDate(iso, locale, date)} · ${fmtTime(iso, locale)}`;
}
export function fmtDayMonth(iso: string, locale: Locale) {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, day: "numeric" }).format(d);
  const month = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, month: "short" }).format(d);
  const weekday = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, weekday: "long" }).format(d);
  return { day, month, weekday };
}
/**
 * The words beside a date tile (the tile shows the day and the month): the weekday, "الخميس". For a date in another
 * year the whole date with its year, "الجمعة، 15 يناير 2027", because the tile has no room for a year (B3).
 */
export function fmtTileDay(iso: string, locale: Locale) {
  return otherYear(iso)
    ? fmtDate(iso, locale, { weekday: "long", day: "numeric", month: "long" })
    : new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, weekday: "long" }).format(new Date(iso));
}
export function fmtRelative(iso: string, locale: Locale) {
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return fmtDate(iso, locale);
}
/** datetime-local input value in Israel time (a machine value, so a fixed en-CA tag rather than the page locale) */
export function toLocalInput(iso: string) {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(d).reduce<Record<string, string>>((a, p) => ((a[p.type] = p.value), a), {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour === "24" ? "00" : parts.hour}:${parts.minute}`;
}
/** Israel's UTC offset in ms at instant ms (whole minutes). */
const jerusalemOffset = (ms: number) => Date.parse(toLocalInput(new Date(ms).toISOString()) + ":00Z") - Math.floor(ms / 60000) * 60000;
/**
 * Parse a datetime-local value as Israel time. Two passes (review R9): the offset is taken again at the corrected
 * instant, because the offset at "wall time read as UTC" is wrong for the hours next to a DST change. An ambiguous
 * wall time (the repeated hour in autumn) resolves to standard time; a missing one (the skipped spring hour) moves
 * forward by an hour.
 */
export function fromLocalInput(v: string) {
  const wall = Date.parse(`${v}:00Z`);
  const first = jerusalemOffset(wall);
  let at = wall - first;
  const second = jerusalemOffset(at);
  if (second !== first) at = wall - second;
  return new Date(at).toISOString();
}

export function displayName(p: Pick<Profile, "full_name_ar" | "full_name_en"> | MiniProfile, locale: Locale) {
  return locale === "ar" ? p.full_name_ar || p.full_name_en : p.full_name_en || p.full_name_ar;
}
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
}
export function waLink(phone: string, text: string) {
  return `https://wa.me/${phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(text)}`;
}
export function profileStrength(p: Profile) {
  const fields = [p.avatar_url, p.headline, p.company, p.sector, p.city, p.bio, p.phone, p.linkedin_url, p.career_goals.length ? 1 : null, p.years_experience];
  return Math.round((fields.filter(Boolean).length / fields.length) * 100);
}
