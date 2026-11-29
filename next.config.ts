import type { NextConfig } from "next";

// Baseline security headers. The Content-Security-Policy needs a fresh nonce per request, so src/proxy.ts sets it
// (src/lib/csp.ts).
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];
// The two pages with the door scanner may use the camera, from our own origin only (PLAN D97). A later headers() entry
// with the same key overrides the first. The policy belongs to the document as loaded: a member who reaches the door
// page by an in-app link is still on the document of an earlier page, so the scanner opens the door page with a full
// load when the camera is not allowed (DoorScanner).
const cameraHeaders = [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // No experimental.inlineCss (review 16 Nov 2026, PERF-01): it shipped the stylesheet twice in every full page (an
  // inline <style> plus a copy in the React payload, 39 of 54 KB compressed on member home). The CSS is one hashed,
  // immutable file the browser and the service worker keep.
  // Cache Components stays off: the ported reference uses the Next 15 rendering model
  // (route segment config, cookies in layouts). Adopting it is a post-launch upgrade (docs/plans/M1.md decision 14).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // One host for the site (docs/specs/01-architecture.md): www keeps the path and query and moves to mashbak.org, where
  // sign-in cookies and email links live. Checked before the proxy and static files, so robots.txt on www moves too.
  async redirects() {
    return [
      { source: "/:path*", has: [{ type: "host", value: "www\\.mashbak\\.org" }], destination: "https://mashbak.org/:path*", permanent: true },
    ];
  },
  // iOS asks for the home screen icon at the site root when it has no page to read the icon link from (a shared link,
  // a bookmark): the one icon answers there too (404s on 29 Nov 2026).
  async rewrites() {
    return [
      { source: "/apple-touch-icon.png", destination: "/icons/apple-touch-icon.png" },
      { source: "/apple-touch-icon-precomposed.png", destination: "/icons/apple-touch-icon.png" },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/:locale(ar|en|he)/app/events/:id/door", headers: cameraHeaders },
      { source: "/:locale(ar|en|he)/admin/events/:id", headers: cameraHeaders },
      { source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Site images keep their names when they change, so a week and not immutable (PERF-07)
      {
        source: "/:dir(media|brand|icons|avatars|og|videos)/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      // PWA (docs/plans/M5.md decision 17): the service worker is always revalidated so updates reach members.
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
      { source: "/offline.html", headers: [{ key: "Cache-Control", value: "public, max-age=3600" }] },
    ];
  },
};

export default nextConfig;
