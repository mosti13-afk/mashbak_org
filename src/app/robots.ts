import type { MetadataRoute } from "next";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://mashbak.org").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/*/app$", "/*/app/", "/*/admin$", "/*/admin/", "/*/login$", "/*/login/", "/*/preview$", "/*/preview/"] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
