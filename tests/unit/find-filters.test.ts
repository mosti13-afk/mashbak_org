import { describe, expect, it } from "vitest";
import guidance from "@/i18n/messages/guidance.json";
import onboarding from "@/i18n/messages/onboarding.json";
import { JOB_FIELDS, isJobField, jobFieldOf, jobFieldTerms } from "@/lib/job-fields";
import { HELP_FILTERS, distinctOffers, helpOptionTexts } from "@/lib/onboarding-answers";
import { REGIONS, isRegion, regionOf, regionPlaces } from "@/lib/regions";

// PLAN D67 (Mostafa, 15 Nov 2026): the filters of the members and jobs pages, and the member card without the
// sentence that stood on every card.
describe("what a member card says about help", () => {
  it("drops the two offers nearly everyone ticks, in any language, and 'not yet'", () => {
    for (const l of ["ar", "en", "he"] as const) {
      const o = onboarding[l].help.options;
      expect(distinctOffers([o[0], o[1]])).toEqual([]);
      expect(distinctOffers([o[0], o[2], o[1], o[3], o[5]])).toEqual([o[2], o[3]]);
    }
  });
  it("keeps a member's own words, and takes nothing as nothing", () => {
    expect(distinctOffers(["مقابلات مالية", onboarding.ar.help.options[1], "FP&A"])).toEqual(["مقابلات مالية", "FP&A"]);
    expect(distinctOffers(null)).toEqual([]);
    expect(distinctOffers(undefined)).toEqual([]);
  });
});

describe("the kind-of-help filter", () => {
  it("offers a referral, a chat, a CV review and a mock interview, each in the three languages it may be stored in", () => {
    expect([...HELP_FILTERS]).toEqual([0, 1, 2, 3]);
    for (const i of HELP_FILTERS) {
      expect(helpOptionTexts(i)).toEqual([onboarding.ar.help.options[i], onboarding.en.help.options[i], onboarding.he.help.options[i]]);
    }
  });
});

describe("the job field filter", () => {
  it("every field has words to look for in a title and a name in three languages", () => {
    for (const k of JOB_FIELDS) {
      expect(jobFieldTerms(k).length, k).toBeGreaterThan(3);
      for (const l of ["ar", "en", "he"] as const) expect((guidance[l].find.jobFields as Record<string, string>)[k], `${l} ${k}`).toBeTruthy();
    }
    for (const l of ["ar", "en", "he"] as const) expect(Object.keys(guidance[l].find.jobFields).sort()).toEqual([...JOB_FIELDS].sort());
  });
  it("accepts only its own keys", () => {
    expect(isJobField("finance")).toBe(true);
    expect(isJobField("Finance")).toBe(false);
    expect(isJobField("'; drop table jobs")).toBe(false);
    expect(isJobField(undefined)).toBe(false);
  });
  it("names the field of a profile's field or interest", () => {
    expect(jobFieldOf("محاسبة")).toBe("finance");
    expect(jobFieldOf("Software")).toBe("software");
    expect(jobFieldOf("משאבי אנוש")).toBe("hr");
    expect(jobFieldOf("zzz")).toBeNull();
    expect(jobFieldOf("")).toBeNull();
  });
});

describe("the region filter", () => {
  it("accepts only the four regions and gives their localities in lower case", () => {
    for (const r of REGIONS) {
      expect(isRegion(r)).toBe(true);
      const places = regionPlaces(r);
      expect(places.length).toBeGreaterThan(5);
      expect(places.every((p) => p === p.toLowerCase())).toBe(true);
      // Every locality the database search uses belongs to that region or to a longer name of another one
      expect(regionOf(places[0])).toBe(r);
    }
    expect(isRegion("west")).toBe(false);
    expect(isRegion(null)).toBe(false);
  });
});
