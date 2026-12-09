import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ageOn, ApplicationSchema, applicationFromForm, jerusalemToday, normalizePhone, toApplicationInput, YEARS_TO_NUMBER } from "@/lib/schemas/application";

// Application form validation (P7, V3, CL-5; docs/plans/M2.md section 2).

const base = {
  full_name: "Lina Haddad", email: "Lina@Example.TEST", phone: "050-441-1004", city: "حيفا", date_of_birth: "1995-04-02",
  academic_title: "bachelor", gender: "female", headline: "Data Analyst", company: "Intel", years: "3-5", sector: "technology",
  is_manager: "false", linkedin_url: "linkedin.com/in/lina-haddad", motivation: "", referral_source: "",
  whatsapp_opt_in: "on", privacy: "on", channels_consent: "on",
} as Record<string, string | undefined>;
const parse = (patch: Record<string, string | undefined> = {}) => ApplicationSchema.safeParse({ ...base, ...patch });

// 22:30 UTC on 15 Mar 2026 is already 16 Mar 00:30 in Jerusalem (UTC+2)
beforeEach(() => vi.useFakeTimers({ now: new Date("2026-03-15T22:30:00Z"), toFake: ["Date"] }));
afterEach(() => vi.useRealTimers());

describe("ApplicationSchema (CL-5)", () => {
  it("accepts a complete application and normalises it", () => {
    const r = parse();
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.email).toBe("lina@example.test");
    expect(r.data.phone).toBe("+972504411004");
    expect(r.data.is_manager).toBe(false);
    // the Mentoring question is no longer asked (11 Nov 2026): absent means null, an old form's answer still parses
    expect(r.data.mentoring_participated).toBeNull();
    const old = parse({ mentoring_participated: "true" });
    expect(old.success && old.data.mentoring_participated).toBe(true);
    expect(r.data.whatsapp_opt_in).toBe(true);
    expect(r.data.sms_opt_in).toBe(false);
    expect(r.data.linkedin_url).toBe("https://linkedin.com/in/lina-haddad");
    expect(r.data.referral_source).toBeNull();
  });

  it("uses the calendar date in Jerusalem: the 18th birthday today passes, one day later fails with under_18", () => {
    expect(jerusalemToday()).toBe("2026-03-16");
    expect(parse({ date_of_birth: "2008-03-16" }).success).toBe(true);
    const r = parse({ date_of_birth: "2008-03-17" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.find((i) => i.path[0] === "date_of_birth")?.message).toBe("under_18");
  });

  it("ageOn counts whole years", () => {
    expect(ageOn("2000-02-29", "2018-02-28")).toBe(17);
    expect(ageOn("2000-02-29", "2018-03-01")).toBe(18);
    expect(ageOn("1990-12-31", "2026-11-08")).toBe(35);
  });

  it("normalizePhone keeps one leading + and turns local Israeli numbers into +972", () => {
    expect(normalizePhone("050-441-1004")).toBe("+972504411004");
    expect(normalizePhone("+972 50 441 1004")).toBe("+972504411004");
    expect(normalizePhone("04-1234567")).toBe("+97241234567");
    expect(normalizePhone("+1 (415) 555+0100")).toBe("+14155550100");
    expect(parse({ phone: "12" }).success).toBe(false);
  });

  it("maps years-of-experience keys, including the legacy Arabic keys, to numbers", () => {
    expect(YEARS_TO_NUMBER["0-2"]).toBe(1);
    expect(YEARS_TO_NUMBER["10-plus"]).toBe(12);
    expect(YEARS_TO_NUMBER["من 6 إلى 9 سنوات"]).toBe(7);
    const r = parse({ years: "من 3 إلى 5 سنوات" });
    expect(r.success && toApplicationInput(r.data, "ar").years_experience).toBe(4);
    const n = parse({ years: "15" });
    expect(n.success && toApplicationInput(n.data, "en").years_experience).toBe(15);
    expect(parse({ years: "many" }).success).toBe(false);
  });

  it("rejects prototype keys as years (R16: no 500 on years=constructor)", () => {
    for (const years of ["constructor", "__proto__", "toString", "hasOwnProperty"]) expect(parse({ years }).success, years).toBe(false);
  });

  it("adds https:// to a LinkedIn URL typed without a scheme", () => {
    const r = parse({ linkedin_url: "linkedin.com/in/lina" });
    expect(r.success && r.data.linkedin_url).toBe("https://linkedin.com/in/lina");
    expect(parse({ linkedin_url: "not a url" }).success).toBe(false);
  });

  it("requires a LinkedIn address (11 Nov 2026: the team checks each application against it)", () => {
    expect(parse({ linkedin_url: "" }).success).toBe(false);
    expect(parse({ linkedin_url: undefined }).success).toBe(false);
    expect(parse({ linkedin_url: "http://x" }).success).toBe(false);
    expect(parse({ linkedin_url: "https://example.com/in/lina" }).success).toBe(false);
    expect(parse({ linkedin_url: "https://notlinkedin.com/in/lina" }).success).toBe(false);
    expect(parse({ linkedin_url: "https://il.linkedin.com/in/lina" }).success).toBe(true);
    expect(parse({ linkedin_url: "https://lnkd.in/abc123" }).success).toBe(true);
  });

  it("requires the policy consent; the news consent is optional (PLAN D120)", () => {
    expect(parse({ privacy: undefined }).success).toBe(false);
    const without = parse({ channels_consent: undefined });
    expect(without.success).toBe(true);
    expect(without.success && without.data.channels_consent).toBe(false);
    const withIt = parse({});
    expect(withIt.success && withIt.data.channels_consent).toBe(true);
  });

  it("keeps referral_source optional", () => {
    expect(parse({ referral_source: undefined }).success).toBe(true);
    const r = parse({ referral_source: "member" });
    expect(r.success && r.data.referral_source).toBe("member");
  });

  it("rejects missing required fields and over-long names", () => {
    expect(parse({ city: "" }).success).toBe(false);
    expect(parse({ gender: "other" }).success).toBe(false);
    expect(parse({ full_name: "x".repeat(51) }).success).toBe(false);
    expect(parse({ email: "nope" }).success).toBe(false);
  });

  it("applicationFromForm reads every schema field from FormData and leaves absent checkboxes undefined", () => {
    const f = new FormData();
    for (const [k, v] of Object.entries(base)) if (v !== undefined && k !== "whatsapp_opt_in") f.set(k, v);
    f.set("website", "ignored");
    const o = applicationFromForm(f);
    expect(o.whatsapp_opt_in).toBeUndefined();
    expect(o.full_name).toBe("Lina Haddad");
    expect("website" in o).toBe(false);
    const r = ApplicationSchema.safeParse(o);
    expect(r.success && r.data.whatsapp_opt_in).toBe(false);
    expect(r.success && toApplicationInput(r.data, "he")).toMatchObject({ locale: "he", age_confirmed: true, years_experience: 4, sms_opt_in: false });
  });
});
