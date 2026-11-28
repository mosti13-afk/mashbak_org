import { describe, expect, it } from "vitest";
import { isBlockedCompany } from "@/lib/blocked-companies";
import { isExcludedJob } from "@/lib/blocked-jobs";
import { seatNote } from "@/i18n/count";
import { nearMatch, askFit, eventFit, jobFit, personFit, recommendAsks, recommendEvents, recommendJobs, recommendPeople, jobSearchTerms, roleOf, strongMatch, words, givesMostly, recommendHelpees, askStarters, askQuestions, eventSuits } from "@/lib/recommend";
import { looksManagerial } from "@/server/careers";
import { regionOf } from "@/lib/regions";
import { fieldTerms } from "@/lib/job-fields";
import { groupTag } from "@/lib/groups";

// Recommendations from the member's profile (Mostafa, 12 Nov 2026): every suggestion has a reason the member can check.

const viewer = (o: Partial<Parameters<typeof jobFit>[1]> = {}) => ({
  career_goals: [] as string[], headline: null as string | null, years_experience: null as number | null, sector: null as string | null,
  city: null as string | null, interests: [] as string[], current_interests: [] as string[], company_id: null as string | null, ...o,
});
const job = (o: Partial<Parameters<typeof jobFit>[0]> = {}) => ({
  company_id: null as string | null, is_managerial: false, title: "Accountant", description: "Books", insiders_count: 0, location: null as string | null, city: null as string | null, ...o,
});
const person = (o: Partial<Parameters<typeof personFit>[0]> = {}) => ({ id: "m", headline: null, sector: null, city: null, company: null, company_id: null, interests: [], help_offers: [], open_to_mentoring: false, ...o });
const event = (o: Partial<Parameters<typeof eventFit>[0]> = {}) => ({
  id: "e", title: { en: "Community meetup" }, description: { en: "An evening together" }, location: { en: "Tel Aviv" }, is_online: false,
  starts_at: "2026-12-01T16:00:00Z", my_registration: null, ...o,
}) as Parameters<typeof eventFit>[0];

describe("words", () => {
  it("splits in three languages, drops short words and the Arabic article", () => {
    expect(words("Senior Data-Engineer (BI)")).toEqual(["senior", "data", "engineer", "bi"]);
    expect(words("مهندسة البيانات في حيفا")).toEqual(["مهندسة", "بيانات", "حيفا"]);
    expect(words("מנהלת מוצר")).toEqual(["מנהלת", "מוצר"]);
  });
});

describe("jobs", () => {
  it("the member's role in the title leads, generic words alone do not count", () => {
    const v = viewer({ headline: "Senior Data Engineer" });
    expect(jobFit(job({ title: "Data Engineer" }), v, []).why).toEqual([{ key: "role" }]);
    expect(jobFit(job({ title: "Data Platform Engineer" }), v, []).score).toBeLessThan(jobFit(job({ title: "Data Engineer, Data Platform" }), viewer({ headline: "Data platform engineer" }), []).score);
    expect(jobFit(job({ title: "Senior Mechanical Engineer" }), v, [])).toEqual({ score: 0, why: [] });
  });

  it("an interest and the city add reasons; at most two are shown, strongest first", () => {
    const v = viewer({ headline: "Product Designer", interests: ["Fintech", "AI"], city: "Haifa" });
    const r = jobFit(job({ title: "Product Designer", description: "Join our fintech team", location: "Haifa, Israel" }), v, []);
    expect(r.why).toEqual([{ key: "role" }, { key: "interest", x: "Fintech" }]);
    expect(jobFit(job({ title: "Lawyer", location: "Haifa, Israel" }), v, []).why).toEqual([{ key: "city" }]);
    // "AI" must be a word, not a part of one
    expect(jobFit(job({ title: "Maintenance lead", description: "Daily repairs" }), v, []).why).toEqual([]);
  });

  it("keeps the earlier rules: a followed company and a management goal", () => {
    const v = viewer({ career_goals: ["Moving into management"] });
    expect(jobFit(job({ company_id: "c1", is_managerial: true, title: "Team Lead" }), v, ["c1"]).why).toEqual([{ key: "follow" }, { key: "mgmt" }]);
    // a management role alone supports a fit and does not make one
    expect(recommendJobs([job({ is_managerial: true, title: "Creative Manager" })], v, [], { limit: 3, matchedOnly: true })).toEqual([]);
  });

  it("ranks by fit and can return only jobs with a reason", () => {
    const v = viewer({ headline: "QA Engineer", city: "Nazareth" });
    const jobs = [job({ title: "Chef" }), job({ title: "QA Automation Engineer" }), job({ title: "Driver", location: "Nazareth" })];
    expect(recommendJobs(jobs, v, [], { limit: 3 }).map((x) => x.j.title)).toEqual(["QA Automation Engineer", "Driver", "Chef"]);
    // the city alone does not make a job fit
    expect(recommendJobs(jobs, v, [], { limit: 3, matchedOnly: true }).map((x) => x.j.title)).toEqual(["QA Automation Engineer"]);
    expect(recommendJobs([job()], viewer(), [], { limit: 3, matchedOnly: true })).toEqual([]);
  });
});

describe("UX review of 13 Nov 2026", () => {
  it("a role is a kind of work about a subject: a product manager is not a product engineer", () => {
    expect(roleOf("Senior Product Manager")).toEqual({ family: "manager", head: ["product"], topics: ["product"] });
    expect(roleOf("Fuse Configuration Manager \u2013 IC Product Engineering").head).toEqual(["fuse", "configuration"]);
    const pm = viewer({ headline: "Senior Product Manager" });
    for (const t of ["Fuse Configuration Manager \u2013 IC Product Engineering", "Senior Mechanical Hardware Design Engineer, IC Product", "Senior Product System Engineer", "Test Product Engineer"])
      expect(jobFit(job({ title: t }), pm, []).why, t).toEqual([]);
    for (const t of ["Product Manager - Premium Services", "Principal/ Senior Product Manager (Machines and Secrets- Idira)", "Sr Product Manager - Cortex cloud ASPM", "Technical Product Manager"])
      expect(jobFit(job({ title: t }), pm, []).why, t).toEqual([{ key: "role" }]);
    // one shared word in another kind of job is not the member's role
    const infra = viewer({ headline: "Project Manager, Infrastructure" });
    expect(jobFit(job({ title: "Senior Software Engineer \u2013 Infrastructure & Network Automation" }), infra, []).why).toEqual([]);
    expect(jobFit(job({ title: "Data Center Deployment Specialist" }), viewer({ headline: "Data Analyst (career change)" }), []).why).toEqual([]);
    expect(jobFit(job({ title: "Data Analyst - Customer Care (Base44)" }), viewer({ headline: "Data Analyst (career change)" }), []).why).toEqual([{ key: "role" }]);
  });

  it("a member who chose management also matches a manager of their own subject", () => {
    const eng = viewer({ headline: "Senior Software Engineer" });
    expect(jobFit(job({ title: "Software Manager, ITPE", is_managerial: true }), eng, []).why).toEqual([]);
    expect(jobFit(job({ title: "Software Manager, ITPE", is_managerial: true }), { ...eng, career_goals: ["Moving into management"] }, []).why).toEqual([{ key: "role" }, { key: "mgmt" }]);
  });

  it("a stated interest outranks colleagues inside, and management is never assumed", () => {
    const cpa = viewer({ headline: "Senior Accountant, CPA", years_experience: 9, interests: ["FP&A", "Audit"] });
    const jobs = [
      ...["Senior NPI Engineering Build Manager", "Senior Manager, Engineering Vendor Management", "Software Manager, ITPE"].map((title) => job({ title, company_id: "nv", is_managerial: true, insiders_count: 3 })),
      job({ title: "FP&A analyst", company_id: "wix", insiders_count: 1 }),
    ];
    const r = recommendJobs(jobs, cpa, [], { limit: 4 });
    expect(r[0].j.title).toBe("FP&A analyst");
    expect(r[0].why[0]).toEqual({ key: "interest", x: "FP&A" });
    expect(r.flatMap((x) => x.why.map((w) => w.key))).not.toContain("mgmt");
    expect(recommendJobs(jobs, cpa, [], { limit: 4, matchedOnly: true }).map((x) => x.j.title)).toEqual(["FP&A analyst"]);
    expect(strongMatch([{ key: "insiders" }])).toBe(false);
    expect(strongMatch([{ key: "sector" }, { key: "mgmt" }])).toBe(false);
  });

  it("the subject comes from the head of the member's own title, and leaders are shown roles that lead", () => {
    const infra = viewer({ headline: "Project Manager, Infrastructure" });
    expect(jobFit(job({ title: "Director, Networking AI and HPC Clusters Infrastructure" }), infra, []).why).toEqual([]);
    expect(jobFit(job({ title: "Senior Project Manager, PE" }), infra, []).why).toEqual([{ key: "role" }]);
    const director = viewer({ headline: "Director of Engineering", interests: ["Architecture"] });
    expect(jobFit(job({ title: "Physical Layer Firmware Architecture Engineer" }), director, []).why).toEqual([]);
    expect(jobFit(job({ title: "Manager, DFT Architecture" }), director, []).why).toEqual([{ key: "interest", x: "Architecture" }]);
    // 14 Nov 2026: an interest is also looked up by the word job titles use for its field ("FP&A" as "finance")
    expect(jobSearchTerms({ headline: "Senior Product Manager", interests: ["FP&A", "AI"] })).toEqual(["product", "fp&a", "product manager", "product owner", "finance"]);
  });

  it("at most two jobs of one company while another company has jobs", () => {
    const v = viewer({ headline: "Software Engineer" });
    const jobs = [...[1, 2, 3, 4].map((n) => job({ title: `Software Engineer ${n}`, company_id: "nv" })), job({ title: "Software Engineer, Tools", company_id: "wix" }), job({ title: "Chef", company_id: "x" })];
    expect(recommendJobs(jobs, v, [], { limit: 4 }).map((x) => x.j.company_id)).toEqual(["nv", "nv", "wix", "x"]);
    expect(recommendJobs(jobs.slice(0, 4), v, [], { limit: 4 })).toHaveLength(4);
  });

  it("people: one per company first", () => {
    const v = viewer({ sector: "Software" });
    const ms = [person({ id: "a", sector: "Software", company_id: "amdocs" }), person({ id: "b", sector: "Software", company_id: "amdocs" }), person({ id: "c", sector: "Software", company_id: "wix" }), person({ id: "d", company_id: "x" })];
    expect(recommendPeople(ms, v, [], { limit: 3, rotate: () => 0 }).map((x) => x.m.id)).toEqual(["a", "c", "d"]);
  });

  it("management tag: the role itself, not Principal or a word in brackets", () => {
    expect(looksManagerial("Principal Storage Software Engineer - DGX Cloud")).toBe(false);
    expect(looksManagerial("Senior Staff C++ Engineer (Endpoint Privilege Manager - Idira)")).toBe(false);
    expect(looksManagerial("Software Manager, ITPE")).toBe(true);
    expect(looksManagerial("Director, Software Engineering")).toBe(true);
  });

  it("defense-sector roles and warehouse or shift work are left out", () => {
    for (const t of ["Major Account Manager Public Sector & Defense", "\u05de\u05dc\u05e7\u05d8\u05d9\u05dd- \u05d5\u05d5\u05dc\u05d8 \u05de\u05e8\u05e7\u05d8- \u05e8\u05d7\u05d5\u05d1\u05d5\u05ea", "\u05d0\u05d7\u05e8\u05d0\u05d9/\u05ea \u05de\u05e9\u05de\u05e8\u05ea \u05d0\u05e9\u05d3\u05d5\u05d3 (Shift Supervisor, Ashdod)", "Warehouse Associate"])
      expect(isExcludedJob(t), t).toBe(true);
    // production-line work at the factories of the companies added on 13 Nov 2026
    for (const t of ["Machine Operator \u05de\u05e4\u05e2\u05d9\u05dc/\u05ea \u05de\u05db\u05d5\u05e0\u05d4", "Production Worker", "\u05e2\u05d5\u05d1\u05d3/\u05ea \u05d9\u05d9\u05e6\u05d5\u05e8"]) expect(isExcludedJob(t), t).toBe(true);
    for (const t of ["Production Financial Analyst- Hadera & Gilboa", "MRO Procurement Manager", "Executive Production"]) expect(isExcludedJob(t), t).toBe(false);
    for (const t of ["Store Manager", "Supply Chain Manager (WM)", "Senior Product Manager", "Head of Public Policy - Israel", "Principal Security Researcher"])
      expect(isExcludedJob(t), t).toBe(false);
  });

  it("seats: a few left, or how many registered, never a large number of empty seats", () => {
    expect(seatNote("en", 200, 0)).toBeNull();
    expect(seatNote("en", 80, 1)).toBeNull();
    expect(seatNote("en", 30, 22)).toBe("8 seats left");
    expect(seatNote("en", 200, 40)).toBe("40 registered");
    expect(seatNote("en", null, 12)).toBe("12 registered");
    expect(seatNote("en", 30, 30)).toBeNull();
  });
});

describe("the member's field and interests in job titles (Mostafa, 14 Nov 2026)", () => {
  it("a field chosen in Arabic meets an English job title, as a reason that makes the job fit", () => {
    const finance = viewer({ headline: "Community Leader", sector: "تحليل مالي" });
    const fit = jobFit(job({ title: "Financial Controller", description: "Month end close" }), finance, []);
    expect(fit.why).toEqual([{ key: "field" }]);
    expect(strongMatch(fit.why)).toBe(true);
    for (const t of ["Senior Accountant", "FP&A Analyst", "Payroll Specialist (Israel)", "Tax Manager"]) expect(jobFit(job({ title: t }), finance, []).why, t).toContainEqual({ key: "field" });
    for (const t of ["Senior Software Engineer", "ASIC Design Engineer", "Product Manager"]) expect(jobFit(job({ title: t, description: "Work with finance" }), finance, []).why, t).toEqual([]);
    expect(jobFit(job({ title: "Community Manager" }), viewer({ sector: "تنمية مجتمعية" }), []).why).toEqual([{ key: "field" }]);
    expect(jobFit(job({ title: "HR Business Partner" }), viewer({ sector: "موارد بشرية" }), []).why).toEqual([{ key: "field" }]);
    expect(jobFit(job({ title: "Backend Developer" }), viewer({ sector: "Software" }), []).why).toEqual([{ key: "field" }]);
  });

  it("phrases, not loose words: a product field is not a product engineer, a design field is not chip design", () => {
    const product = viewer({ sector: "إدارة منتجات" });
    expect(jobFit(job({ title: "IC Product Engineer" }), product, []).why).toEqual([]);
    expect(jobFit(job({ title: "Product Manager, Growth" }), product, []).why).toEqual([{ key: "field" }]);
    const ux = viewer({ sector: "تجربة المستخدم وتصميم الواجهات" });
    expect(jobFit(job({ title: "ASIC Design Engineer" }), ux, []).why).toEqual([]);
    expect(jobFit(job({ title: "Senior UX Designer" }), ux, []).why).toEqual([{ key: "field" }]);
    expect(fieldTerms("تطبيقات الهاتف")).toEqual([]); // "طب" inside another word is not medicine
    expect(fieldTerms("Leadership")).toEqual([]);
    expect(fieldTerms(null)).toEqual([]);
  });

  it("an interest from the list counts by the words titles use for it, and a leader is still shown only roles that lead", () => {
    const v = viewer({ headline: "Community Leader", interests: ["المالية والاستثمار"] });
    expect(jobFit(job({ title: "Treasury Analyst" }), v, []).why).toEqual([{ key: "interest", x: "المالية والاستثمار" }]);
    const director = viewer({ headline: "Director of Finance", sector: "محاسبة" });
    expect(jobFit(job({ title: "Junior Accountant" }), director, []).why).toEqual([]);
    expect(jobFit(job({ title: "Finance Manager" }), director, []).why).toContainEqual({ key: "field" });
    expect(jobSearchTerms({ headline: "Community Leader", interests: [], sector: "تحليل مالي" })).toEqual(["community", "finance", "financial", "fp&a", "social impact"]);
  });

  it("the daily rotation orders jobs that fit about equally, and never lifts a weaker fit over a stronger one", () => {
    const v = viewer({ sector: "محاسبة", interests: ["Budget"] });
    const jobs = [
      { ...job({ title: "Accountant" }), id: "a" }, { ...job({ title: "Tax Analyst" }), id: "b" }, { ...job({ title: "Payroll Lead" }), id: "c" },
      { ...job({ title: "Budget Controller" }), id: "best" },
    ];
    const order = (r: Record<string, number>) => recommendJobs(jobs, v, [], { limit: 4, matchedOnly: true, perCompany: 9, rotate: (j) => r[j.id] }).map((x) => x.j.id);
    expect(order({ a: 0.9, b: 0.1, c: 0.5, best: 0.99 })).toEqual(["best", "b", "c", "a"]);
    expect(order({ a: 0.1, b: 0.9, c: 0.5, best: 0.99 })).toEqual(["best", "a", "c", "b"]);
    // never more than two of one company with strictCap, even when that leaves the block short
    const one = [1, 2, 3, 4].map((n) => ({ ...job({ title: `Accountant ${n}`, company_id: "c1" }), id: `c${n}` }));
    expect(recommendJobs(one, v, [], { limit: 4, matchedOnly: true, strictCap: true })).toHaveLength(2);
    expect(recommendJobs(one, v, [], { limit: 4, matchedOnly: true })).toHaveLength(4);
    // without a rotation the input order holds, as before
    expect(recommendJobs(jobs, v, [], { limit: 4, matchedOnly: true, perCompany: 9 }).map((x) => x.j.id)).toEqual(["best", "a", "b", "c"]);
  });
});

describe("UX review of 13 Nov 2026, second batch", () => {
  it("someone new to a field is not shown senior roles as close to their role", () => {
    const dina = viewer({ headline: "Data Analyst (career change)" });
    expect(jobFit(job({ title: "Senior Business Intelligence Analyst" }), dina, []).why).toEqual([]);
    expect(jobFit(job({ title: "Data Analyst - Customer Care (Base44)" }), dina, []).why).toEqual([{ key: "role" }]);
    expect(jobFit(job({ title: "Senior Data Analyst" }), viewer({ headline: "Data Analyst", career_goals: ["تغيير المجال"] }), []).why).toEqual([]);
  });

  it("a member who joined to help: only the helping goal, or director and above", () => {
    expect(givesMostly(viewer({ career_goals: ["مساعدة أعضاء آخرين"] }))).toBe(true);
    expect(givesMostly(viewer({ career_goals: ["مساعدة أعضاء آخرين", "وظيفة جديدة"] }))).toBe(false);
    expect(givesMostly(viewer({ headline: "VP R&D", career_goals: ["A new job"] }))).toBe(true);
    expect(givesMostly(viewer({ headline: "Senior Engineer", career_goals: ["Moving into management"] }))).toBe(false);
  });

  it("members a giver could help, by the goals they share and the giver's offers", () => {
    const george = { ...viewer({ career_goals: ["Helping other members"] }), help_offers: ["Career mentoring"] };
    const ms = [
      { ...person({ id: "a" }), career_goals: ["Finding a mentor"] },
      { ...person({ id: "b" }), career_goals: ["Growing my professional network"] },
      { ...person({ id: "c" }), career_goals: ["إيجاد مرشد أو مرشدة"] },
      { ...person({ id: "d" }), career_goals: ["Looking for a mentor in product"] },
    ];
    // someone looking for a mentor is shown only to an approved mentor (13 Nov 2026)
    expect(recommendHelpees(ms, george, { limit: 3, rotate: () => 0 })).toEqual([]);
    const r = recommendHelpees(ms, { ...george, open_to_mentoring: true }, { limit: 3, rotate: () => 0 });
    expect(r.map((x) => x.m.id)).toEqual(["a", "c", "d"]);
    expect(r[0].why).toEqual([{ key: "gGoal" }]); // the goal is private since D93: the reason does not name it
    // never a member of the giver's own company: a colleague must not read a private goal from this list (review 22 Nov)
    const mentor = { ...george, open_to_mentoring: true, company_id: "c9", company: "Acme" };
    const colleagues = [{ ...person({ id: "x", company_id: "c9" }), career_goals: ["Finding a mentor"] }, { ...person({ id: "y", company: "acme " }), career_goals: ["Finding a mentor"] }, ms[0]];
    expect(recommendHelpees(colleagues, mentor, { limit: 3, rotate: () => 0 }).map((x) => x.m.id)).toEqual(["a"]);
    // "A new job" never puts a member on this list, in the option's words or the member's own (22 Nov: the one goal
    // nobody should be able to work out); other goals of the same member still count
    const referrer = { ...george, help_offers: ["A referral at my company", "A CV review"] };
    const seekers = [{ ...person({ id: "j1" }), career_goals: ["A new job"] }, { ...person({ id: "j2" }), career_goals: ["Looking for a new job in finance"] },
      { ...person({ id: "j3" }), career_goals: ["A new job", "Changing field"] }];
    expect(recommendHelpees(seekers, referrer, { limit: 5, rotate: () => 0 }).map((x) => x.m.id)).toEqual(["j3"]);
    expect(recommendHelpees(seekers, { ...george, help_offers: [] }, { limit: 5, rotate: () => 0 }).map((x) => x.m.id)).toEqual(["j3"]);
    // growing a network is served by a short chat
    expect(recommendHelpees(ms, { ...george, help_offers: ["A short chat about my field"] }, { limit: 3, rotate: () => 0 }).map((x) => x.m.id)).toEqual(["b"]);
  });

  it("starter posts come from the member's own challenge and offers, never from 'nothing specific'", () => {
    expect(askStarters({ current_interests: ["Salary negotiation", "Nothing specific right now"], help_offers: ["A CV review", "A mock interview"] }))
      .toEqual([{ kind: "ask", x: "Salary negotiation" }, { kind: "offer", x: "A CV review" }, { kind: "offer", x: "A mock interview" }]);
    expect(askStarters({ current_interests: [], help_offers: [] })).toEqual([]);
  });

  it("suggested questions follow the first goal and the first challenge", () => {
    expect(askQuestions(viewer({ career_goals: ["Changing field"], current_interests: ["Writing a strong CV"] }))).toEqual([{ from: "goal", i: 2 }, { from: "challenge", i: 5 }]);
    expect(askQuestions(viewer())).toEqual([{ from: "goal", i: 3 }, { from: "challenge", i: 1 }]);
    // management as a goal and as the challenge is one question, not two
    expect(askQuestions(viewer({ career_goals: ["Moving into management"], current_interests: ["My first management role"] }))).toEqual([{ from: "goal", i: 1 }, { from: "goal", i: 3 }]);
  });

  it("an event suits the member when online, in their city or with a reason", () => {
    expect(eventSuits(event({ is_online: true }), viewer())).toBe(true);
    expect(eventSuits(event({ location: { en: "Haifa" } }), viewer({ city: "Haifa" }))).toBe(true);
    expect(eventSuits(event({ location: { en: "Nazareth" } }), viewer({ city: "Rahat" }))).toBe(false);
  });
});

describe("recommended jobs for a member no job fits (Mostafa, 15 Nov 2026, PLAN D70)", () => {
  // A community leader in Akko: no open job names the role or the field, so before this the pages fell back to "newest"
  const v = viewer({ headline: "Community Leader", sector: "social", city: "عكا" });
  it("a job in the member's part of the country is close to the profile, weaker than one in the member's city", () => {
    const north = jobFit(job({ title: "Mechanical Team Manager", location: "Israel, Yokneam" }), v, []);
    expect(north).toEqual({ score: 0.5, why: [{ key: "region" }] });
    expect(strongMatch(north.why)).toBe(false);
    expect(jobFit(job({ title: "Chip Designer", location: "Israel, Tel Aviv" }), v, [])).toEqual({ score: 0, why: [] });
    const city = jobFit(job({ title: "Store Planner", city: "عكا" }), v, []);
    expect(city).toEqual({ score: 1, why: [{ key: "city" }] });
    // no city on the profile: nothing is "in your part of the country"
    expect(jobFit(job({ location: "Israel, Yokneam" }), viewer(), []).score).toBe(0);
  });

  it("a Co-Impact partner company counts without a sentence of its own (the row carries the badge)", () => {
    expect(jobFit(job({ title: "Chip Designer", company_ref: { is_partner: true } }), v, [])).toEqual({ score: 0.5, why: [] });
    expect(jobFit(job({ title: "Chip Designer", company_ref: { is_partner: false } }), v, []).score).toBe(0);
  });

  it("the closest jobs lead: the north and partner companies before the rest, and never as a job that fits", () => {
    const pool = [
      job({ title: "Chip Designer", location: "Israel, Tel Aviv" }),
      job({ title: "Validation Engineer", location: "Haifa, Israel", company_ref: { is_partner: true } }),
      job({ title: "Mechanical Team Manager", location: "Israel, Yokneam" }),
    ];
    expect(recommendJobs(pool, v, [], { limit: 2, matchedOnly: true })).toEqual([]);
    const close = recommendJobs(pool, v, [], { limit: 2 }).filter((x) => x.score > 0);
    expect(close.map((x) => x.j.title)).toEqual(["Validation Engineer", "Mechanical Team Manager"]);
  });
});

describe("groups (UX review 13 Nov 2026, item 27)", () => {
  it("a group's posts carry the first part of its Arabic name", () => {
    expect(groupTag({ slug: "accountnet-accounting-hub", title: { ar: "نتAccount | ملتقى المحاسبين", en: "AccountNet | Accountants hub", he: "x" } })).toBe("نتAccount");
    expect(groupTag({ slug: "x-club", title: { ar: "", en: "", he: "" } })).toBe("x-club");
  });
});

describe("regions (UX review 13 Nov 2026, items 28 and 30)", () => {
  it("names the region of a city or a place in any language; the longest name wins", () => {
    expect(regionOf("حيفا")).toBe("north");
    expect(regionOf("حيفا، مجمّع مَتام")).toBe("north");
    expect(regionOf("رهط")).toBe("south");
    expect(regionOf("عرعرة النقب")).toBe("south");
    expect(regionOf("عرعرة")).toBe("north");
    expect(regionOf("Israel, Tel Aviv")).toBe("centre");
    expect(regionOf("Be’er Sheva, Israel")).toBe("south");
    expect(regionOf("رام الله")).toBe("jerusalem");
    expect(regionOf("Zoom")).toBeNull();
    expect(regionOf(null)).toBeNull();
  });
});

describe("people", () => {
  it("someone who can help with what the member is working on comes first, with that offer as the reason", () => {
    const v = viewer({ current_interests: ["Getting job interviews"], sector: "Software" });
    expect(personFit(person({ help_offers: ["CV", "Technical interviews"], sector: "Software" }), v, []).why).toEqual([{ key: "pHelp", x: "Technical interviews" }]);
    // "interviews" alone is too wide: interviews of another field are no help, a general mock interview is
    expect(personFit(person({ help_offers: ["Finance interviews"], sector: "Finance" }), v, []).why).toEqual([]);
    expect(personFit(person({ help_offers: ["مقابلات مالية"], sector: "Finance" }), viewer({ current_interests: ["الوصول إلى مقابلات عمل"], sector: "الهندسة" }), []).why).toEqual([]);
    expect(personFit(person({ help_offers: ["مقابلة تجريبية"], sector: "Finance" }), viewer({ current_interests: ["الوصول إلى مقابلات عمل"] }), []).why).toEqual([{ key: "pHelp", x: "مقابلة تجريبية" }]);
    expect(personFit(person({ sector: "software" }), v, []).why).toEqual([{ key: "sector" }]);
    expect(personFit(person({ sector: "Finance" }), v, [])).toEqual({ score: 0, why: [] });
  });

  it("followed company, mentoring, leadership and shared interests are reasons", () => {
    expect(personFit(person({ company_id: "c1", company: "Wix" }), viewer(), ["c1"]).why).toEqual([{ key: "pFollow", x: "Wix" }]);
    expect(personFit(person({ open_to_mentoring: true }), viewer({ career_goals: ["Finding a mentor"] }), []).why).toEqual([{ key: "pMentor" }]);
    expect(personFit(person({ open_to_mentoring: true }), viewer(), []).why).toEqual([]);
    expect(personFit(person({ headline: "Engineering Manager" }), viewer({ career_goals: ["دور إداري"] }), []).why).toEqual([{ key: "pLead" }]);
    expect(personFit(person({ interests: ["Hiring", "AI"] }), viewer({ interests: ["ai"] }), []).why).toEqual([{ key: "pInterest" }]); // private since D93: not named
  });

  it("an area of expertise the person listed is a reason when it meets what the member wants (D93)", () => {
    const bashar = person({ expertise: ["Renewable energy accounting", "Tax"] });
    expect(personFit(bashar, viewer({ interests: ["Renewable energy"] }), []).why).toEqual([{ key: "pExpert", x: "Renewable energy accounting" }]);
    expect(personFit(bashar, viewer({ interests: ["Design"] }), []).why).toEqual([]);
    expect(personFit(person({}), viewer({ interests: ["Tax"] }), []).why).toEqual([]);
  });

  it("the daily rotation only orders members who match equally", () => {
    const v = viewer({ sector: "Software" });
    const members = [person({ id: "a" }), person({ id: "b", sector: "Software" }), person({ id: "c" })];
    const rotate = (id: string) => ({ a: 0.9, b: 0.1, c: 0.5 })[id] ?? 0;
    expect(recommendPeople(members, v, [], { limit: 3, rotate }).map((x) => x.m.id)).toEqual(["b", "a", "c"]);
  });
});

describe("events", () => {
  it("registered events first, then the best fit, then the soonest", () => {
    const v = viewer({ interests: ["Leadership"], city: "Haifa" });
    const events = [
      event({ id: "soon" }),
      event({ id: "fit", title: { en: "Leadership circle", ar: "دائرة القيادة" } }),
      event({ id: "mine", my_registration: { status: "registered" } as never }),
    ];
    const r = recommendEvents(events, v, { limit: 3 });
    expect(r.map((x) => x.e.id)).toEqual(["mine", "fit", "soon"]);
    expect(r[1].why).toEqual([{ key: "interest", x: "Leadership" }]);
  });

  it("a management goal, the member's challenge and the city count", () => {
    expect(eventFit(event({ title: { en: "Your first management role" } }), viewer({ career_goals: ["Moving into management"] })).why).toEqual([{ key: "eGoal" }]);
    expect(eventFit(event({ title: { en: "Salary negotiation workshop" } }), viewer({ current_interests: ["Salary negotiation"] })).why).toEqual([{ key: "eNeed" }]);
    expect(eventFit(event({ location: { en: "Haifa" } }), viewer({ city: "Haifa" })).why).toEqual([{ key: "city" }]);
    expect(eventFit(event({ location: { en: "Haifa" }, is_online: true }), viewer({ city: "Haifa" })).why).toEqual([]);
  });
});

describe("asks and offers", () => {
  const ask = (o: Partial<Parameters<typeof askFit>[0]> = {}) => ({ id: "a", member_id: "other", kind: "ask" as const, title: "Anything", body: "", tags: [], my_reply: false, ...o });

  it("an ask the member can answer, an offer close to what the member is looking for", () => {
    const v = { ...viewer({ headline: "Product Designer", career_goals: ["Moving into management"] }), help_offers: ["A CV review"] };
    expect(askFit(ask({ title: "Could someone review my CV before Sunday?" }), v).why).toEqual([{ key: "aHelp" }]);
    expect(askFit(ask({ title: "Looking for a product mentor" }), v).why).toEqual([{ key: "aHelp" }]);
    expect(askFit(ask({ kind: "offer", title: "Happy to talk about a first management role" }), v).why).toEqual([{ key: "aNeed" }]);
    expect(askFit(ask({ kind: "offer", title: "Free accounting templates" }), v)).toEqual({ score: 0, why: [] });
    // an ask is matched against what the member offers, not what the member wants
    expect(askFit(ask({ title: "Tips on management interviews?" }), v)).toEqual({ score: 0, why: [] });
  });

  it("leaves out the member's own posts and the ones already answered, best fit first, then newest", () => {
    const v = { ...viewer(), help_offers: ["Mock interview"] };
    const list = [ask({ id: "new" }), ask({ id: "mine", member_id: "me", title: "Mock interview please" }), ask({ id: "done", my_reply: true, title: "Mock interview" }), ask({ id: "fit", title: "A mock interview for a data role" })];
    expect(recommendAsks(list, v, "me", { limit: 3 }).map((x) => x.a.id)).toEqual(["fit", "new"]);
  });
});

describe("blocked companies", () => {
  it("arms makers by name, alias or website, in three languages", () => {
    for (const names of [["Elbit Systems"], ["elbit"], ["إلبيت"], ["אלביט מערכות"], ["Rafael Advanced Defense Systems"], ["IAI"], ["Israel Aerospace Industries"], ["Lockheed Martin"]]) {
      expect(isBlockedCompany({ names }), names[0]).toBe(true);
    }
    expect(isBlockedCompany({ names: ["Acme"], urls: ["https://www.elbitsystems.com/careers"] })).toBe(true);
    expect(isBlockedCompany({ names: ["Acme"], urls: ["careers.iai.co.il"] })).toBe(true);
  });

  it("leaves other companies alone", () => {
    for (const names of [["Amdocs"], ["Rafael Cohen Consulting"], ["Elbitara"], ["Maintain AI"], ["Boeing"], ["Intel"], [null, ""]]) {
      expect(isBlockedCompany({ names: names as (string | null)[] }), String(names[0])).toBe(false);
    }
    expect(isBlockedCompany({ names: ["Acme"], urls: ["https://notelbitsystems.com", "not a url", null] })).toBe(false);
  });
});

describe("the position, the field, the company and the bio (Mostafa, 15 Nov 2026, D78)", () => {
  const mostafa = viewer({
    headline: "قائد مجتمع في Co-Impact | تشبيك مهني وأفكار تسويقية إبداعية", sector: "منظمات غير ربحية", city: "القدس",
  });
  it("the work the member's own title names meets English job titles, for the same kind of role", () => {
    for (const t of ["Communications Manager, Social", "Marketing Manager ANI", "Senior Product Marketing Manager", "Community Manager"])
      expect(jobFit(job({ title: t }), mostafa, []).why, t).toContainEqual({ key: "role" });
    for (const t of ["Performance Marketing Analyst", "Senior Mechanical Design Engineer", "Senior Systems Engineer", "Indirect Tax Manager"])
      expect(strongMatch(jobFit(job({ title: t }), mostafa, []).why), t).toBe(false);
    expect(jobSearchTerms(mostafa)).toEqual(expect.arrayContaining(["community", "marketing"]));
  });
  it("the bio is a weaker second source", () => {
    const v = viewer({ headline: "Team member", bio: "I run marketing campaigns for small businesses" });
    const fit = jobFit(job({ title: "Marketing Manager" }), v, []);
    expect(fit.why).toEqual([{ key: "role" }]);
    expect(fit.score).toBeLessThan(jobFit(job({ title: "Marketing Manager" }), viewer({ headline: "Marketing lead" }), []).score);
  });
  it("the industry of the member's company supports a fit and makes a job close; the partner badge alone does not", () => {
    const v = { ...mostafa, company_sector: "Nonprofit", company_id: "co" };
    const ngo = jobFit(job({ title: "Program Coordinator", company_id: "x", company_ref: { sector: "Nonprofit" } }), v, []);
    expect(ngo.why).toContainEqual({ key: "industry" });
    expect(nearMatch(ngo.why)).toBe(true);
    const partner = jobFit(job({ title: "Senior Systems Engineer", company_id: "m", company_ref: { is_partner: true, sector: "Health tech" }, insiders_count: 2 }), v, []);
    expect(partner.score).toBeGreaterThan(0);
    expect(nearMatch(partner.why)).toBe(false);
  });
});

describe("the CV and the profile completion (PLAN D81)", () => {
  it("a field the CV keeps coming back to makes a job close; a field named once does not", async () => {
    const { cvFieldTerms } = await import("@/lib/job-fields");
    const cv = "Marketing manager. Led marketing campaigns and brand content. Took one course in machine learning.";
    expect(cvFieldTerms(cv)).toEqual(expect.arrayContaining(["marketing", "brand"]));
    expect(cvFieldTerms(cv)).not.toContain("data analyst");
    const v = viewer({ headline: "Team member", cv_text: cv });
    const fit = jobFit(job({ title: "Marketing Manager" }), v, []);
    expect(fit.why).toEqual([{ key: "cv" }]);
    expect(strongMatch(fit.why)).toBe(true);
    expect(jobFit(job({ title: "Data Analyst" }), v, []).why).toEqual([]);
    // the title wins over the CV when both name the work
    expect(jobFit(job({ title: "Marketing Manager" }), viewer({ headline: "Marketing lead", cv_text: cv }), []).why).toEqual([{ key: "role" }]);
  });
  it("the completion counts twelve items (the areas of expertise since D93), the company link only when a company is named", async () => {
    const { profileCompletion } = await import("@/lib/profile-completion");
    const empty = { headline: null, sector: null, bio: null, expertise: [], cv_file: null, cv_url: null, interests: [], help_offers: [], city: null, years_experience: null, avatar_url: null, linkedin_url: null, company: null, company_id: null };
    expect(profileCompletion(empty)).toEqual({ percent: 0, total: 11, missing: ["role", "field", "bio", "expertise", "cv", "interests", "help", "city", "years", "photo", "linkedin"] });
    const named = profileCompletion({ ...empty, company: "Acme", headline: "PM", avatar_url: "/avatars/female.svg" });
    expect(named.total).toBe(12);
    expect(named.missing).toContain("photo"); // the default drawing is not a photo
    expect(named.missing.at(-1)).toBe("companyLink");
    expect(profileCompletion({ ...empty, headline: "PM", sector: "x", bio: "y", expertise: ["z"], cv_url: "https://x", interests: ["a"], help_offers: ["b"], city: "c", years_experience: 0, avatar_url: "/api/media/a/b.webp", linkedin_url: "https://l" }).percent).toBe(100);
  });
});
