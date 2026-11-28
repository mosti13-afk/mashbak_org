import { afterEach, describe, expect, it, vi } from "vitest";
import { isSafeSvg } from "@/components/site/SafeSvg";
import pages from "@/i18n/messages/site-pages.json";
import { breadcrumbJsonLd, clip, eventDescription, eventJsonLd, eventLang, eventShareImage, pageMetadata, programDescription, siteJsonLd } from "@/lib/seo";
import type { EventWithStats } from "@/lib/types";

// X5, docs/plans/M2.md decision 7 (SEO) and decision 18 (admin SVG).

describe("pageMetadata", () => {
  const m = pageMetadata({ locale: "en", path: "/our_programs/career-boost", title: "Career Boost", description: "Track." });

  it("sets the canonical URL of the page in its own locale", () => {
    expect(m.alternates?.canonical).toBe("http://localhost:3000/en/our_programs/career-boost");
  });

  it("lists hreflang alternates for ar, en, he and x-default (to ar)", () => {
    expect(m.alternates?.languages).toEqual({
      ar: "http://localhost:3000/ar/our_programs/career-boost",
      en: "http://localhost:3000/en/our_programs/career-boost",
      he: "http://localhost:3000/he/our_programs/career-boost",
      "x-default": "http://localhost:3000/ar/our_programs/career-boost",
    });
  });

  it("adds Open Graph with the locale's site name, locale and image, and a Twitter card", () => {
    expect(m.openGraph).toMatchObject({ siteName: "Mashbak", locale: "en_US", url: "http://localhost:3000/en/our_programs/career-boost" });
    expect(JSON.stringify(m.openGraph)).toContain("http://localhost:3000/og/en.png");
    expect(m.twitter).toMatchObject({ card: "summary_large_image", title: "Career Boost" });
  });

  it("uses the bare locale URL for home and an absolute title there", () => {
    const h = pageMetadata({ locale: "he", path: "/", title: "משבק | בית", description: "x" });
    expect(h.alternates?.canonical).toBe("http://localhost:3000/he");
    expect(h.title).toEqual({ absolute: "משבק | בית" });
    expect(m.title).toBe("Career Boost");
  });

  it("marks noindex only when asked", () => {
    expect(m.robots).toBeUndefined();
    expect(pageMetadata({ locale: "ar", path: "/x", title: "t", description: "d", noindex: true }).robots).toEqual({ index: false, follow: false });
  });

  it("clips long descriptions on a word boundary, ending with a full stop and never \"...\" (SEO-09)", () => {
    const long = "word ".repeat(80);
    const c = clip(long, 160);
    expect(c.length).toBeLessThanOrEqual(160);
    expect(c.endsWith(".")).toBe(true);
    expect(c).not.toContain("...");
    expect(clip("short text")).toBe("short text");
  });

  it("cuts at the last sentence that fits, else at the last comma (SEO-09)", () => {
    const two = `${"First sentence is here and it runs on. ".repeat(3)}${"and then the next one does not fit at all ".repeat(3)}`;
    const c = clip(two, 160);
    expect(c).toBe("First sentence is here and it runs on. First sentence is here and it runs on. First sentence is here and it runs on.");
    const ar = `${"مشبك مجتمع مهني، ".repeat(6)}${"كلمات ".repeat(30)}`;
    const a = clip(ar, 160);
    expect(a.length).toBeLessThanOrEqual(160);
    expect(a.endsWith("مهني.")).toBe(true);
    // a sentence end in the first third is too short to stand alone: the cut falls at a word instead
    expect(clip("Is it free? " + "x ".repeat(100), 160)).toMatch(/^Is it free\? x .* x\.$/);
  });
});

describe("page descriptions (site review, 13 Nov 2026)", () => {
  it.each(["ar", "en", "he"] as const)("%s: every static description is between 70 and 160 characters", (l) => {
    for (const [page, v] of Object.entries(pages[l].seo).filter(([p]) => p !== "login")) { // the sign-in page is noindex
      expect(v.description.length, `${l} ${page}`).toBeGreaterThanOrEqual(70);
      expect(v.description.length, `${l} ${page}`).toBeLessThanOrEqual(160);
    }
  });

  it("a short program summary gets one sentence about whose program it is; a long one is left alone", () => {
    expect(programDescription("The yearly gathering of the community", "en")).toBe("The yearly gathering of the community. A program by Mashbak, the community of Arab professionals.");
    expect(programDescription("مؤتمر سنوي يجمع أعضاء المجتمع.", "ar")).toBe("مؤتمر سنوي يجمع أعضاء المجتمع. برنامج من مشبك، مجتمع المهنيين والمهنيات العرب.");
    const long = "A track of six sessions for members who are moving into their first management role this year.";
    expect(programDescription(long, "en")).toBe(long);
  });

  it("clips a description at 160 characters", () => {
    const m = pageMetadata({ locale: "en", path: "/x", title: "t", description: "word ".repeat(80) });
    expect((m.description ?? "").length).toBeLessThanOrEqual(160);
  });
});

describe("public event page (site review, 13 Nov 2026)", () => {
  const e = {
    id: "7aac0663-b97c-5f7e-b68c-525c0f7d0639", status: "published", title: { ar: "لقاء حيفا", en: "Haifa meetup", he: "מפגש חיפה" }, description: { ar: "" },
    location: { ar: "حيفا", en: "Haifa", he: "חיפה" }, is_online: false, online_url: "https://meet.example/secret", cover_url: "/api/media/event/7aac0663/cover.webp",
    starts_at: "2026-11-19T17:00:00.000Z", ends_at: "2026-11-19T19:00:00.000Z",
  } as unknown as EventWithStats;

  it("uses the event's own text when it has one, cut at 160 characters", () => {
    const own = "An evening with three product leads who moved from engineering, with time for questions after.";
    expect(eventDescription({ ...e, description: { ar: own, en: own } }, "ar")).toBe(own);
    expect(eventDescription({ ...e, description: { ar: "وصف", en: "x ".repeat(200) } }, "en").length).toBeLessThanOrEqual(160);
  });

  it("a short own text gets the date and place after it (SEO-10)", () => {
    const d = eventDescription({ ...e, description: { ar: "مراجعات فردية للسير الذاتية", en: "One-to-one CV reviews" } }, "ar");
    expect(d.startsWith("مراجعات فردية للسير الذاتية. ")).toBe(true);
    expect(d).toContain("، حيفا.");
    expect(d).not.toContain("لقاء حيفا:");
    const en = eventDescription({ ...e, description: { ar: "x", en: "One-to-one CV reviews." } }, "en");
    expect(en.startsWith("One-to-one CV reviews. Thursday, 19 November 2026 19:00, Haifa.")).toBe(true);
    expect(en.length).toBeGreaterThanOrEqual(70);
    expect(en.length).toBeLessThanOrEqual(160);
  });

  it("an event written once has one canonical URL in its language, no alternates, and the JPEG share card (SEO-01, SEO-03)", () => {
    const once = { ...e, title: { ar: "عيادة السيرة الذاتية", en: "عيادة السيرة الذاتية", he: "عيادة السيرة الذاتية" } } as EventWithStats;
    expect(eventLang(once)).toBe("ar");
    expect(eventLang(e)).toBeNull();
    expect(eventLang({ title: { ar: "Career night", en: "Career night", he: "Career night" } } as EventWithStats)).toBe("en");
    expect(eventLang({ title: { ar: "ערב קריירה", en: "ערב קריירה", he: "ערב קריירה" } } as EventWithStats)).toBe("he");
    const m = pageMetadata({ locale: "en", path: `/events/${e.id}`, title: "t", description: "d", lang: eventLang(once), ...eventShareImage({ ...once, cover_url: `/api/media/event/${e.id}/cover.webp` }) });
    expect(m.alternates).toEqual({ canonical: `http://localhost:3000/ar/events/${e.id}` });
    expect((m.openGraph as { locale?: string }).locale).toBe("ar_IL");
    expect((m.openGraph as { url?: string }).url).toBe(`http://localhost:3000/ar/events/${e.id}`);
    expect((m.openGraph as { images?: unknown[] }).images).toEqual([{ url: `http://localhost:3000/api/media/event-og/${e.id}.jpg`, width: 1200, height: 630, alt: "مشبك" }]);
    const ld = eventJsonLd(once, "he");
    expect(ld.inLanguage).toBe("ar");
    expect(ld.url).toBe(`http://localhost:3000/ar/events/${e.id}`);
    expect(ld.image).toEqual([`http://localhost:3000/api/media/event/7aac0663/cover.webp`]);
    // three different texts keep the three URLs
    const three = eventJsonLd(e, "he");
    expect(three.inLanguage).toBe("he");
  });

  it("a cover kept elsewhere is used as it is, without a size (SEO-03, SEO-16)", () => {
    expect(eventShareImage({ id: e.id, cover_url: "/media/x.png" })).toEqual({ image: "/media/x.png" });
    const m = pageMetadata({ locale: "ar", path: "/x", title: "t", description: "d", image: "/media/x.png" });
    expect((m.openGraph as { images?: unknown[] }).images).toEqual([{ url: "http://localhost:3000/media/x.png", alt: "مشبك" }]);
    const p = pageMetadata({ locale: "ar", path: "/x", title: "t", description: "d", image: "/media/programs/a.png", imageWidth: 1600, imageHeight: 800 });
    expect((p.openGraph as { images?: unknown[] }).images).toEqual([{ url: "http://localhost:3000/media/programs/a.png", width: 1600, height: 800, alt: "مشبك" }]);
  });

  it("the home pages share one Organization and WebSite with ids (SEO-11, AI-22)", () => {
    const [org, site] = siteJsonLd({ description: "وصف", email: "info@mashbak.org", sameAs: [] });
    expect(org["@id"]).toBe("http://localhost:3000/#organization");
    expect(org.url).toBe("http://localhost:3000/");
    expect(org.name).toBe("مشبك");
    expect(org.parentOrganization).toMatchObject({ "@type": "NGO", alternateName: ["كو-إمباكت", "קו-אימפקט", "Co-Impact Israel"] });
    expect(site.publisher).toEqual({ "@id": "http://localhost:3000/#organization" });
    expect((eventJsonLd(e, "en").organizer as Record<string, unknown>)["@id"]).toBe("http://localhost:3000/#organization");
  });

  it("falls back to name, date and place in the page's language; an online event says so", () => {
    expect(eventDescription(e, "en")).toBe("Haifa meetup: Thursday, 19 November 2026 19:00, Haifa. An event by Mashbak, the community of Arab professionals.");
    expect(eventDescription(e, "ar")).toContain("لقاء حيفا: ");
    expect(eventDescription(e, "ar")).toContain("، حيفا. فعالية من مشبك");
    expect(eventDescription(e, "he")).toContain("אירוע של משבק");
    expect(eventDescription({ ...e, is_online: true }, "en")).toContain(", online. An event by Mashbak");
  });

  it("describes the event for search engines with its dates, place and cover", () => {
    expect(eventJsonLd(e, "en")).toMatchObject({
      "@type": "Event", name: "Haifa meetup", startDate: "2026-11-19T17:00:00.000Z", endDate: "2026-11-19T19:00:00.000Z",
      eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", name: "Haifa", address: { addressLocality: "Haifa", addressCountry: "IL" } },
      image: ["http://localhost:3000/api/media/event/7aac0663/cover.webp"],
      url: "http://localhost:3000/en/events/7aac0663-b97c-5f7e-b68c-525c0f7d0639", inLanguage: "en",
    });
  });

  it("an online event points to its page, never to the meeting link; no cover falls back to the share image", () => {
    const ld = eventJsonLd({ ...e, is_online: true, cover_url: null }, "ar");
    expect(ld.eventAttendanceMode).toBe("https://schema.org/OnlineEventAttendanceMode");
    expect(ld.location).toEqual({ "@type": "VirtualLocation", url: "http://localhost:3000/ar/events/7aac0663-b97c-5f7e-b68c-525c0f7d0639" });
    expect(JSON.stringify(ld)).not.toContain("meet.example");
    expect(ld.image).toEqual(["http://localhost:3000/og/ar.png"]);
  });

  it("lists the path from home to the page", () => {
    const b = breadcrumbJsonLd("en", [["Events", "/events"], ["Haifa meetup", "/events/1"]]) as { itemListElement: { position: number; name: string; item: string }[] };
    expect(b.itemListElement.map((x) => [x.position, x.name, x.item])).toEqual([
      [1, "Mashbak", "http://localhost:3000/en"], [2, "Events", "http://localhost:3000/en/events"], [3, "Haifa meetup", "http://localhost:3000/en/events/1"],
    ]);
  });
});

describe("robots.txt", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("next/headers");
    vi.resetModules();
  });

  async function robotsFor(env: string, host = "www.mashbak.org", site = "https://www.mashbak.org") {
    vi.resetModules();
    vi.stubEnv("APP_ENV", env);
    vi.stubEnv("SITE_URL", site);
    vi.doMock("next/headers", () => ({ headers: async () => new Headers({ host }) }));
    return (await import("@/app/robots")).default();
  }

  it("production allows the public site, disallows app, admin, api and auth, and names the sitemap", async () => {
    const r = await robotsFor("production");
    // "/*/app" as a prefix also blocked /ar/application; event covers are share images, so crawlers may fetch them
    expect(r.rules).toEqual({
      userAgent: "*", allow: ["/", "/api/media/event/", "/api/media/event-og/"], disallow: ["/*/app/", "/*/app$", "/*/admin/", "/*/admin$", "/api/", "/auth/"],
    });
    expect(r.sitemap).toBe("https://www.mashbak.org/sitemap.xml");
  });

  it("production on a run.app address disallows everything, before and after the domain cutover", async () => {
    const runApp = "mashbak-379450422296.europe-west1.run.app";
    expect((await robotsFor("production", runApp)).rules).toEqual({ userAgent: "*", disallow: "/" });
    expect((await robotsFor("production", runApp, `https://${runApp}`)).rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it.each(["staging", "local", "test"])("%s disallows everything", async (env) => {
    const r = await robotsFor(env);
    expect(r.rules).toEqual({ userAgent: "*", disallow: "/" });
    expect(r.sitemap).toBeUndefined();
  });
});

describe("isSafeSvg (decision 18)", () => {
  it("accepts a plain icon", () => {
    expect(isSafeSvg('<svg viewBox="0 0 24 24" stroke-linejoin="round"><circle cx="9" cy="12" r="5"/></svg>')).toBe(true);
  });
  it.each([
    "<div>x</div>",
    "<svg><script>alert(1)</script></svg>",
    '<svg onload="alert(1)"></svg>',
    "<svg><a href=\"javascript:alert(1)\">x</a></svg>",
    "<svg><foreignObject><div/></foreignObject></svg>",
    "<svg><circle/ONCLICK = 'x'></svg>",
    "",
    null,
  ])("rejects %s", (svg) => {
    expect(isSafeSvg(svg)).toBe(false);
  });
});
