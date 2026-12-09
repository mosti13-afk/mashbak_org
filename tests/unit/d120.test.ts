import { describe, expect, it } from "vitest";
import site from "@/i18n/messages/public-site.json";
import pages from "@/i18n/messages/site-pages.json";
import { OPTIONAL_CATEGORIES, OPTIONAL_OFF, optsIn, resolvePrefs, wants } from "@/lib/notify/prefs";
import { ApplicationSchema, toApplicationInput } from "@/lib/schemas/application";
import { RETENTION_MONTHS } from "@/server/notify/bulk";

// PLAN D120 (9 Dec 2026): the news consent is optional, and rejected applications and message logs go after 12 months.
describe("news consent (D120)", () => {
  it("leaves only the optional messages off; service messages still go", () => {
    expect([...OPTIONAL_CATEGORIES]).toEqual(["digest", "news"]);
    const r = resolvePrefs(OPTIONAL_OFF);
    for (const ch of ["email", "whatsapp", "sms"] as const) { expect(r.digest[ch]).toBe(false); expect(r.news[ch]).toBe(false); }
    for (const c of ["requests", "updates", "events"] as const) expect(wants(OPTIONAL_OFF, c, "email")).toBe(true);
    expect(wants(OPTIONAL_OFF, "account", "email")).toBe(true);
  });

  it("an optional channel switched on is an opt-in; switching off or other categories is not", () => {
    expect(optsIn(OPTIONAL_OFF, {})).toBe(true);
    expect(optsIn(OPTIONAL_OFF, { ...OPTIONAL_OFF, news: { email: false, whatsapp: true, sms: false } })).toBe(true);
    expect(optsIn({}, OPTIONAL_OFF)).toBe(false);
    expect(optsIn({}, { news: { whatsapp: true } })).toBe(true);
    expect(optsIn(OPTIONAL_OFF, { ...OPTIONAL_OFF, events: { email: false } })).toBe(false);
  });

  it("the application carries the choice", () => {
    const base = { full_name: "Lina Haddad", email: "lina@mashbak.test", phone: "0501234567", city: "Haifa", date_of_birth: "1990-01-01",
      academic_title: "BA", gender: "female", headline: "Analyst", company: "Acme", years: "5", sector: "Tech", is_manager: "false",
      linkedin_url: "linkedin.com/in/lina-haddad", motivation: "", privacy: "on" };
    const a = ApplicationSchema.parse(base), b = ApplicationSchema.parse({ ...base, channels_consent: "on" });
    expect(toApplicationInput(a, "he").news_consent).toBe(false);
    expect(toApplicationInput(b, "he").news_consent).toBe(true);
  });

  it("the form says it is optional and that service messages come anyway, in every language", () => {
    expect(site.he.application.channels.consent).toContain("רשות");
    expect(site.ar.application.channels.consent).toContain("اختياري");
    expect(site.en.application.channels.consent).toContain("optional");
    for (const l of ["ar", "en", "he"] as const) expect(site[l].application.channels.consent).not.toMatch(/[–—]/);
  });

  it("the policy says 12 months and automatic deletion, and why the date of birth is needed", () => {
    expect(RETENTION_MONTHS).toBe(12);
    const he = JSON.stringify(pages.he.policy), en = JSON.stringify(pages.en.policy), ar = JSON.stringify(pages.ar.policy);
    expect(he).toContain("12 חודשים ממועד ההחלטה או השליחה");
    expect(en).toContain("kept for 12 months from the decision or the sending");
    expect(ar).toContain("12 شهرًا");
    expect(he).toContain("תאריך הלידה משמש רק כדי לוודא שגילכם 18 ומעלה");
    expect(en).not.toContain("your agreement to this policy and to messages by email and WhatsApp");
    expect(he).not.toContain("בהגשת הבקשה אתם מסכימים לקבל הודעות");
  });
});
