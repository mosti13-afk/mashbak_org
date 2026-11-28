import { describe, expect, it } from "vitest";
import { checklistHiddenUntil, isChecklistSnoozed, profileChecklist, showRequestHint } from "@/lib/profile-checklist";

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

  it("hides the card for 7 days", () => {
    const v = checklistHiddenUntil(now);
    expect(Number(v)).toBe(now + 7 * day);
    expect(isChecklistSnoozed(v, now)).toBe(true);
    expect(isChecklistSnoozed(v, now + 7 * day - 1)).toBe(true);
    expect(isChecklistSnoozed(v, now + 7 * day)).toBe(false);
  });

  it("shows the card without a cookie or with a bad value", () => {
    expect(isChecklistSnoozed(undefined, now)).toBe(false);
    expect(isChecklistSnoozed("", now)).toBe(false);
    expect(isChecklistSnoozed("soon", now)).toBe(false);
    expect(isChecklistSnoozed("-5", now)).toBe(false);
  });

  it("ignores a tampered value further out than the snooze window", () => {
    expect(isChecklistSnoozed(String(now + 365 * day), now)).toBe(false);
  });
});

describe("hint before the first networking request", () => {
  it("shows for an incomplete profile with no request sent", () => {
    expect(showRequestHint(empty, 0)).toBe(true);
  });
  it("hides once a request was sent", () => {
    expect(showRequestHint(empty, 1)).toBe(false);
  });
  it("hides for a complete profile", () => {
    expect(showRequestHint(full, 0)).toBe(false);
  });
});
