import { describe, expect, it } from "vitest";
import { checklistHiddenUntil, isChecklistSnoozed, profileChecklist, requestHint } from "@/lib/profile-checklist";

const empty = { avatar_url: null, headline: null, company: null, company_id: null, help_offers: [] as string[] };
const full = { avatar_url: "/members/m5.jpg", headline: "Data Engineer", company: "Wix", company_id: null, help_offers: ["CV"] };
const done = (p: Parameters<typeof profileChecklist>[0]) => Object.fromEntries(profileChecklist(p).steps.map((s) => [s.key, s.done]));

describe("profile checklist rule", () => {
  it("an empty profile has nothing done", () => {
    const c = profileChecklist(empty);
    expect(c.steps.map((s) => s.key)).toEqual(["photo", "role", "help"]);
    expect(c.doneCount).toBe(0);
    expect(c.total).toBe(3);
    expect(c.complete).toBe(false);
  });

  it("a full profile is complete", () => {
    expect(profileChecklist(full)).toMatchObject({ doneCount: 3, complete: true });
  });

  it("treats empty and whitespace strings as missing", () => {
    expect(done({ ...full, avatar_url: "" })).toMatchObject({ photo: false });
    expect(done({ ...full, avatar_url: "   " })).toMatchObject({ photo: false });
    expect(done({ ...full, headline: " \n" })).toMatchObject({ role: false });
    expect(done({ ...full, company: "  ", company_id: null })).toMatchObject({ role: false });
    expect(done({ ...full, help_offers: ["", "  "] })).toMatchObject({ help: false });
  });

  it("accepts a linked company without company text", () => {
    expect(done({ ...full, company: null, company_id: "co-wix" })).toMatchObject({ role: true });
  });

  it("needs a headline even when the company is set", () => {
    expect(done({ ...full, headline: null, company_id: "co-wix" })).toMatchObject({ role: false });
  });

  it("needs a company even when the headline is set", () => {
    expect(done({ ...full, company: null, company_id: null })).toMatchObject({ role: false });
    expect(done({ ...full, company: null, company_id: "" })).toMatchObject({ role: false });
  });

  it("handles a missing help_offers field", () => {
    expect(done({ ...full, help_offers: undefined })).toMatchObject({ help: false });
  });

  it("counts each step independently", () => {
    expect(profileChecklist({ ...empty, avatar_url: "x" })).toMatchObject({ doneCount: 1, complete: false });
    expect(profileChecklist({ ...full, help_offers: [] })).toMatchObject({ doneCount: 2, complete: false });
  });

  it("links every step to a field anchor", () => {
    expect(profileChecklist(empty).steps.map((s) => s.anchor)).toEqual(["f-avatar", "f-headline", "f-help"]);
  });
});

describe("«later» snooze cookie", () => {
  const now = Date.UTC(2026, 10, 28, 10);
  const day = 24 * 60 * 60 * 1000;
  const me = "u-yousef";

  it("hides the card for 7 days for the member who tapped it", () => {
    const v = checklistHiddenUntil(me, now);
    expect(v).toBe(`${me}:${now + 7 * day}`);
    expect(isChecklistSnoozed(v, me, now)).toBe(true);
    expect(isChecklistSnoozed(v, me, now + 7 * day - 1)).toBe(true);
    expect(isChecklistSnoozed(v, me, now + 7 * day)).toBe(false);
  });

  it("does not hide the card for another member on the same browser", () => {
    const v = checklistHiddenUntil(me, now);
    expect(isChecklistSnoozed(v, "u-nabil", now)).toBe(false);
    expect(isChecklistSnoozed(v, "u-yousef2", now)).toBe(false);
    expect(isChecklistSnoozed(v, "", now)).toBe(false);
  });

  it("works with uuid member ids", () => {
    const id = "6f1c2b9e-1d2a-4c3b-9f8e-0a1b2c3d4e5f";
    expect(isChecklistSnoozed(checklistHiddenUntil(id, now), id, now)).toBe(true);
  });

  it("shows the card without a cookie or with a bad value", () => {
    expect(isChecklistSnoozed(undefined, me, now)).toBe(false);
    expect(isChecklistSnoozed("", me, now)).toBe(false);
    expect(isChecklistSnoozed(String(now + day), me, now)).toBe(false);
    expect(isChecklistSnoozed(`${me}:soon`, me, now)).toBe(false);
    expect(isChecklistSnoozed(`${me}:-5`, me, now)).toBe(false);
    expect(isChecklistSnoozed(`:${now + day}`, me, now)).toBe(false);
  });

  it("ignores a tampered value further out than the snooze window", () => {
    expect(isChecklistSnoozed(`${me}:${now + 365 * day}`, me, now)).toBe(false);
  });
});

describe("hint before the first networking request", () => {
  it("names photo and role together when both are missing, linking to the photo", () => {
    expect(requestHint(empty, false)).toEqual({ key: "photoRole", anchor: "f-avatar" });
  });
  it("names only the photo when only the photo is missing", () => {
    expect(requestHint({ ...full, avatar_url: "" }, false)).toEqual({ key: "photo", anchor: "f-avatar" });
  });
  it("names role and company when only they are missing", () => {
    expect(requestHint({ ...full, headline: null }, false)).toEqual({ key: "role", anchor: "f-headline" });
  });
  it("names help offers and links to them when only they are missing", () => {
    expect(requestHint({ ...full, help_offers: [] }, false)).toEqual({ key: "help", anchor: "f-help" });
  });
  it("starts from the first missing step when photo and help are missing", () => {
    expect(requestHint({ ...full, avatar_url: null, help_offers: [] }, false)).toEqual({ key: "photo", anchor: "f-avatar" });
  });
  it("hides once a request was sent", () => {
    expect(requestHint(empty, true)).toBeNull();
  });
  it("hides for a complete profile", () => {
    expect(requestHint(full, false)).toBeNull();
  });
});

describe("hint copy", () => {
  it("has a line for every hint in every language, without long dashes", async () => {
    const { memberDict } = await import("@/i18n/member");
    for (const l of ["ar", "en", "he"] as const) {
      const h = memberDict[l].members.profileHint;
      for (const k of ["photoRole", "photo", "role", "help"] as const) {
        expect(h[k].length).toBeGreaterThan(10);
        expect(h[k]).not.toMatch(/[\u2013\u2014]/);
      }
    }
    expect(memberDict.ar.members.profileHint.photoRole).toBe("ملفك ناقص: أضف صورتك ومسمّاك ليعرفوا من يطلب التشبيك");
  });
});
