import type { MetadataRoute } from "next";
import { locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { eventLang, localeUrl } from "@/lib/seo";
import type { EventWithStats } from "@/lib/types";

// sitemap.xml (docs/plans/M2.md decision 7): static public pages, active programs and published upcoming events, in
// three locales with hreflang alternates. Rendered per request (not at build time: the image is built without a
// database and SITE_URL is a runtime variable); search engines fetch it rarely.
// Review 16 Nov 2026: an event written once is listed once, at its own language's URL, without alternates (SEO-01);
// past events that have the team's recap stay listed, as the record of what Mashbak has done (SEO-15).
export const dynamic = "force-dynamic";

const STATIC = ["/", "/about", "/our_programs", "/events", "/faq", "/contact", "/application", "/policy", "/terms", "/accessibility", "/how-many-clicks", "/snake", "/attending"];

function entries(path: string, lastModified?: string | Date, priority?: number): MetadataRoute.Sitemap {
  const languages = { ...Object.fromEntries(locales.map((l) => [l, localeUrl(l, path)])), "x-default": localeUrl("ar", path) } as Record<Locale | "x-default", string>;
  return locales.map((l) => ({ url: localeUrl(l, path), lastModified, priority, alternates: { languages } }));
}

function eventEntries(e: EventWithStats, priority: number): MetadataRoute.Sitemap {
  const path = `/events/${e.id}`;
  const lang = eventLang(e);
  return lang ? [{ url: localeUrl(lang, path), lastModified: e.created_at, priority }] : entries(path, e.created_at, priority);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [programs, events, past] = await Promise.all([
    repo.listPrograms().catch(() => []),
    repo.listEvents({ when: "upcoming" }).catch(() => []),
    repo.listEvents({ when: "past" }).catch(() => []),
  ]);
  return [
    ...STATIC.flatMap((p) => entries(p, undefined, p === "/" ? 1 : 0.7)),
    ...programs.map((p) => `/our_programs/${p.slug}`).flatMap((p) => entries(p, undefined, 0.6)),
    ...events.flatMap((e) => eventEntries(e, 0.5)),
    ...past.filter((e) => e.status === "published" && !!e.recap?.trim()).flatMap((e) => eventEntries(e, 0.3)),
  ];
}
