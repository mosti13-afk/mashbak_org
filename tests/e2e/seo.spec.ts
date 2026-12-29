import { expect, test, type Page } from "@playwright/test";
import { sql } from "./db";

// X5, docs/plans/M2.md decision 7 and task A1.6.

const BASE = "http://localhost:3100";
const PAGES = ["", "/about", "/our_programs", "/our_programs/career-boost", "/events", "/faq", "/contact", "/policy", "/terms", "/accessibility", "/how-many-clicks", "/attending"];

test.describe("SEO", () => {
  test.skip(({ isMobile }) => isMobile, "server output; the desktop project is enough");

  test("every public page has a canonical URL and hreflang ar, en, he, x-default", async ({ page }) => {
    for (const p of PAGES) {
      await page.goto(`/en${p}`);
      await expect(page.locator('link[rel="canonical"]'), p).toHaveAttribute("href", `${BASE}/en${p}`);
      for (const [lang, l] of [["ar", "ar"], ["en", "en"], ["he", "he"], ["x-default", "ar"]]) {
        await expect(page.locator(`link[rel="alternate"][hreflang="${lang}"]`), `${p} ${lang}`).toHaveAttribute("href", `${BASE}/${l}${p}`);
      }
      // A program page shares its own artwork since the 16 Nov review (SEO-08); every other page the site card
      await expect(page.locator('meta[property="og:image"]').first(), p).toHaveAttribute("content", p.startsWith("/our_programs/") ? new RegExp(`^${BASE}/(og/en\\.png|media/programs/)`) : p === "/how-many-clicks" || p === "/attending" ? `${BASE}/media${p}/og.jpg` : `${BASE}/og/en.png`);
    }
  });

  test("titles differ per locale", async ({ page }) => {
    for (const p of ["", "/about", "/contact"]) {
      const titles = new Set<string>();
      for (const l of ["ar", "en", "he"]) {
        await page.goto(`/${l}${p}`);
        titles.add(await page.title());
      }
      expect(titles.size, p).toBe(3);
    }
  });

  test("robots.txt disallows everything outside production", async ({ request }) => {
    const body = await (await request.get("/robots.txt")).text();
    expect(body).toMatch(/User-Agent: \*\s+Disallow: \/\s*$/i);
  });

  test("sitemap.xml lists the three locales of /about and /our_programs/career-boost", async ({ request }) => {
    const body = await (await request.get("/sitemap.xml")).text();
    for (const l of ["ar", "en", "he"]) {
      expect(body).toContain(`<loc>${BASE}/${l}/about</loc>`);
      expect(body).toContain(`<loc>${BASE}/${l}/our_programs/career-boost</loc>`);
    }
    expect(body).toContain('hreflang="x-default"');
  });

  // Site review, 13 Nov 2026
  const jsonLd = async (page: Page) =>
    (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t) as Record<string, unknown>);

  test("an old address without a language moves to Arabic for good; the root stays temporary", async ({ request }) => {
    const old = await request.get("/about", { maxRedirects: 0 });
    expect(old.status()).toBe(308);
    expect(old.headers().location).toMatch(/^(http:\/\/localhost:3100)?\/ar\/about$/); // the server may answer with a relative address
    expect((await request.get("/", { maxRedirects: 0 })).status()).toBe(307);
  });

  test("the sign-in page is noindex and the join page is not", async ({ page }) => {
    await page.goto("/ar/login");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.goto("/ar/application");
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  });

  test("llms.txt answers with the summary for assistants", async ({ request }) => {
    const r = await request.get("/llms.txt");
    expect(r.status()).toBe(200);
    const body = await r.text();
    expect(body).toContain("# Mashbak");
    expect(body).toContain("https://mashbak.org/en/application");
  });

  test("every public page has a description of 70 to 160 characters and a large share card", async ({ page }) => {
    for (const l of ["ar", "en", "he"]) {
      for (const p of [...PAGES, "/application"]) {
        await page.goto(`/${l}${p}`);
        const d = (await page.locator('meta[name="description"]').getAttribute("content")) ?? "";
        expect(d.length, `${l}${p}: ${d}`).toBeGreaterThanOrEqual(70);
        expect(d.length, `${l}${p}: ${d}`).toBeLessThanOrEqual(160);
        await expect(page.locator('meta[name="twitter:card"]'), `${l}${p}`).toHaveAttribute("content", "summary_large_image");
      }
    }
  });

  test("a public event page has a description, its cover as share image and Event data", async ({ page }) => {
    const [e] = await sql<{ id: string; cover_url: string | null; is_online: boolean }>(
      "select id, cover_url, is_online from events where status = 'published' and not members_only and starts_at > now() order by starts_at limit 1");
    for (const l of ["ar", "en", "he"]) {
      await page.goto(`/${l}/events/${e.id}`);
      const d = (await page.locator('meta[name="description"]').getAttribute("content")) ?? "";
      expect(d.length, `${l}: ${d}`).toBeGreaterThan(30);
      expect(d.length, `${l}: ${d}`).toBeLessThanOrEqual(160);
      // An uploaded cover is shared as a 1200x630 JPEG card since the 16 Nov review (SEO-03)
      if (e.cover_url) await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute("content", e.cover_url.startsWith(`/api/media/event/${e.id}/`) ? `${BASE}/api/media/event-og/${e.id}.jpg` : `${BASE}${e.cover_url}`);
      const ld = await jsonLd(page);
      const ev = ld.find((x) => x["@type"] === "Event");
      expect(ev, l).toBeTruthy();
      expect(ev).toMatchObject({
        url: `${BASE}/${l}/events/${e.id}`, inLanguage: l, eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: `https://schema.org/${e.is_online ? "OnlineEventAttendanceMode" : "OfflineEventAttendanceMode"}`,
      });
      expect(String(ev!.startDate)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(ld.find((x) => x["@type"] === "BreadcrumbList"), l).toBeTruthy();
    }
  });

  test("the home page describes the organisation and the site; a program page has its path", async ({ page }) => {
    await page.goto("/ar");
    const ld = await jsonLd(page);
    expect(ld.find((x) => x["@type"] === "Organization")).toMatchObject({
      foundingDate: "2017", areaServed: "IL", parentOrganization: { name: "Co-Impact", url: "https://co-impact.org.il" },
      contactPoint: { "@type": "ContactPoint", contactType: "membership" },
    });
    // One WebSite block for the three home pages since the 16 Nov review (SEO-11)
    expect(ld.find((x) => x["@type"] === "WebSite")).toMatchObject({ url: `${BASE}/`, inLanguage: ["ar", "en", "he"] });
    await page.goto("/ar/our_programs/career-boost");
    const crumbs = (await jsonLd(page)).find((x) => x["@type"] === "BreadcrumbList") as { itemListElement: { item: string }[] };
    expect(crumbs.itemListElement.map((x) => x.item)).toEqual([`${BASE}/ar`, `${BASE}/ar/our_programs`, `${BASE}/ar/our_programs/career-boost`]);
  });

  test("the 404 page has a main heading, and the FAQ questions follow the page title without a skipped level", async ({ page }) => {
    const res = await page.goto("/ar/does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.locator("h1")).toHaveCount(1);
    await page.goto("/ar/faq");
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.locator("main h2 button[aria-expanded]").count()).toBeGreaterThan(3);
    await expect(page.locator("main h3 button[aria-expanded]")).toHaveCount(0);
  });

  test("member and admin areas are noindex", async ({ request }) => {
    for (const p of ["/ar/app", "/ar/admin"]) {
      const r = await request.get(p, { maxRedirects: 0 });
      expect(r.headers()["x-robots-tag"], p).toContain("noindex");
    }
  });
});
