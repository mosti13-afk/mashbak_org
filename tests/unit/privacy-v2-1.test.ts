import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import guidance from "@/i18n/messages/guidance.json";
import pages from "@/i18n/messages/site-pages.json";

// Privacy policy version 2.1 (7 Dec 2026, Mostafa: "update the privacy policy according to the attached"): Co-Impact's
// policy for Amendment 13 to the Protection of Privacy Law, applied to what mashbak.org actually does.
const L = ["ar", "en", "he"] as const;
const text = (l: (typeof L)[number]) => JSON.stringify(pages[l].policy);

describe("privacy policy 2.2", () => {
  it("has the same sixteen sections in every language, dated 1 Jan 2027 (D130), with the version line", () => {
    for (const l of L) {
      expect(pages[l].policy.sections).toHaveLength(16);
      expect(pages[l].policy.lastUpdated).toBe("2027-01-01");
      expect(pages[l].policy.version).toContain("2.2");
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
    expect(text("he")).toContain("12 חודשים ממועד ההחלטה או השליחה"); // D120
    expect(text("he")).toContain("נשיב תוך 30 יום");
    expect(text("en")).toContain("kept for 12 months from the decision or the sending"); // D120
    expect(text("ar")).toContain("12 شهرًا من تاريخ القرار أو الإرسال"); // D120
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
  it("repeats no bullet inside a section, and lists the same number of bullets in every language", () => {
    for (const l of L) for (const x of pages[l].policy.sections) if ("li" in x && x.li) expect(new Set(x.li).size).toBe(x.li.length);
    const counts = (l: (typeof L)[number]) => pages[l].policy.sections.map((x) => ("li" in x && x.li ? x.li.length : 0));
    expect(counts("ar")).toEqual(counts("he"));
    expect(counts("en")).toEqual(counts("he"));
    expect(pages.he.policy.sections[3].li).toHaveLength(9); // 9 since the CV purpose (7 Dec)
  });
  it("keeps Co-Impact's CV clause: with consent given once in the app, for one job and one employer (Mostafa 7 Dec, D118)", () => {
    expect(text("he")).toContain("להעביר את קורות החיים ופרטי ההתקשרות שלכם לחברה שותפה או למעסיק");
    expect(text("he")).toContain("את ההסכמה נותנים או מסרבים לה פעם אחת באפליקציה");
    expect(text("en")).toContain("you give or refuse this consent once in the app");
    expect(text("ar")).toContain("وتُعطى هذه الموافقة أو تُرفض مرة واحدة في التطبيق");
    for (const l of ["he", "en", "ar"] as const) expect(text(l)).not.toMatch(/before every transfer|לפני כל העברה|قبل كل نقل/);
  });
  it("promises the written incident procedure that docs/SECURITY-INCIDENTS.md holds", () => {
    expect(text("he")).toContain("נוהל כתוב לטיפול באירועי אבטחת מידע");
    expect(text("en")).toContain("a written procedure for handling security incidents");
    expect(text("ar")).toContain("إجراءً مكتوبًا للتعامل مع حوادث أمن المعلومات");
    expect(readFileSync("docs/SECURITY-INCIDENTS.md", "utf8")).toContain("Privacy Protection Authority");
  });
  it("says event photos may be used in marketing, how to object, and keeps the no-marketing line true (D130)", () => {
    const words = { ar: ["المواد التسويقية", "يفضّل عدم الظهور"], en: ["marketing material", "prefer not to appear"], he: ["חומרי שיווק", "שמעדיפים לא להופיע"] };
    for (const l of L) {
      const i = pages[l].policy.sections.findIndex((x) => "id" in x && x.id === "photos");
      expect(i).toBe(5); // right after Sharing, whose last words point to "the next section"
      const t = JSON.stringify(pages[l].policy.sections[i]);
      for (const w of [...words[l], "info@mashbak.org"]) expect(t).toContain(w);
      for (const v of Object.values(guidance[l].hub.photos)) expect(v.trim().length).toBeGreaterThan(0);
    }
  });
  it("has no long dashes", () => {
    for (const l of L) expect(text(l)).not.toMatch(/[–—]/);
  });
});
