import { describe, expect, it } from "vitest";
import site from "@/i18n/messages/public-site.json";
import pages from "@/i18n/messages/site-pages.json";
import ops from "@/i18n/messages/admin-ops.json";

// PLAN D119 (9 Dec 2026): the safe items from Fadi's security, privacy and accessibility review.
const L = ["ar", "en", "he"] as const;
const dash = /[–—]/;

describe("Fadi review, safe items (D119)", () => {
  it("the intro video has a full transcript in every language, line for line", () => {
    const n = site.ar.about.transcript.length;
    expect(n).toBeGreaterThan(15);
    for (const l of L) {
      const a = site[l].about;
      expect(a.transcript).toHaveLength(n);
      for (const s of [a.transcriptTitle, a.transcriptNote, ...a.transcript]) { expect(s.trim()).not.toBe(""); expect(s).not.toMatch(dash); }
    }
    expect(site.he.about.transcript.join(" ")).toContain("קו-אימפקט");
  });

  it("the join form says, before sending, that giving the information is voluntary, why, and who sees it (section 11)", () => {
    for (const l of L) { expect(site[l].application.notice).not.toMatch(dash); expect(site[l].application.notice.length).toBeGreaterThan(150); }
    expect(site.he.application.notice).toContain("אין חובה לפי חוק");
    expect(site.he.application.notice).toContain("בעלת השליטה במאגר");
    // it matches the policy: only the public profile, the phone after an accepted request, the CV to employers only with consent
    expect(site.he.application.notice).toContain("החלקים הפרטיים");
    expect(site.en.application.notice).toContain("with your consent, employers");
    expect(site.ar.application.notice).toContain("طلب تشبيك");
  });

  it("the accessibility statement has the check date, a 5-day reply and the transcript, without the old 'no captions' line", () => {
    for (const l of L) {
      const a = pages[l].accessibility;
      expect(a.lastUpdated).toBe("2026-12-09");
      const t = JSON.stringify(a);
      expect(t).toMatch(/axe/);
      expect(t).toMatch(/5 working days|5 أيام عمل|5 ימי עבודה/);
      expect(t).not.toMatch(dash);
    }
    expect(JSON.stringify(pages.he.accessibility)).not.toContain("עדיין אין כתוביות");
    expect(JSON.stringify(pages.en.accessibility)).not.toContain("has no captions yet");
  });

  it("the policy names the right to complain to the Authority and that providers work outside Israel", () => {
    expect(JSON.stringify(pages.he.policy)).toContain("לרשות להגנת הפרטיות במשרד המשפטים");
    expect(JSON.stringify(pages.ar.policy)).toContain("سلطة حماية الخصوصية");
    expect(JSON.stringify(pages.en.policy)).toContain("Privacy Protection Authority");
    for (const l of L) expect(pages[l].policy.lastUpdated).toBe("2026-12-09");
    expect(JSON.stringify(pages.en.policy)).toContain("outside Israel, including in the European Union and the United States");
  });

  it("the audit log has a label for an opened CV", () => {
    for (const l of L) expect((ops[l].auditActions as Record<string, string>)["cv.view"]).toBeTruthy();
  });
});
