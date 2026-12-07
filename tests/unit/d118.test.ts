import { describe, expect, it } from "vitest";
import guidance from "@/i18n/messages/guidance.json";
import member from "@/i18n/messages/member-area.json";
import ops from "@/i18n/messages/admin-ops.json";
import { askCvShare, cvShareAnswer, cvShareChange, cvShareFromShown, cvShareShown } from "@/lib/cv-share";

// PLAN D118: the CV consent is asked once (Home) and changed on the profile's CV part.
describe("CV consent (D118)", () => {
  it("Home asks only a member with a CV who has not answered", () => {
    expect(askCvShare({ cv_share: null, cv_file: "cv/x.pdf", cv_url: null })).toBe(true);
    expect(askCvShare({ cv_share: undefined, cv_file: null, cv_url: "https://x.test/cv" })).toBe(true);
    expect(askCvShare({ cv_share: null, cv_file: null, cv_url: null })).toBe(false);
    expect(askCvShare({ cv_share: false, cv_file: "cv/x.pdf", cv_url: null })).toBe(false);
    expect(askCvShare({ cv_share: true, cv_file: "cv/x.pdf", cv_url: null })).toBe(false);
  });

  it("the profile switch gives a change only", () => {
    expect(cvShareChange(null, false)).toBeNull();
    expect(cvShareChange(undefined, false)).toBeNull();
    expect(cvShareChange(null, true)).toBe(true);
    expect(cvShareChange(true, true)).toBeNull();
    expect(cvShareChange(true, false)).toBe(false);
    expect(cvShareChange(false, false)).toBeNull();
    expect(cvShareChange(false, true)).toBe(true);
  });

  it("the form's shown state goes there and back", () => {
    for (const x of [true, false, null] as const) expect(cvShareFromShown(cvShareShown(x))).toBe(x);
    expect(cvShareFromShown("anything")).toBeNull();
  });

  it("only yes or no is an answer", () => {
    expect(cvShareAnswer("yes")).toBe(true);
    expect(cvShareAnswer("no")).toBe(false);
    for (const x of [null, "", "YES", "on", 1]) expect(cvShareAnswer(x)).toBeNull();
  });

  it("has every string in the three languages, without long dashes", () => {
    for (const l of ["ar", "en", "he"] as const) {
      const all = [
        ...Object.values(guidance[l].hub.cvShare),
        member[l].profile.cvShare, member[l].profile.cvShareHint,
        ...["cv", "cvFile", "cvOpen", "cvNone", "cvShare", "cvShareYes", "cvShareNo", "cvShareNone", "cvShareSince"].map((k) => (ops[l].members.page as Record<string, string>)[k]),
      ];
      for (const s of all) {
        expect(s, l).toBeTruthy();
        expect(s).not.toMatch(/[–—]/);
      }
    }
  });
});
