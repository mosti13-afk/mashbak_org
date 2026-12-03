import { describe, expect, it } from "vitest";
import { foldName, nameMatches } from "@/lib/fold";
import { CheckinSchema } from "@/lib/schemas/admin-ops";
import { ALWAYS_EMAIL, prepareNotification, recipientFromRow } from "@/server/notify";
import { TEMPLATE_CATEGORY, TEMPLATE_VARS, TEMPLATES } from "@/server/notify/templates";

// PLAN D97 (23 Nov 2026): the door scanner, the search by name at the door, the email after a deletion request.

describe("the door list's search by name", () => {
  it("folds the letters people write both ways", () => {
    expect(foldName("  أَحْمَد   إبراهيم ")).toBe("احمد ابراهيم");
    expect(foldName("هدى")).toBe(foldName("هدي"));
    expect(foldName("فاطمة")).toBe(foldName("فاطمه"));
    expect(foldName("ســـامر")).toBe("سامر");
    expect(foldName("George SABA")).toBe("george saba");
    expect(foldName("שָׁלוֹם")).toBe("שלום");
    expect(foldName(null)).toBe("");
  });
  it("finds a name by any of its words, in any order, in either language", () => {
    const row = "جورج سابا George Saba";
    for (const typed of ["جورج", "سابا جورج", "saba", "Geo sab", "  GEORGE ", "جور"]) expect(nameMatches(row, typed), typed).toBe(true);
    for (const typed of ["رنا", "george x", "سامر"]) expect(nameMatches(row, typed), typed).toBe(false);
    expect(nameMatches("أحمد زعبي", "احمد")).toBe(true);
    expect(nameMatches(row, "")).toBe(true); // nothing typed narrows nothing
  });
});

describe("what the scanner reads", () => {
  const event_id = "fb422bbb-1ad8-52a1-9a7f-2cf2dcfa3aa0";
  const code = (raw: string) => { const r = CheckinSchema.safeParse({ event_id, code: raw }); return r.success ? r.data.code : null; };
  it("takes the ticket code out of the door link, or a bare code, as the page's own form does", () => {
    expect(code(`https://mashbak.org/ar/app/events/${event_id}/door?code=a1b2c3d4e5f60718`)).toBe("a1b2c3d4e5f60718");
    expect(code("A1B2 C3D4 E5F6 0718")).toBe("a1b2c3d4e5f60718");
  });
  it("refuses anything else a camera may read", () => {
    for (const raw of ["https://example.com/", "WIFI:S:guest;T:WPA;P:secret;;", "", "a1b2c3d4e5f6071", `https://mashbak.org/ar/app/events/${event_id}/door?code=zzzzzzzzzzzzzzzz`]) expect(code(raw), raw).toBeNull();
  });
});

describe("the email after a deletion request", () => {
  const t = TEMPLATES.account_deletion_requested;
  it("is an account message for a member, by email only, with the date and the way back", () => {
    expect(TEMPLATE_CATEGORY.account_deletion_requested).toBe("account");
    expect(t.audience).toBe("member");
    expect(t.wa).toBeUndefined(); // no WhatsApp template: nothing is sent there
    expect(TEMPLATE_VARS.account_deletion_requested).toEqual(["name", "date"]);
    expect(t.cta?.path).toBe("/app/account/settings");
  });
  it("says the date and how to cancel in three languages, without long dashes", () => {
    for (const l of ["ar", "en", "he"] as const) {
      expect((t.subject[l] ?? "").length, l).toBeGreaterThan(10);
      expect(t.body[l], l).toContain("{date}");
      expect(t.body[l], l).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe("D98: the deletion email reaches a member who switched email off", () => {
  const base = {
    id: "00000000-0000-4000-8000-000000000009", email: "m@mashbak.test", phone: null, locale: "ar", full_name_ar: "رنا خوري", full_name_en: "Rana Khoury",
    notify_whatsapp: false, notify_sms: false, phone_verified_at: null, phone_verified_via: null, notify_prefs: null,
  };
  const emails = (key: "account_deletion_requested" | "application_approved", notify_email: boolean, overrides = new Map()) =>
    prepareNotification(key, recipientFromRow({ ...base, notify_email }), { date: "23 December 2026" }, overrides)?.rows.filter((r) => r.channel === "email").length ?? 0;
  it("goes by email with the switch on or off", () => {
    expect(ALWAYS_EMAIL).toEqual(["account_deletion_requested", "account_opened_by_phone"]); // the second since PLAN D115
    expect(emails("account_deletion_requested", true)).toBe(1);
    expect(emails("account_deletion_requested", false)).toBe(1);
  });
  it("other account messages still follow the switch", () => {
    expect(emails("application_approved", false)).toBe(0);
  });
  it("an admin who turns the template's email off still stops it", () => {
    const off = new Map([["account_deletion_requested", { email_enabled: false, whatsapp_enabled: false }]]);
    expect(emails("account_deletion_requested", false, off as never)).toBe(0);
  });
});
