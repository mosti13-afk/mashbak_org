import { describe, expect, it } from "vitest";
import { DropdownSchema, MemberUpdateSchema, ProgramSchema, SettingSchema, TemplateOverrideSchema, TestSendSchema, formObject } from "@/lib/schemas/admin";
import { TEMPLATE_KEYS } from "@/server/notify/templates";

// Admin form schemas (D3, D7, D8, D10, D11; docs/plans/M2.md section 2).
const ID = "3f6c1d1e-8f7a-4c1b-9a51-0e2f4b7f9c10";
const program = (extra: Record<string, string> = {}) => ({
  locale: "ar", id: "", slug: "  Career-Boost ", title_ar: "تسريع", summary_ar: "ملخص", body_ar: "نص", sort_order: "2", is_active: "on", ...extra,
});

describe("ProgramSchema (D7)", () => {
  it("lowercases and trims the slug", () => {
    const r = ProgramSchema.safeParse(program());
    expect(r.success && r.data.slug).toBe("career-boost");
  });

  it("rejects a slug with other characters", () => {
    expect(ProgramSchema.safeParse(program({ slug: "career boost!" })).success).toBe(false);
  });

  it("drops empty benefit and audience triplets and keeps filled ones in order", () => {
    const r = ProgramSchema.safeParse(program({ benefit0_ar: "", benefit1_en: "Mentor", benefit3_ar: "شبكة", aud2_he: "קהל" }));
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.benefits).toEqual([{ ar: "", en: "Mentor", he: "" }, { ar: "شبكة", en: "", he: "" }]);
    expect(r.data.target_audience).toEqual([{ ar: "", en: "", he: "קהל" }]);
  });

  it("defaults colour and icon, and reads the checkbox", () => {
    const r = ProgramSchema.safeParse(program({ is_active: "" }));
    expect(r.success && { color: r.data.color, icon: r.data.icon, active: r.data.is_active }).toEqual({ color: "#117286", icon: "network", active: false });
  });

  it("requires the Arabic title and accepts only site paths or https image URLs", () => {
    expect(ProgramSchema.safeParse(program({ title_ar: "" })).success).toBe(false);
    expect(ProgramSchema.safeParse(program({ image_url: "javascript:alert(1)" })).success).toBe(false);
    expect(ProgramSchema.safeParse(program({ image_url: "/media/programs/a.png" })).success).toBe(true);
  });
});

describe("TemplateOverrideSchema (D8)", () => {
  it("accepts every template key and rejects others", () => {
    for (const key of TEMPLATE_KEYS) expect(TemplateOverrideSchema.safeParse({ key }).success).toBe(true);
    expect(TemplateOverrideSchema.safeParse({ key: "not_a_template" }).success).toBe(false);
  });

  it("keeps only filled languages (empty means default)", () => {
    const r = TemplateOverrideSchema.safeParse({ key: TEMPLATE_KEYS[0], subject_en: "Hello", body_ar: "", email_enabled: "on" });
    expect(r.success && { s: r.data.subject, b: r.data.body, e: r.data.email_enabled, w: r.data.whatsapp_enabled }).toEqual({ s: { en: "Hello" }, b: {}, e: true, w: false });
  });

  it("TestSendSchema uses the same template enum", () => {
    expect(TestSendSchema.safeParse({ template: TEMPLATE_KEYS[0], to: "A@Mashbak.test", lang: "en" })).toMatchObject({ success: true, data: { to: "a@mashbak.test" } });
    expect(TestSendSchema.safeParse({ template: "x", to: "a@mashbak.test", lang: "en" }).success).toBe(false);
  });
});

describe("DropdownSchema (D10)", () => {
  it("splits bulk keys one per line", () => {
    const r = DropdownSchema.safeParse({ type: "CITY", keys: "Haifa\n  Nazareth \n\nAcre" });
    expect(r.success && r.data.keys).toEqual(["Haifa", "Nazareth", "Acre"]);
  });

  it("uses the single key when editing", () => {
    const r = DropdownSchema.safeParse({ id: "7", type: "CITY", key: "Haifa", keys: "ignored" });
    expect(r.success && { id: r.data.id, keys: r.data.keys }).toEqual({ id: 7, keys: ["Haifa"] });
  });

  it("rejects more than 500 keys and lowercase types", () => {
    expect(DropdownSchema.safeParse({ type: "CITY", keys: Array.from({ length: 501 }, (_, i) => `k${i}`).join("\n") }).success).toBe(false);
    expect(DropdownSchema.safeParse({ type: "city", keys: "Haifa" }).success).toBe(false);
  });
});

describe("MemberUpdateSchema and SettingSchema", () => {
  it("accepts only known roles and statuses", () => {
    expect(MemberUpdateSchema.safeParse({ id: ID, status: "suspended" }).success).toBe(true);
    expect(MemberUpdateSchema.safeParse({ id: ID, status: "pending" }).success).toBe(false);
    expect(MemberUpdateSchema.safeParse({ id: ID, role: "owner" }).success).toBe(false);
  });

  it("parses JSON and reports invalid JSON on the value field", () => {
    expect(SettingSchema.safeParse({ key: "HERO_FACTS", value: '{"since":"2017"}' })).toMatchObject({ success: true, data: { value: { since: "2017" } } });
    const bad = SettingSchema.safeParse({ key: "HERO_FACTS", value: "{nope" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0].path).toEqual(["value"]);
    expect(SettingSchema.safeParse({ key: "lower", value: "1" }).success).toBe(false);
  });

  it("formObject keeps the first value of each string field", () => {
    const f = new FormData();
    f.append("a", "1");
    f.append("a", "2");
    f.append("file", new Blob(["x"]));
    expect(formObject(f)).toEqual({ a: "1" });
  });
});

describe("formObject (R16 hardening)", () => {
  it("keeps a field named like an Object.prototype key", async () => {
    const { formObject } = await import("@/lib/schemas/admin");
    const f = new FormData();
    f.set("constructor", "x");
    f.set("toString", "y");
    expect(formObject(f)).toMatchObject({ constructor: "x", toString: "y" });
  });
});
