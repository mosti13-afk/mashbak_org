import { describe, expect, it } from "vitest";
import onboarding from "@/i18n/messages/onboarding.json";
import edit from "@/i18n/messages/profile-edit.json";
import guidance from "@/i18n/messages/guidance.json";
import opportunities from "@/i18n/messages/member-opportunities.json";
import { readFileSync } from "node:fs";
import { optionIndex } from "@/lib/onboarding-answers";
import { chosen, ownWords, profileOptions, splitSaved } from "@/lib/profile-choices";
import { jobFit, jobSearchTerms, recommendJobs } from "@/lib/recommend";

// PLAN D91: profile blocks plus "Other", and job suggestions that follow what the member is looking for, not the CV.
describe("profile choices", () => {
  it("saves ticked blocks in the member's language and their own words, and reads them back in any language", () => {
    const saved = chosen("goals", "en", ["0", "2"], "Move into product, Build a team", 10);
    expect(saved).toEqual([onboarding.en.goals.options[0], onboarding.en.goals.options[2], "Move into product", "Build a team"]);
    const back = splitSaved("goals", [onboarding.ar.goals.options[2], "Build a team"]);
    expect([...back.ticked]).toEqual([2]);
    expect(back.own).toEqual(["Build a team"]);
    expect(chosen("interests", "he", [1], "", 10)).toEqual([edit.he.interestOptions[1]]);
    expect([...splitSaved("interests", [edit.ar.interestOptions[3]]).ticked]).toEqual([3]);
  });
  it("splits own words at Latin and Arabic commas and lines, without repeats", () => {
    expect(ownWords("شراكات، مدير مجتمع\nشراكات, x")).toEqual(["شراكات", "مدير مجتمع"]);
  });
  it("leaves mentoring and 'not yet' out of the help blocks, and 'nothing specific' out of challenges", () => {
    expect(profileOptions("help", onboarding.ar.help.options)).toEqual([0, 1, 2, 3]);
    expect(profileOptions("challenges", onboarding.ar.challenges.options)).not.toContain(8);
  });
  it("still recognises the old help answer «دردشة قصيرة عن مجالي» (تشبيك since 17 Nov 2026)", () => {
    expect(optionIndex("help", "دردشة قصيرة عن مجالي")).toBe(1);
    expect(onboarding.ar.help.options[1]).toBe("لقاء تشبيك عن مجالي");
  });
});

describe("job preferences beat the CV", () => {
  const job = (title: string) => ({ company_id: null, is_managerial: false, title, description: "", insiders_count: 0, location: "Tel Aviv", city: null });
  const analyst = { career_goals: [], headline: "Senior Financial Analyst", years_experience: 8, sector: "Finance", city: "Tel Aviv", interests: [], current_interests: [], company_id: null,
    cv_text: "financial analyst budget forecasting fp&a financial analyst controller budget" };
  it("without preferences, the CV and title decide", () => {
    expect(jobFit(job("Financial Analyst"), analyst, []).why.map((w) => w.key)).toContain("role");
  });
  it("with chosen fields and roles, matching jobs come first and CV-only matches no longer count as a fit", () => {
    const v = { ...analyst, job_fields: ["community"], job_roles: ["Partnerships"] };
    const fit = jobFit(job("Community Manager"), v, []);
    expect(fit.why[0].key).toBe("target");
    expect(guidance.en.rec.why.target).toBe("In the fields and roles you chose");
    const cvOnly = jobFit(job("Financial Analyst"), v, []);
    expect(cvOnly.why.map((w) => w.key)).not.toContain("role");
    expect(cvOnly.why.map((w) => w.key)).not.toContain("cv");
    const ranked = recommendJobs([job("Financial Analyst"), job("Head of Partnerships"), job("Community Manager")], v, [], { limit: 3, matchedOnly: true });
    expect(ranked.map((r) => r.j.title).sort()).toEqual(["Community Manager", "Head of Partnerships"]);
  });
  it("looks jobs up by the chosen fields and roles, not the CV", () => {
    const terms = jobSearchTerms({ headline: "Financial Analyst", interests: [], cv_text: "financial analyst", job_fields: ["community"], job_roles: ["Partnerships"] });
    expect(terms[0]).toBe("partnerships");
    expect(terms).toContain("community");
    expect(terms).not.toContain("financial");
  });
});

// Review 17 Nov 2026: a reason without a label showed as nothing, so every reason key the recommender gives has one
describe("reason labels", () => {
  it("every reason key in lib/recommend.ts has a label in ar, en and he", () => {
    const keys = [...new Set([...readFileSync("src/lib/recommend.ts", "utf8").matchAll(/key: "([a-zA-Z]+)"/g)].map((m) => m[1]))];
    expect(keys.length).toBeGreaterThan(10);
    for (const l of ["ar", "en", "he"] as const) {
      const labels = { ...opportunities[l].fit, ...guidance[l].rec.why } as Record<string, string>;
      for (const k of keys) expect(labels[k], `${l}.${k}`).toBeTruthy();
    }
  });
});

describe("profile choices keep older answers (review 17 Nov 2026)", () => {
  it("an older answer with a comma, or over 80 characters, stays whole when the profile is saved again", () => {
    const old = "Grow, step by step, into a leadership role in a large international company with teams abroad";
    expect(ownWords(`${old}, Learn Python`, 80, [old])).toEqual([old, "Learn Python"]);
    expect(chosen("goals", "en", [], `${old}, Learn Python`, 10, [old])).toEqual([old, "Learn Python"]);
  });
  it("an earlier answer stays whole only as a whole item, never inside longer words (re-review 17 Nov 2026)", () => {
    expect(ownWords("Grow into leadership at a startup", 80, ["Grow into leadership"])).toEqual(["Grow into leadership at a startup"]);
    expect(ownWords("Data, AI in retail", 80, ["AI"])).toEqual(["Data", "AI in retail"]);
    expect(ownWords("Sales Ops, Retail", 80, ["Sales"])).toEqual(["Sales Ops", "Retail"]);
    expect(ownWords("Data، Sales (B2B), Retail", 80, ["Sales (B2B)"])).toEqual(["Data", "Sales (B2B)", "Retail"]);
  });
  it("options that are not shown on the profile cannot be saved by hand", () => {
    expect(chosen("help", "en", ["4", "5"], "", 8)).toEqual([]);
  });
});
