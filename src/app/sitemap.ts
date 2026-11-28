import type { MetadataRoute } from "next";
import { locales } from "@/i18n/config";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://mashbak.org").replace(/\/$/, "");

// Public pages only; member, admin and login pages stay out of search.
const PAGES = ["", "/about", "/events", "/our_programs", "/faq", "/contact", "/application", "/policy"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.flatMap((page) =>
    locales.map((locale) => ({
      url: `${SITE}/${locale}${page}`,
      changeFrequency: page === "/events" ? ("weekly" as const) : ("monthly" as const),
      priority: page === "" ? 1 : 0.7,
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, `${SITE}/${l}${page}`])) },
    })),
  );
}
