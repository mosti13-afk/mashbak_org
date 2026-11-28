import type { Metadata } from "next";
import { locales, tr, type Locale } from "@/i18n/config";
import { pagesDict, type SeoPage } from "@/i18n/pages";
import { SITE_URL } from "@/lib/env";
import { fmtDate, fmtTime } from "@/lib/format";
import type { EventWithStats } from "@/lib/types";

// Per-page SEO metadata (docs/plans/M2.md decision 7; docs/specs/06-design-i18n.md "SEO").
// Every URL is absolute, so the result does not depend on metadataBase.

export const SITE_NAME: Record<Locale, string> = { ar: "مشبك", en: "Mashbak", he: "משבק" };
const OG_LOCALE: Record<Locale, string> = { ar: "ar_IL", en: "en_US", he: "he_IL" };

const base = () => SITE_URL.replace(/\/+$/, "");
/** The site's one Organization node (SEO-11): home pages and event organizers point to it. */
const ORG_ID = () => `${base()}/#organization`;

/** Absolute URL of a public page: `${SITE_URL}/<locale><path>` (path "/" is the locale home). */
export function localeUrl(locale: Locale, path: string): string {
  return `${base()}/${locale}${path === "/" ? "" : path}`;
}

/**
 * Shortens a description to at most `max` characters without cutting a sentence (review 16 Nov 2026, SEO-09): at the last
 * sentence end that fits, else at the last comma (ending with "."), else at the last space (ending with "."). Never "...".
 */
export function clip(text: string, max = 160): string {
  const s = text.replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const head = s.slice(0, max - 1);
  let end = -1;
  for (const m of head.matchAll(/[.!?؟](?=\s|$)/g)) end = m.index;
  if (end > max / 3) return head.slice(0, end + 1).trim();
  const comma = Math.max(head.lastIndexOf("،"), head.lastIndexOf(","));
  if (comma > max / 3) return `${head.slice(0, comma).trim()}.`;
  const space = head.lastIndexOf(" ");
  return `${(space > max / 2 ? head.slice(0, space) : head.slice(0, max - 2)).trim().replace(/[,،:;]$/, "")}.`;
}

/**
 * The language an event is written in, when it was written once (12 Nov 2026: the admin form copies one text to the
 * three languages): Arabic letters make it Arabic, else Hebrew letters Hebrew, else English. Null when the event has
 * three different texts (SEO-01).
 */
export function eventLang(e: Pick<EventWithStats, "title">): Locale | null {
  const t = e.title as unknown as Partial<Record<Locale, string>> | string | null;
  if (!t || typeof t !== "object") return null;
  const [ar, en, he] = [t.ar ?? "", t.en ?? "", t.he ?? ""].map((x) => x.trim());
  if (!ar || ar !== en || ar !== he) return null;
  return /[؀-ۿ]/.test(ar) ? "ar" : /[֐-׿]/.test(ar) ? "he" : "en";
}

/** The share image of a public event (SEO-03): a 1200x630 JPEG of its cover when the cover is kept by us. */
export function eventShareImage(e: Pick<EventWithStats, "id" | "cover_url">): { image: string; imageWidth: number; imageHeight: number } | { image?: string } {
  if (e.cover_url?.startsWith(`/api/media/event/${e.id}/`)) return { image: `/api/media/event-og/${e.id}.jpg`, imageWidth: 1200, imageHeight: 630 };
  return { image: e.cover_url ?? undefined };
}

/**
 * path starts with "/" and excludes the locale ("/" for home, "/our_programs/career-boost"). `lang`: the page exists in
 * one language only (an event written once, SEO-01): every locale URL names that language's URL as canonical, with no
 * language alternates. `imageWidth` and `imageHeight` are given when known (SEO-16); the default card is 1200x630.
 */
export function pageMetadata(o: {
  locale: Locale; path: string; title: string; description: string; image?: string; imageWidth?: number; imageHeight?: number;
  noindex?: boolean; lang?: Locale | null;
}): Metadata {
  const url = (l: Locale) => localeUrl(l, o.path);
  const image = o.image ?? `/og/${o.locale}.png`;
  const imageUrl = /^https?:\/\//.test(image) ? image : `${base()}${image}`;
  const size = o.image ? (o.imageWidth && o.imageHeight ? { width: o.imageWidth, height: o.imageHeight } : {}) : { width: 1200, height: 630 };
  const description = clip(o.description, 160); // Google cuts a description at about 155 to 160 characters
  const own = o.lang ?? o.locale;
  return {
    // The home title already carries the brand; other pages get the layout template "%s | <brand>".
    title: o.path === "/" ? { absolute: o.title } : o.title,
    description,
    alternates: o.lang
      ? { canonical: url(o.lang) }
      : { canonical: url(o.locale), languages: { ...Object.fromEntries(locales.map((l) => [l, url(l)])), "x-default": url("ar") } },
    openGraph: {
      type: "website",
      siteName: SITE_NAME[own],
      locale: OG_LOCALE[own],
      ...(o.lang ? {} : { alternateLocale: locales.filter((l) => l !== o.locale).map((l) => OG_LOCALE[l]) }),
      url: url(own),
      title: o.title,
      description,
      images: [{ url: imageUrl, ...size, alt: SITE_NAME[own] }],
    },
    twitter: { card: "summary_large_image", title: o.title, description, images: [imageUrl] },
    ...(o.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

/** Metadata of a static public page from site-pages.json seo.<page>. */
export function staticPageMetadata(locale: Locale, page: SeoPage, path: string): Metadata {
  const s = pagesDict[locale].seo[page];
  return pageMetadata({ locale, path, title: s.title, description: s.description });
}

/** Absolute URL of a path on this site ("/media/x.jpg"), or the value itself when it is already absolute. */
export function absoluteUrl(path: string): string {
  return /^https?:\/\//.test(path) ? path : `${base()}${path.startsWith("/") ? "" : "/"}${path}`;
}

/**
 * Description of a public event page: the event's own text, or, when it has none, one sentence with its name, date
 * and place (site review, 13 Nov 2026: event pages reached Google with an empty description).
 */
export function eventDescription(e: Pick<EventWithStats, "title" | "description" | "location" | "is_online" | "starts_at">, locale: Locale): string {
  const own = tr(e.description, locale).replace(/\s+/g, " ").trim();
  if (own.length >= 70) return clip(own, 160);
  const m = pagesDict[locale].eventMeta;
  const when = `${fmtDate(e.starts_at, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} ${fmtTime(e.starts_at, locale)}`;
  const vars: Record<string, string> = { title: tr(e.title, locale), when, where: e.is_online ? m.online : tr(e.location, locale) };
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
  if (!own) return clip(fill(m.fallback), 160);
  // A short own text gets the date and place after it (SEO-10: D52 promised 70 to 160 characters on every page)
  return clip(`${/[.!?؟]$/.test(own) ? own : `${own}.`} ${fill(m.fallback.replace(/^\{title\}[:،,]?\s*/, ""))}`, 160);
}

/**
 * Description of a program page: its summary; a summary under 70 characters gets one sentence saying whose program it
 * is, so no page reaches a search result with a one-line description.
 */
export function programDescription(summary: string, locale: Locale): string {
  const own = summary.replace(/\s+/g, " ").trim();
  if (own.length >= 70) return clip(own, 160);
  const suffix = pagesDict[locale].programMeta.suffix;
  return clip(own ? `${/[.!?؟]$/.test(own) ? own : `${own}.`} ${suffix}` : suffix, 160);
}

/**
 * schema.org Event for a public event page. An online event points to its page on this site, never to the meeting
 * link (that link is for registered members only).
 */
export function eventJsonLd(e: EventWithStats, locale: Locale): Record<string, unknown> {
  // An event written once has one URL and one language (SEO-01)
  const lang = eventLang(e) ?? locale;
  const url = localeUrl(lang, `/events/${e.id}`);
  const place = tr(e.location, lang).trim();
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: tr(e.title, lang),
    startDate: new Date(e.starts_at).toISOString(),
    endDate: new Date(e.ends_at).toISOString(),
    eventStatus: `https://schema.org/${e.status === "cancelled" ? "EventCancelled" : "EventScheduled"}`,
    eventAttendanceMode: `https://schema.org/${e.is_online ? "OnlineEventAttendanceMode" : "OfflineEventAttendanceMode"}`,
    location: e.is_online
      ? { "@type": "VirtualLocation", url }
      : { "@type": "Place", name: place, address: { "@type": "PostalAddress", addressLocality: place, addressCountry: "IL" } },
    image: [absoluteUrl(e.cover_url || `/og/${lang}.png`)],
    description: eventDescription(e, lang),
    url,
    organizer: { "@type": "Organization", "@id": ORG_ID(), name: SITE_NAME.ar, url: `${base()}/` },
    inLanguage: lang,
  };
}

/** The one Organization and WebSite of mashbak.org (SEO-11, AI-22): the same two blocks on the three home pages. */
export function siteJsonLd(o: { description: string; email: string; sameAs: string[] }): Record<string, unknown>[] {
  const root = `${base()}/`;
  const alternateName = [SITE_NAME.en, SITE_NAME.he];
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": ORG_ID(),
      name: SITE_NAME.ar,
      alternateName,
      url: root,
      logo: `${base()}/icons/icon-512.png`,
      description: o.description,
      foundingDate: "2017",
      areaServed: "IL",
      knowsLanguage: ["ar", "he", "en"],
      keywords: "مجتمع مهني, مهنيون ومهنيات عرب, Arab professionals, Israel",
      email: o.email,
      contactPoint: { "@type": "ContactPoint", email: o.email, contactType: "membership", availableLanguage: ["ar", "he", "en"] },
      sameAs: o.sameAs,
      parentOrganization: { "@type": "NGO", name: "Co-Impact", alternateName: ["كو-إمباكت", "קו-אימפקט", "Co-Impact Israel"], url: "https://co-impact.org.il" },
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${base()}/#website`,
      name: SITE_NAME.ar,
      alternateName,
      url: root,
      publisher: { "@id": ORG_ID() },
      inLanguage: ["ar", "en", "he"],
    },
  ];
}

/** schema.org BreadcrumbList for an inner page: home, then each [name, path] in order (the last one is the page). */
export function breadcrumbJsonLd(locale: Locale, trail: [name: string, path: string][]): Record<string, unknown> {
  const items: [string, string][] = [[SITE_NAME[locale], "/"], ...trail];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: localeUrl(locale, path) })),
  };
}
