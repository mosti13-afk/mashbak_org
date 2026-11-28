import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { config } from "@/middleware";

const runsOn = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

describe("sitemap.xml", () => {
  const entries = sitemap();
  const urls = entries.map((e) => e.url);

  it("lists the public pages in every language", () => {
    for (const l of ["ar", "en", "he"]) {
      for (const p of ["", "/about", "/events", "/our_programs", "/faq", "/contact", "/application", "/policy"]) {
        expect(urls).toContain(`https://mashbak.org/${l}${p}`);
      }
    }
  });

  it("never lists member, admin, login or preview pages", () => {
    expect(urls.filter((u) => /\/(app|admin|login|preview)(\/|$)/.test(u))).toEqual([]);
  });

  it("links each page to its other languages", () => {
    const about = entries.find((e) => e.url === "https://mashbak.org/ar/about");
    expect(about?.alternates?.languages).toMatchObject({ en: "https://mashbak.org/en/about", he: "https://mashbak.org/he/about" });
  });
});

describe("robots.txt", () => {
  const r = robots();
  const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;

  it("points crawlers at the sitemap", () => {
    expect(r.sitemap).toBe("https://mashbak.org/sitemap.xml");
  });

  it("keeps crawlers out of member, admin and auth areas", () => {
    const dis = ([] as string[]).concat(rule.disallow ?? []);
    for (const p of ["/api/", "/auth/", "/*/app$", "/*/app/", "/*/admin/", "/*/login$", "/*/preview/"]) expect(dis).toContain(p);
  });

  it("does not block the public application page (robots rules match by prefix)", () => {
    const dis = ([] as string[]).concat(rule.disallow ?? []);
    const toRe = (p: string) => new RegExp("^" + p.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    const blocked = (path: string) => dis.some((p) => toRe(p).test(path));
    expect(blocked("/ar/application")).toBe(false);
    expect(blocked("/ar/app")).toBe(true);
    expect(blocked("/ar/app/jobs")).toBe(true);
    expect(blocked("/en/admin/members")).toBe(true);
    expect(blocked("/en/admin")).toBe(true);
    expect(blocked("/ar/our_programs/admin-track")).toBe(false);
    expect(blocked("/ar/events/preview-night")).toBe(false);
  });
});

describe("middleware", () => {
  it("serves sitemap.xml and robots.txt without a locale redirect", () => {
    expect(runsOn("/sitemap.xml")).toBe(false);
    expect(runsOn("/robots.txt")).toBe(false);
    expect(runsOn("/ar/about")).toBe(true);
  });
});
