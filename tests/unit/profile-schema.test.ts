import { describe, expect, it } from "vitest";
import { ProfileSchema } from "@/lib/schemas/profile";

// A13, Q22 B, Q25 B, Q26: profile editor validation (docs/plans/M3.md section 2, task A1.3).

const base = { full_name_ar: "يوسف نصار", full_name_en: "" };
const parse = (o: Record<string, string>) => ProfileSchema.safeParse({ ...base, ...o });

describe("ProfileSchema", () => {
  it("normalises LinkedIn and CV links", () => {
    const r = parse({ linkedin_url: "linkedin.com/in/yousef", cv_url: "drive.google.com/file/abc" });
    expect(r.success).toBe(true);
    expect(r.data?.linkedin_url).toBe("https://linkedin.com/in/yousef");
    expect(r.data?.cv_url).toBe("https://drive.google.com/file/abc");
    expect(parse({ linkedin_url: "", cv_url: "" }).data).toMatchObject({ linkedin_url: null, cv_url: null });
  });

  it("refuses an http:// CV link", () => {
    expect(parse({ cv_url: "http://example.com/cv.pdf" }).success).toBe(false);
    expect(parse({ cv_url: "javascript:alert(1)" }).success).toBe(false);
  });

  it("normalises the phone", () => {
    expect(parse({ phone: "050-441 1004" }).data?.phone).toBe("+972504411004");
    expect(parse({ phone: "+972 50 441 1004" }).data?.phone).toBe("+972504411004");
    expect(parse({ phone: "" }).data?.phone).toBeNull();
    expect(parse({ phone: "12ab" }).success).toBe(false);
    // review: one stored format (toE164), so a re-typed number does not clear its verification
    expect(parse({ phone: "00972504411004" }).data?.phone).toBe("+972504411004");
    expect(parse({ phone: "972504411004" }).data?.phone).toBe("+972504411004");
    expect(parse({ phone: "504411004" }).success).toBe(false);
  });

  it("splits lists and enforces their limits", () => {
    const r = parse({ help_offers: "CV, interviews،CV\nmanagement", career_goals: "", interests: "a, b" });
    expect(r.data?.help_offers).toEqual(["CV", "interviews", "management"]);
    expect(r.data?.career_goals).toEqual([]);
    expect(parse({ help_offers: Array.from({ length: 9 }, (_, i) => `h${i}`).join(",") }).success).toBe(false);
    expect(parse({ interests: Array.from({ length: 11 }, (_, i) => `i${i}`).join(",") }).success).toBe(false);
    expect(parse({ career_goals: "x".repeat(81) }).success).toBe(false);
  });

  it("requires one name of 2 or more characters", () => {
    expect(ProfileSchema.safeParse({ full_name_ar: "", full_name_en: "A" }).success).toBe(false);
    expect(ProfileSchema.safeParse({ full_name_ar: "", full_name_en: "Yousef" }).success).toBe(true);
    const r = ProfileSchema.safeParse({});
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["full_name_ar"]);
  });

  it("reads checkboxes and years", () => {
    const r = parse({ ai_opt_out: "on", show_phone_to_connections: "", years_experience: "7" });
    expect(r.data).toMatchObject({ ai_opt_out: true, years_experience: 7 });
    // the three contact questions left the profile (PLAN D93): no form can switch them off
    for (const k of ["show_phone_to_connections", "open_to_referrals", "open_to_chats", "open_to"]) expect(r.data).not.toHaveProperty(k);
    expect(parse({ years_experience: "" }).data?.years_experience).toBeNull();
    expect(parse({ years_experience: "61" }).success).toBe(false);
  });
});
