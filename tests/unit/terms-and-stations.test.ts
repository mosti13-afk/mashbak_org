import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import pages from "@/i18n/messages/site-pages.json";
import site from "@/i18n/messages/public-site.json";

// 28 Nov 2026 (Mustafa): the Terms of use go live (review SEC-08) and the About stations get the brand kit's icons.
const LOCALES = ["ar", "en", "he"] as const;

describe("terms of use", () => {
  it("exist in three languages with the same sections, a date, an SEO entry and a footer label", () => {
    const counts = LOCALES.map((l) => pages[l].terms.sections.length);
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBeGreaterThanOrEqual(10);
    for (const l of LOCALES) {
      expect(pages[l].terms.lastUpdated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(pages[l].seo.terms.title.length).toBeGreaterThan(0);
      expect(pages[l].footer.terms.length).toBeGreaterThan(0);
      for (const s of pages[l].terms.sections) expect(Boolean(("p" in s && s.p) || ("li" in s && s.li?.length))).toBe(true);
    }
  });

  it("the join form names them next to the privacy policy", () => {
    for (const l of LOCALES) expect(site[l].application.termsLink.length).toBeGreaterThan(0);
  });
});

describe("About stations", () => {
  it("have the five pillar icons from the brand kit", () => {
    for (const n of ["positioning", "peer-learning", "training", "networking", "leadership"]) {
      expect(existsSync(`public/media/stations/${n}.webp`)).toBe(true);
    }
  });
});
