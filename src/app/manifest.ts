import type { MetadataRoute } from "next";
import { pwaDict } from "@/i18n/member";

// Web app manifest (docs/plans/M5.md decision 17, spec 7.12, X4), ported from H/06-source-code/src/app/manifest.ts.
// One manifest for every locale: the names are bilingual (pwa.json, moved verbatim). start_url has no locale prefix; the
// proxy sends the member to their own locale. Colours are the navy and sky tokens.
export default function manifest(): MetadataRoute.Manifest {
  const M = pwaDict.ar.manifest;
  const icon = [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }];
  return {
    id: "/",
    name: M.name,
    short_name: M.shortName,
    description: M.description,
    start_url: "/app?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    dir: "rtl",
    lang: "ar",
    background_color: "#f4f7f9",
    theme_color: "#0a476d",
    categories: ["business", "social", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: M.jobs, short_name: M.jobsShort, url: "/app/jobs", icons: icon },
      { name: M.events, short_name: M.eventsShort, url: "/app/events", icons: icon },
      { name: M.members, short_name: M.membersShort, url: "/app/members", icons: icon },
    ],
  };
}
