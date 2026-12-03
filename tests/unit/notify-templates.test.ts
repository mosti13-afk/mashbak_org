import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/config";
import { renderTemplate, type Vars } from "@/server/notify/render";
import { TEMPLATE_CATEGORY, TEMPLATE_KEYS, TEMPLATE_VARS, TEMPLATES } from "@/server/notify/templates";

// Notification templates (docs/plans/M2.md task B6; CL-15): every template renders in ar, en and he with sample vars,
// every placeholder is listed in TEMPLATE_VARS, and nothing like {x} is left over.
const SAMPLE: Vars = {
  name: "Lina", reason: "R", digits: "1234", from: "Omar", message: "M", job: "PM", jobId: "j1", event: "Meetup", eventId: "e1", when: "Thu 18:00",
  where: "Haifa", soon: "tomorrow", title: "T", askId: "a1", fromId: "u1", applicant: "A", pending: 3, headline: "H", company: "C", years: 5,
  email: "a@mashbak.test", phone: "+972500000000", subject: "S", status: "St", digest: "D", month: "October", people: "2 members", lines: "L",
  seat: "Your seat is still held.", date: "22 December 2026",
};

describe("notification templates", () => {
  it("has the 18 reference templates, each with a category", () => {
    // event_survey, request_waiting, request_no_answer and monthly_thanks (13 Nov 2026); event_cancelled, event_changed (16 Nov 2026)
    expect(TEMPLATE_KEYS).toHaveLength(26); // 24, the email after a deletion request (D97) and the notice of a first sign-in by phone (D115)
    for (const k of TEMPLATE_KEYS) expect(TEMPLATE_CATEGORY[k]).toBeTruthy();
  });

  it.each(TEMPLATE_KEYS)("%s renders subject and body in every locale with no placeholder left", (key) => {
    for (const l of locales) {
      const r = renderTemplate(key, l, SAMPLE, { site: "https://mashbak.org" });
      expect(r.subject.length, `${key} ${l} subject`).toBeGreaterThan(0);
      expect(r.body.length, `${key} ${l} body`).toBeGreaterThan(0);
      expect(`${r.subject}\n${r.body}\n${r.cta?.url ?? ""}`).not.toMatch(/\{[a-zA-Z_]+\}/);
    }
  });

  it("every placeholder used appears in TEMPLATE_VARS and every listed var is used", () => {
    for (const k of TEMPLATE_KEYS) {
      const t = TEMPLATES[k];
      const text = [...Object.values(t.subject), ...Object.values(t.body), t.cta?.path ?? ""].join("\n");
      const used = new Set([...text.matchAll(/\{([a-zA-Z_]+)\}/g)].map((m) => m[1]));
      expect(new Set(TEMPLATE_VARS[k]), k).toEqual(used);
      for (const v of used) expect(SAMPLE, `${k} sample var ${v}`).toHaveProperty(v);
    }
  });

  it("an admin override replaces subject and body per language and falls back to the default when empty", () => {
    const override = { key: "contact_reply", subject: { en: "Custom {name}", ar: " " }, body: {}, whatsapp_template: {}, email_enabled: true, whatsapp_enabled: false };
    expect(renderTemplate("contact_reply", "en", SAMPLE, { site: "https://mashbak.org", override }).subject).toBe("Custom Lina");
    expect(renderTemplate("contact_reply", "ar", SAMPLE, { site: "https://mashbak.org", override }).subject).toBe(
      renderTemplate("contact_reply", "ar", SAMPLE, { site: "https://mashbak.org" }).subject,
    );
  });
});
