import { describe, expect, it } from "vitest";
import onboarding from "@/i18n/messages/onboarding.json";
import { challengesFor, NONE_OPTION } from "@/lib/onboarding-answers";
import { COMPLETION_SECTION, isProfileSection, localAnswer, MOVED_SECTIONS, PRIVATE_SECTIONS, PROFILE_SECTIONS, PUBLIC_SECTIONS, sectionSummary } from "@/lib/profile-sections";
import { COMPLETION_ITEMS } from "@/lib/profile-completion";
import { SECTION_SCHEMAS } from "@/lib/schemas/profile";

// PLAN D92 (Mostafa, 17 Nov 2026): the profile in parts, and onboarding answers that fit the goal.
describe("challenges that fit the goal", () => {
  const C = onboarding.en.challenges.options;
  it("a new job: interviews, knowing someone inside, the CV, salary; never more than four, never 'nothing'", () => {
    expect(challengesFor([0]).map((i) => C[i])).toEqual(["Getting job interviews", "I don't know anyone at my target companies", "Writing a strong CV", "Salary negotiation"]);
    for (const g of [[0], [1], [2], [3], [4], [5], [0, 1, 2, 3, 4, 5], []]) {
      const fit = challengesFor(g);
      expect(fit.length).toBeLessThanOrEqual(4);
      expect(fit.length).toBeGreaterThanOrEqual(2);
      expect(fit).not.toContain(NONE_OPTION.challenges);
      expect(new Set(fit).size).toBe(fit.length);
    }
  });
  it("two goals take turns, and a goal in the member's own words gets the general list", () => {
    expect(challengesFor([0, 1])).toEqual([0, 3, 1, 7]);
    expect(challengesFor([])).toEqual([1, 0, 6, 4]);
  });
  it("an answer already ticked stays in the list when the goal changes", () => {
    expect(challengesFor([1], [5])).toEqual([3, 7, 2, 4, 5]);
    expect(challengesFor([1], [3, NONE_OPTION.challenges!])).toEqual([3, 7, 2, 4]);
  });
});

describe("profile parts (five since PLAN D93)", () => {
  it("three parts members see and two private ones; every completion item opens a part; old parts move", () => {
    expect(PUBLIC_SECTIONS).toEqual(["basics", "about", "help"]);
    expect(PRIVATE_SECTIONS).toEqual(["looking", "contact"]);
    expect(COMPLETION_ITEMS).toContain("expertise");
    for (const k of COMPLETION_ITEMS) expect(PROFILE_SECTIONS).toContain(COMPLETION_SECTION[k]);
    expect(isProfileSection("basics")).toBe(true);
    expect(isProfileSection("work")).toBe(false);
    expect(isProfileSection("admin")).toBe(false);
    expect(MOVED_SECTIONS).toEqual({ work: "basics", goals: "looking", challenges: "looking", cv: "contact" });
    for (const to of Object.values(MOVED_SECTIONS)) expect(PROFILE_SECTIONS).toContain(to);
  });
  const labels = { name: "George Saba", jobField: (k: string) => `field:${k}`, cv: "PDF uploaded" };
  const v = {
    full_name_ar: "جورج سابا", full_name_en: "George Saba", headline: "VP R&D", company: "Intel", bio: " I lead\n teams. ", interests: ["Leadership and management"],
    expertise: ["Chip design", "Team building"],
    help_offers: ["توصية في شركتي", "My own offer"], career_goals: ["A new job"], current_interests: [], job_fields: ["community"], job_roles: ["Partnerships"],
    job_search: "yes" as const, cv_file: null, cv_url: null, phone: "+972500000005",
  };
  it("a line says what each part holds, in the reader's language; an empty part says nothing", () => {
    expect(sectionSummary("basics", v, "en", labels)).toBe("George Saba · VP R&D · Intel");
    expect(sectionSummary("about", v, "en", labels)).toBe("I lead teams.");
    expect(sectionSummary("about", { ...v, bio: "" }, "en", labels)).toBe("Chip design, Team building");
    expect(sectionSummary("about", { ...v, bio: "", expertise: [] }, "en", labels)).toBe("");
    expect(sectionSummary("help", v, "en", labels)).toBe("A referral at my company, My own offer");
    expect(sectionSummary("looking", v, "en", labels)).toBe("A new job, field:community, Partnerships, Leadership and management");
    expect(sectionSummary("looking", v, "ar", labels)).toBe("وظيفة جديدة، field:community، Partnerships، القيادة والإدارة");
    expect(sectionSummary("looking", { ...v, career_goals: [], job_fields: [], job_roles: [], interests: [] }, "en", labels)).toBe("");
    expect(sectionSummary("contact", v, "en", labels)).toBe("\u2066+972500000005\u2069"); // the number keeps its order in an RTL line
    expect(sectionSummary("contact", { ...v, cv_file: "x.pdf" }, "en", labels)).toBe("PDF uploaded · \u2066+972500000005\u2069");
    expect(sectionSummary("contact", { ...v, phone: null }, "en", labels)).toBe("");
  });
  it("a saved answer reads in the reader's language; own words stay", () => {
    expect(localAnswer("help", "توصية في شركتي", "he")).toBe(onboarding.he.help.options[0]);
    expect(localAnswer("goals", "Open a consultancy", "ar")).toBe("Open a consultancy");
  });
});

describe("a part saves only its own fields", () => {
  it("basics needs a name and holds the work fields; contact parses the phone; other fields are left out", () => {
    expect(SECTION_SCHEMAS.basics.safeParse({ full_name_ar: "", full_name_en: "" }).success).toBe(false);
    expect(SECTION_SCHEMAS.basics.parse({ full_name_ar: "سلمى", full_name_en: "", headline: "Data lead", years_experience: "7", bio: "not mine" }))
      .toMatchObject({ full_name_ar: "سلمى", full_name_en: "", headline: "Data lead", years_experience: 7 });
    expect(SECTION_SCHEMAS.basics.parse({ full_name_ar: "سلمى", headline: "Data lead" })).not.toHaveProperty("bio");
    // nobody is asked about sharing the phone or about referrals any more (D93): the forms cannot switch them off
    expect(SECTION_SCHEMAS.contact.parse({ phone: "050-123-0002", show_phone_to_connections: "" })).toEqual({ phone: "+972501230002", ai_opt_out: false });
    expect(SECTION_SCHEMAS.contact.safeParse({ phone: "12" }).success).toBe(false);
    expect(SECTION_SCHEMAS.help.parse({ open_to_referrals: "", open_to: ["hiring"] })).toEqual({ open_to_mentoring: false, mentor_request: false });
    expect(Object.keys(SECTION_SCHEMAS.about.parse({ bio: "Hello", headline: "Lead" })).sort()).toEqual(["bio"]); // never the headline, and "from my experience" is no longer asked
  });
});
