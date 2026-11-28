import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/config";
import vars from "@/i18n/messages/notify-vars.json";
import { renderTemplate, type Vars } from "@/server/notify/render";
import { TEMPLATE_CATEGORY, TEMPLATE_KEYS, TEMPLATE_VARS, TEMPLATES } from "@/server/notify/templates";

// Review 16 Nov 2026 (package A): subjects fit an inbox line, no Hebrew slash forms, the request buttons open Activity,
// a cancelled or moved event is an events message, and the first emails carry a button.

// Realistic lengths: a first name, a member's full name, an event or post title and a job of about 20 characters
const REAL: Vars = {
  name: "Yousef", reason: "R", from: "Rana Abu Ahmad", message: "M", job: "Data Engineer · Wix", jobId: "j1", event: "HighTech Club meetup",
  eventId: "e1", when: "Thu 18:00", where: "Haifa", soon: "tomorrow", title: "Who knows a bank PM?", askId: "a1", fromId: "u1",
  applicant: "Rana Abu Ahmad", headline: "H", company: "C", years: 5, email: "a@mashbak.test", phone: "+972500000000", subject: "S",
  status: "St", digest: "D", month: "September", people: "2 members", lines: "L", seat: "Your seat is still held.",
};

describe("notification wording (review 16 Nov 2026)", () => {
  it.each(TEMPLATE_KEYS.filter((k) => k !== "broadcast"))("MSG-11: %s subject stays under 50 characters in every locale", (key) => {
    for (const l of locales) {
      const s = renderTemplate(key, l, REAL, { site: "https://mashbak.org" }).subject;
      expect(s.length, `${key} ${l}: ${s}`).toBeLessThanOrEqual(50);
    }
  });

  it("MSG-12, CT-03: no Hebrew slash forms in templates.json or notify-vars.json", () => {
    const text = JSON.stringify(TEMPLATES) + JSON.stringify(vars);
    expect(text.match(/[֐-׿]+\/[֐-׿]+/g) ?? []).toEqual([]);
  });

  it("CON-02, MSG-14: every 'view request' button opens Activity, with one label", () => {
    for (const k of ["connection_request", "job_application", "request_waiting"] as const) {
      expect(TEMPLATES[k].cta?.path, k).toBe("/app/activity");
      expect(TEMPLATES[k].cta?.label, k).toEqual(TEMPLATES.request_waiting.cta?.label);
    }
  });

  it("CT-14, CON-01, CT-15, MSG-13: a chat request is a chat, a referral is a referral, Mashbak is not 'the platform'", () => {
    for (const k of ["connection_request", "connection_accepted"] as const) {
      const t = TEMPLATES[k];
      expect(`${t.subject.en} ${t.body.en}`, k).not.toMatch(/connect/i);
      expect(`${t.subject.en} ${t.body.en}`, k).toMatch(/chat/);
      expect(`${t.subject.he} ${t.body.he}`, k).toContain("שיחה");
      expect(`${t.subject.he} ${t.body.he}`, k).not.toContain("בקשת קשר");
    }
    expect(TEMPLATES.event_registered.body.en).not.toContain("platform");
    expect(TEMPLATES.event_registered.body.he).not.toContain("במערכת");
    expect(TEMPLATES.job_application_update.subject.en).toContain("referral");
    expect(TEMPLATES.job_application_update.subject.he).toContain("המלצה");
  });

  it("UX-01: the approval email has a sign-in button and the received email a programs button", () => {
    expect(TEMPLATES.application_approved.cta).toMatchObject({ path: "/login", label: { ar: "الدخول إلى مشبك", en: "Sign in to Mashbak", he: "כניסה למשבק" } });
    expect(TEMPLATES.application_received.cta).toMatchObject({ path: "/our_programs", label: { ar: "برامج مشبك", en: "Mashbak programs", he: "התוכניות של משבק" } });
  });

  it("BUG-05, ADM-08: event_cancelled and event_changed are events messages with the time and place", () => {
    expect(TEMPLATE_CATEGORY.event_cancelled).toBe("events");
    expect(TEMPLATE_CATEGORY.event_changed).toBe("events");
    expect(TEMPLATE_VARS.event_cancelled).toEqual(expect.arrayContaining(["event", "when"]));
    expect(TEMPLATE_VARS.event_changed).toEqual(expect.arrayContaining(["event", "when", "where", "seat", "eventId"]));
    const r = renderTemplate("event_changed", "ar", REAL, { site: "https://mashbak.org" });
    expect(r.body).toContain("Your seat is still held.");
    expect(r.cta?.path).toBe("/app/events/e1");
    for (const l of locales) {
      expect(vars[l].changed.registered.length, l).toBeGreaterThan(0);
      expect(vars[l].changed.waitlist.length, l).toBeGreaterThan(0);
    }
  });

  it("MSG-16: the survey subject has no verb that must agree with the event's title", () => {
    expect(TEMPLATES.event_survey.subject.ar).toBe("رأيك في {event}");
  });

  it("MSG-29: Arabic and Hebrew quote a member's message with « », English with “ ”", () => {
    for (const k of ["connection_request", "job_application", "ask_reply"] as const) {
      expect(TEMPLATES[k].body.ar, k).toContain("«{message}»");
      expect(TEMPLATES[k].body.he, k).toContain("«{message}»");
      expect(TEMPLATES[k].body.en, k).toContain("“{message}”");
    }
  });

  it("MSG-10: the digest count lines are gone from every language", () => {
    for (const l of locales) {
      expect(Object.keys(vars[l].digest), l).not.toContain("asks");
      expect(Object.keys(vars[l].digest), l).not.toContain("newMembers");
    }
  });
});
