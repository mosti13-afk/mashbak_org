import { describe, expect, it } from "vitest";
import guidance from "@/i18n/messages/guidance.json";
import { REQUEST_READY_ITEMS, requestReadiness } from "@/lib/profile-completion";

const base = {
  headline: "Product manager", sector: "Tech", bio: "x", expertise: ["a"], cv_file: null, cv_url: null, interests: [], help_offers: ["CV review"],
  city: "Haifa", years_experience: 5, avatar_url: "/u/me.jpg", linkedin_url: null, company: null, company_id: null,
};

describe("D106: what a member's profile lacks before a تشبيك request", () => {
  it("is empty when the photo, the current role and the help offers are there, whatever else is missing", () => {
    expect(requestReadiness(base)).toEqual([]);
  });

  it("names photo, role and help in that order, and nothing else", () => {
    expect(requestReadiness({ ...base, avatar_url: null, headline: " ", help_offers: [], bio: null, city: null })).toEqual(["photo", "role", "help"]);
  });

  it("counts the default drawn avatar as no photo", () => {
    expect(requestReadiness({ ...base, avatar_url: "/avatars/female.svg" })).toEqual(["photo"]);
  });

  it("has the hint and an item label for every item in all three languages", () => {
    for (const l of ["ar", "en", "he"] as const) {
      const N = guidance[l].next;
      expect(N.requestHint.text).toContain("{x}");
      expect(N.requestHint.cta.length).toBeGreaterThan(0);
      for (const k of REQUEST_READY_ITEMS) expect(N.completion.items[k].length).toBeGreaterThan(0);
      expect(N.requestHint.text).not.toMatch(/[–—]/);
    }
  });
});
