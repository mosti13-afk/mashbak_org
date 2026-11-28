import { describe, expect, it } from "vitest";
import { emailHtml, fill, renderTemplate, shortText, trackedUrl } from "@/server/notify/render";

// Email rendering (docs/plans/M2.md task B4): direction per locale, absolute CTA, plain text carries the CTA,
// user text escaped, short text for WhatsApp and SMS.
const SITE = "https://mashbak.org";

describe("notification rendering", () => {
  it("fill replaces known vars, blanks missing ones and collapses blank runs", () => {
    expect(fill("Hi {name},\n\n\n\n{missing}Bye", { name: "Lina" })).toBe("Hi Lina,\n\nBye");
  });

  it("uses dir=rtl for ar and he and dir=ltr for en", () => {
    for (const [l, dir] of [["ar", "rtl"], ["he", "rtl"], ["en", "ltr"]] as const) {
      const html = renderTemplate("application_received", l, { name: "Lina" }, { site: SITE }).html;
      expect(html).toContain(`<html lang="${l}" dir="${dir}">`);
    }
  });

  it("puts an absolute, locale-prefixed CTA in the HTML and in the plain text", () => {
    const r = renderTemplate("application_received", "en", { name: "Lina" }, { site: `${SITE}/` });
    expect(r.cta?.url).toBe("https://mashbak.org/en/our_programs");
    expect(r.html).toContain('href="https://mashbak.org/en/our_programs"');
    expect(r.text).toContain("https://mashbak.org/en/our_programs");
    expect(r.html).toContain("https://mashbak.org/brand/logo_color.png");
    // D101: an applicant cannot sign in, so that footer has no settings link; a member's email has it
    expect(r.html).not.toContain("https://mashbak.org/en/app/account/notifications");
    expect(renderTemplate("connection_accepted", "en", { name: "Lina", from: "Sami", fromId: "x" }, { site: SITE }).html).toContain("https://mashbak.org/en/app/account/notifications");
  });

  it("D101: the inbox preview line, the team's closing lines and the footer by reader", () => {
    const r = renderTemplate("application_received", "ar", { name: "رنا" }, { site: SITE });
    // the hidden first line is the first sentence after the greeting
    expect(r.html).toContain("display:none");
    expect(r.html.indexOf("شكرًا على طلب الانضمام إلى مشبك")).toBeLessThan(r.html.indexOf("<h1"));
    expect(r.html).toContain("مع التحية،<br>فريق مشبك");
    expect(r.text.endsWith("مع التحية،\nفريق مشبك")).toBe(true);
    // the team's own notices, a typed reply and a broadcast are not signed twice
    for (const k of ["admin_new_application", "contact_reply", "broadcast"] as const) {
      expect(renderTemplate(k, "ar", { name: "رنا", message: "نص", title: "عنوان", pending: 1 }, { site: SITE }).html).not.toContain("مع التحية");
    }
    expect(renderTemplate("admin_new_contact", "ar", { from: "رنا" }, { site: SITE }).html).toContain("رسالة داخلية لفريق مشبك.");
  });

  it("escapes user text in the HTML", () => {
    const html = emailHtml({ locale: "en", subject: "<b>x</b>", body: "a <script>alert(1)</script> & b", site: SITE });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("short text starts with the localized brand and ends with the link", () => {
    expect(shortText("ar", "S", "https://mashbak.org/ar/login")).toBe("مشبك: S https://mashbak.org/ar/login");
    expect(shortText("he", "S")).toBe("משבק: S");
    expect(shortText("en", "S")).toBe("Mashbak: S");
  });

  it("uses no em or en dash and no orange in the email layout (CL-16)", () => {
    const html = emailHtml({ locale: "ar", subject: "S", body: "B", cta: { label: "L", url: SITE }, site: SITE });
    expect(html).not.toMatch(/[–—]/);
    expect(html.toLowerCase()).not.toContain("#f0ab5d");
  });

  it("M4: ctaPath replaces the template CTA path; unsubscribeUrl adds the footer link to HTML and text only when given", () => {
    const r = renderTemplate("broadcast", "ar", { title: "T", message: "M" }, { site: SITE, ctaPath: "/app/events", unsubscribeUrl: "https://mashbak.org/ar/unsubscribe?t=a.b" });
    expect(r.cta?.path).toBe("/app/events");
    expect(r.cta?.url).toBe("https://mashbak.org/ar/app/events");
    expect(r.html).toContain('href="https://mashbak.org/ar/unsubscribe?t=a.b"');
    expect(r.html).toContain("إيقاف هذه الرسائل");
    expect(r.text.endsWith("إيقاف هذه الرسائل: https://mashbak.org/ar/unsubscribe?t=a.b")).toBe(true);
    const plain = renderTemplate("broadcast", "en", { title: "T", message: "M" }, { site: SITE });
    expect(plain.cta?.path).toBe("/app");
    expect(plain.html).not.toContain("unsubscribe");
    expect(plain.text).not.toContain("Stop these emails");
  });

  it("D59: a tracked email sends its button through /api/e/c and carries the open image; the text part and untracked emails do not", () => {
    const T = "3f2a6c1e-8b4d-4c2a-9e1f-0a1b2c3d4e5f";
    const r = renderTemplate("event_survey", "ar", { eventId: "e1", title: "T" }, { site: SITE, track: T });
    expect(r.cta?.url).toBe("https://mashbak.org/ar/app/events/e1#survey");
    expect(r.html).toContain(`href="https://mashbak.org/api/e/c/${T}?p=%2Far%2Fapp%2Fevents%2Fe1%23survey"`);
    expect(r.html).toContain(`<img src="https://mashbak.org/api/e/o/${T}" alt="" width="1" height="1"`);
    expect(r.html).not.toContain('href="https://mashbak.org/ar/app/events/e1#survey"');
    expect(r.text).toContain("https://mashbak.org/ar/app/events/e1#survey");
    expect(r.text).not.toContain("/api/e/");
    expect(r.short).not.toContain("/api/e/");
    // the footer links (notification choices, site) stay direct
    expect(r.html).toContain('href="https://mashbak.org/ar/app/account/notifications"');
    const plain = renderTemplate("event_survey", "ar", { eventId: "e1", title: "T" }, { site: SITE });
    expect(plain.html).not.toContain("/api/e/");
    // a link to another site is never wrapped
    expect(trackedUrl(SITE, T, "https://example.com/x")).toBe("https://example.com/x");
    expect(trackedUrl(SITE, T, "https://mashbak.org.evil.example/x")).toBe("https://mashbak.org.evil.example/x");
    expect(trackedUrl(SITE, null, "https://mashbak.org/ar/app")).toBe("https://mashbak.org/ar/app");
  });
});
