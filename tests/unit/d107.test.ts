import { describe, expect, it } from "vitest";
import admin from "@/i18n/messages/admin.json";
import edit from "@/i18n/messages/profile-edit.json";
import guidance from "@/i18n/messages/guidance.json";
import onboarding from "@/i18n/messages/onboarding.json";
import { fieldsOf, sharedField, twoFields } from "@/lib/fields";
import { communityInsights } from "@/lib/insights";
import { introOfDay } from "@/lib/intro";
import { jobFit, personFit } from "@/lib/recommend";
import { SECTION_SCHEMAS } from "@/lib/schemas/profile";

// PLAN D107 (2 Dec 2026): a second field of work, the people suggestion "works in the field you are looking at",
// «تعارف هذا اليوم», and the community insights of the admin overview.

describe("two fields of work", () => {
  it("keeps the first, drops a blank or repeated second, and promotes a lone second", () => {
    expect(twoFields("Tech", "Finance")).toEqual(["Tech", "Finance"]);
    expect(twoFields("Tech", " tech ")).toEqual(["Tech", null]);
    expect(twoFields("", "Finance")).toEqual(["Finance", null]);
    expect(twoFields(null, null)).toEqual([null, null]);
  });

  it("lists a member's fields and finds the one two members share, by either field", () => {
    expect(fieldsOf({ sector: "Tech", sector_2: "Finance" })).toEqual(["Tech", "Finance"]);
    expect(fieldsOf({ sector: "Tech" })).toEqual(["Tech"]);
    expect(sharedField({ sector: "Tech", sector_2: "Finance" }, { sector: "Law", sector_2: "finance" })).toBe("finance");
    expect(sharedField({ sector: "Tech" }, { sector: "Law" })).toBeNull();
  });

  it("is accepted by the basics part of the profile form", () => {
    const r = SECTION_SCHEMAS.basics.safeParse({ full_name_ar: "سارة", full_name_en: "Sara", sector: "Tech", sector_2: "Finance" });
    expect(r.success && r.data.sector_2).toBe("Finance");
  });

  it("has its label and hint in the three languages", () => {
    for (const l of ["ar", "en", "he"] as const) {
      expect(edit[l].sector2.length).toBeGreaterThan(0);
      expect(edit[l].sector2Hint).not.toMatch(/[–—]/);
    }
  });
});

const viewer = {
  career_goals: [], headline: "Analyst", years_experience: 4, sector: "Tech", sector_2: "Finance", city: null, interests: [],
  current_interests: [], company_id: null,
};

describe("suggestions read both fields", () => {
  it("a person in the member's second field is in the same field", () => {
    expect(personFit({ id: "m1", sector: "Finance" }, viewer, []).why).toEqual([{ key: "sector" }]);
    expect(personFit({ id: "m2", sector: "Law", sector_2: "Tech" }, viewer, []).why).toEqual([{ key: "sector" }]);
    expect(personFit({ id: "m3", sector: "Law" }, viewer, []).why).toEqual([]);
  });

  it("a job whose description names the second field is close to the member's work", () => {
    const job = { company_id: null, is_managerial: false, title: "Operations coordinator", description: "A team in finance", insiders_count: 0, location: null, city: null };
    expect(jobFit(job, viewer, []).why.map((w) => w.key)).toContain("sector");
    expect(jobFit(job, { ...viewer, sector_2: null }, []).why.map((w) => w.key)).not.toContain("sector");
  });

  it("someone who does the work the member is looking for is suggested, and says so", () => {
    const seeker = { ...viewer, sector: "Law", sector_2: null, job_roles: ["Product Manager"] };
    const fit = personFit({ id: "m4", headline: "Senior Product Manager", sector: "Tech" }, seeker, []);
    expect(fit.why).toEqual([{ key: "pTarget" }]);
    expect(personFit({ id: "m5", headline: "Accountant", sector: "Tech" }, seeker, []).why).toEqual([]);
    // never for a member who said no to job offers
    expect(personFit({ id: "m4", headline: "Senior Product Manager", sector: "Tech" }, { ...seeker, job_search: "no" }, []).why).toEqual([]);
    for (const l of ["ar", "en", "he"] as const) expect(guidance[l].rec.why.pTarget.length).toBeGreaterThan(0);
  });
});

describe("«تعارف هذا اليوم»", () => {
  it("names the day, not the week, in the three languages", () => {
    expect(guidance.ar.next.introTitle).toBe("تعارف هذا اليوم");
    expect(guidance.en.next.introTitle).toBe("Today's introduction");
    expect(guidance.he.next.introTitle).toBe("היכרות היום");
  });

  it("gives each of the best matches a day in turn, and nobody two days running", () => {
    const pool = ["a", "b", "c"];
    const days = ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"].map((d) => introOfDay(pool, d));
    expect(new Set(days.slice(0, 3)).size).toBe(3);
    expect(days[3]).toBe(days[0]);
    expect(introOfDay(["only"], "2026-12-02")).toBe("only");
    expect(introOfDay([], "2026-12-02")).toBeNull();
  });
});

describe("community insights", () => {
  const G = onboarding.ar.goals.options;
  const base = { status: "active" as const, sector: null, city: null, career_goals: [], help_offers: [], open_to_mentoring: false, headline: null, bio: null,
    avatar_url: null, linkedin_url: null, company: null, company_id: null, years_experience: null, interests: [] };
  const rows = [
    { ...base, sector: "Tech", sector_2: "Finance", city: "حيفا", career_goals: [G[0], G[1]], job_search: "yes", open_to_mentoring: true },
    { ...base, sector: "Finance", city: "رهط", career_goals: [onboarding.en.goals.options[0], "my own words"], job_search: "maybe", mentor_requested_at: "2026-12-01T10:00:00Z" },
    { ...base, sector: "Tech", career_goals: [], job_search: null },
    { ...base, status: "suspended" as const, sector: "Law", career_goals: [G[0]] },
  ];
  const i = communityInsights(rows);

  it("counts active members only, and both fields of a member", () => {
    expect(i.members).toBe(3);
    expect(i.fields).toEqual([{ key: "Finance", n: 2 }, { key: "Tech", n: 2 }]);
  });

  it("counts an answer once per member, in whatever language it was saved, and own words apart", () => {
    expect(i.goals).toEqual([{ key: 0, n: 2 }, { key: -1, n: 1 }, { key: 1, n: 1 }]);
  });

  it("splits job offers, regions and mentoring", () => {
    expect(i.jobSearch).toEqual({ yes: 1, maybe: 1, no: 0, unanswered: 1 });
    expect(i.regions).toEqual(expect.arrayContaining([{ key: "north", n: 1 }, { key: "south", n: 1 }, { key: "other", n: 1 }]));
    expect(i.mentors).toEqual({ approved: 1, requested: 1, seeking: 0 });
  });

  it("has its labels in the three languages", () => {
    for (const l of ["ar", "en", "he"] as const) {
      const O = admin[l].overview.insights;
      // A label, or a group of labels (the topic names of D113)
      for (const v of Object.values(O).flatMap((x) => (typeof x === "string" ? [x] : Object.values(x)))) { expect(v.length).toBeGreaterThan(0); expect(v).not.toMatch(/[–—]/); }
    }
  });
});

// PLAN D125 (21 Dec 2026): up to three fields, in the application and in the profile
describe("three fields of work", () => {
  it("drops blanks and repeats, moves later fields up, and keeps three at most", async () => {
    const { threeFields } = await import("@/lib/fields");
    expect(threeFields("Tech", "Finance", "Law")).toEqual(["Tech", "Finance", "Law"]);
    expect(threeFields("", null, "Law")).toEqual(["Law", null, null]);
    expect(threeFields("Tech", "tech ", "Law")).toEqual(["Tech", "Law", null]);
    expect(threeFields("A", "B", "C", "D")).toEqual(["A", "B", "C"]);
    expect(fieldsOf({ sector: "Tech", sector_3: "Law" })).toEqual(["Tech", "Law"]);
    expect(sharedField({ sector: "Tech", sector_3: "Law" }, { sector: "Law" })).toBe("Law");
  });

  it("is accepted by the basics part of the profile form and by the application", async () => {
    const r = SECTION_SCHEMAS.basics.safeParse({ full_name_ar: "سارة", full_name_en: "Sara", sector: "Tech", sector_2: "Finance", sector_3: "Law" });
    expect(r.success && r.data.sector_3).toBe("Law");
    const { ApplicationSchema, toApplicationInput } = await import("@/lib/schemas/application");
    const a = ApplicationSchema.parse({
      full_name: "سارة", email: "s@mashbak.test", phone: "0501234567", city: "حيفا", date_of_birth: "1990-01-01",
      academic_title: "BA", gender: "female", headline: "Analyst", company: "X", years: "5", sector: "Tech", sector_2: "tech",
      sector_3: "Law", is_manager: "false", linkedin_url: "https://www.linkedin.com/in/sara", privacy: "on",
    });
    const i = toApplicationInput(a, "ar");
    expect([i.sector, i.sector_2, i.sector_3]).toEqual(["Tech", "Law", null]);
  });

  it("has its labels in the three languages", async () => {
    const site = (await import("@/i18n/messages/public-site.json")).default as unknown as Record<string, unknown>;
    for (const l of ["ar", "en", "he"] as const) {
      expect(edit[l].sector3.length).toBeGreaterThan(0);
      expect(JSON.stringify(site[l])).toContain("addSector");
    }
  });
});
