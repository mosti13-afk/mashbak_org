import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL } from "@/lib/env";
import { indexable } from "@/lib/indexing";

// robots.txt (docs/plans/M2.md decision 7): production on its own domain indexes the public site only; everything else
// (staging, local, test, any *.run.app address) disallows everything (lib/indexing.ts). Per request, because APP_ENV is a runtime variable.
export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!indexable((await headers()).get("host"))) return { rules: { userAgent: "*", disallow: "/" } };
  const base = SITE_URL.replace(/\/+$/, "");
  return {
    // "/*/app" is a prefix rule and also matched /ar/application (site review, 13 Nov 2026: Google reported the join page
    // as blocked). The member app and Admin are named as a folder ("/app/") and as the exact address ("/app$").
    // Event covers live under /api/media/event/ and their 1200x630 share cards under /api/media/event-og/ (SEO-03); both
    // are images of public event pages, so crawlers and share previews may fetch them.
    rules: {
      userAgent: "*", allow: ["/", "/api/media/event/", "/api/media/event-og/"],
      disallow: ["/*/app/", "/*/app$", "/*/admin/", "/*/admin$", "/api/", "/auth/"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
