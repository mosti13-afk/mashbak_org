import { describe, expect, it } from "vitest";
import { deviceOf, isBot, jerusalemDay, normalizePath, referrerHost, registrableDomain } from "@/server/analytics";

// Cookieless analytics helpers (docs/plans/M2.md decision 5, Q32, D13).
describe("analytics helpers", () => {
  it("normalizePath moves the locale to its own field and normalises the path", () => {
    expect(normalizePath("/ar")).toEqual({ path: "/", locale: "ar" });
    expect(normalizePath("/en/about/")).toEqual({ path: "/about", locale: "en" });
    expect(normalizePath("/he/our_programs/career-boost?x=1#top")).toEqual({ path: "/our_programs/career-boost", locale: "he", slug: "career-boost" });
    expect(normalizePath("/ar/events/3F1E2D3C-1111-4222-8333-444455556666")).toEqual({ path: "/events/[id]", locale: "ar" });
    expect(normalizePath("/")).toEqual({ path: "/", locale: "" });
  });

  it("normalizePath counts unknown public paths as /other (R14: no unbounded rows)", () => {
    expect(normalizePath(`/en/${"x".repeat(300)}`)).toEqual({ path: "/other", locale: "en" });
    expect(normalizePath("/ar/random-1234")).toEqual({ path: "/other", locale: "ar" });
    expect(normalizePath("/ar/events/not-a-uuid")).toEqual({ path: "/other", locale: "ar" });
    expect(normalizePath("/ar/our_programs/Bad Slug!")).toEqual({ path: "/other", locale: "ar" });
    expect(normalizePath("/ar/about/extra")).toEqual({ path: "/other", locale: "ar" });
  });

  it("referrerHost keeps the registrable domain only (R14)", () => {
    expect(referrerHost("https://news.google.com/x", "mashbak.org")).toBe("google.com");
    expect(referrerHost("https://a.b.c.ynet.co.il/article/1", "mashbak.org")).toBe("ynet.co.il");
    expect(referrerHost("http://203.0.113.9/x", "mashbak.org")).toBe("ip");
    expect(registrableDomain("l.facebook.com")).toBe("facebook.com");
    expect(registrableDomain("t.co")).toBe("t.co");
    expect(registrableDomain("www.bbc.co.uk")).toBe("bbc.co.uk");
  });

  it("normalizePath refuses member, admin, API and auth paths", () => {
    for (const p of ["/ar/app", "/en/app/events", "/he/admin/applications", "/api/a", "/auth/callback", "/admin"]) expect(normalizePath(p), p).toBeNull();
  });

  it("referrerHost keeps only a foreign host", () => {
    expect(referrerHost("https://www.Google.com/search?q=mashbak", "mashbak.org")).toBe("google.com");
    expect(referrerHost("https://mashbak.org/ar/about", "mashbak.org")).toBe("");
    expect(referrerHost("http://localhost:3000/ar", "localhost:3000")).toBe("");
    expect(referrerHost("", "mashbak.org")).toBe("");
    expect(referrerHost("not a url", "mashbak.org")).toBe("");
    expect(referrerHost("javascript:alert(1)", "mashbak.org")).toBe("");
  });

  it("deviceOf and isBot read the user agent", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14) Mobile")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")).toBe("desktop");
    expect(isBot("")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Googlebot/2.1")).toBe(true);
    expect(isBot("Mozilla/5.0 HeadlessChrome/120")).toBe(true);
    expect(isBot("Mozilla/5.0 (Macintosh) Chrome/120 Safari/537.36")).toBe(false);
  });

  it("jerusalemDay takes the calendar day in Asia/Jerusalem across midnight UTC", () => {
    expect(jerusalemDay(new Date("2026-11-08T21:59:00Z"))).toBe("2026-11-08"); // 23:59 in Jerusalem (UTC+2)
    expect(jerusalemDay(new Date("2026-11-08T22:01:00Z"))).toBe("2026-11-09"); // 00:01 next day
    expect(jerusalemDay(new Date("2026-07-01T21:30:00Z"))).toBe("2026-07-02"); // summer time (UTC+3)
  });
});
