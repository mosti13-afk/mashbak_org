import { describe, expect, it } from "vitest";
import pages from "@/i18n/messages/site-pages.json";

// Privacy policy version 2.1 (7 Dec 2026, Mostafa: "update the privacy policy according to the attached"): Co-Impact's
// policy for Amendment 13 to the Protection of Privacy Law, applied to what mashbak.org actually does.
const L = ["ar", "en", "he"] as const;
const text = (l: (typeof L)[number]) => JSON.stringify(pages[l].policy);

describe("privacy policy 2.1", () => {
  it("has the same fifteen sections in every language, dated 7 Dec 2026, with the version line", () => {
    for (const l of L) {
      expect(pages[l].policy.sections).toHaveLength(15);
      expect(pages[l].policy.lastUpdated).toBe("2026-12-07");
      expect(pages[l].policy.version).toContain("2.1");
      expect(pages[l].policy.version).toContain("13");
    }
  });
  it("names the controller, its company number and the privacy contacts", () => {
    for (const l of L) {
      const t = text(l);
      expect(t).toContain("515909224");
      expect(t).toContain("info@co-impact.org.il");
      expect(t).toContain("04-8888974");
      expect(t).toContain("info@mashbak.org");
    }
    expect(text("he")).toContain("מיזם קולקטיב אימפקט, השותפות לקידום תעסוקה בחברה הערבית (חל\\\"צ)");
  });
  it("says what is essential to give, the retention periods and the 30-day answer", () => {
    expect(text("he")).toContain("אין חובה חוקית למסור");
    expect(text("he")).toContain("שלוש שנים ממועד המגע האחרון");
    expect(text("he")).toContain("נשיב תוך 30 יום");
    expect(text("en")).toContain("three years from our last contact");
    expect(text("ar")).toContain("ثلاث سنوات من آخر تواصل");
  });
  it("tells the truth about where data goes: Belgium, and providers outside Israel, Dualhook included", () => {
    for (const l of L) {
      const t = text(l);
      expect(t).toContain("europe-west1");
      expect(t).toContain("Dualhook");
      expect(t).toContain("Anthropic");
      expect(t).toContain("Twilio");
    }
    // Co-Impact's sentence "we do not knowingly transfer personal data outside Israel" is not true for this platform
    expect(text("he")).not.toContain("איננו מעבירים מידע אישי אל מחוץ לישראל");
  });
  it("has no long dashes", () => {
    for (const l of L) expect(text(l)).not.toMatch(/[–—]/);
  });
});
