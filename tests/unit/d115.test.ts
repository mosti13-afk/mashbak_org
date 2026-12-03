import { describe, expect, it } from "vitest";
import { ALWAYS_EMAIL, prepareNotification, recipientFromRow } from "@/server/notify";
import { TEMPLATE_KIND } from "@/server/notify/render";
import { TEMPLATE_CATEGORY, TEMPLATE_VARS, TEMPLATES } from "@/server/notify/templates";

// PLAN D115 (Mostafa, 3 Dec 2026: "Build them"; security review of D114). An account first opened with the code sent
// to a phone has an email nobody proved. The address on the account gets a short notice: by email only, also with
// email switched off, never on WhatsApp or SMS (the phone is the thing in question).
describe("the notice that an account was first opened by phone (D115)", () => {
  const t = TEMPLATES.account_opened_by_phone;
  it("is an account message for a member with no WhatsApp template", () => {
    expect(TEMPLATE_CATEGORY.account_opened_by_phone).toBe("account");
    expect(TEMPLATE_KIND.account_opened_by_phone).toBe("account");
    expect(t.audience).toBe("member");
    expect(t.wa).toBeUndefined();
    expect(TEMPLATE_VARS.account_opened_by_phone).toEqual(["name", "digits"]);
  });
  it("names the last digits and what to do, in three languages, without long dashes or a masculine-only address", () => {
    for (const l of ["ar", "en", "he"] as const) {
      expect((t.subject[l] ?? "").length, l).toBeGreaterThan(10);
      expect(t.body[l], l).toContain("{digits}");
      expect(`${t.body[l] ?? ""}${t.subject[l] ?? ""}`, l).not.toMatch(/[\u2013\u2014]/);
    }
    const ar = t.body.ar ?? "";
    expect(ar).toContain("إذا لم يكن منك");
    expect(ar).not.toMatch(/لم تكن|قمتَ|سجّلتَ/);
  });
  it("goes by email with the switch on or off, and on no phone channel even when those are on", () => {
    const base = {
      id: "00000000-0000-4000-8000-000000000115", email: "m@mashbak.test", phone: "+972500000115", locale: "ar", full_name_ar: "رنا خوري", full_name_en: "Rana Khoury",
      notify_whatsapp: true, notify_sms: true, phone_verified_at: new Date("2026-12-03T05:00:00Z"), phone_verified_via: "twilio", notify_prefs: null,
    };
    expect(ALWAYS_EMAIL).toContain("account_opened_by_phone");
    for (const notify_email of [true, false]) {
      const rows = prepareNotification("account_opened_by_phone", recipientFromRow({ ...base, notify_email }), { digits: "0115" }, new Map())?.rows ?? [];
      expect(rows.map((r) => r.channel), String(notify_email)).toEqual(["email"]);
      expect(rows[0].body).toContain("0115");
      expect(rows[0].body).not.toContain("+972500000115");
      // No item under the bell: it would speak to the person who has just signed in ("if it was not you, reply")
      expect(prepareNotification("account_opened_by_phone", recipientFromRow({ ...base, notify_email }), { digits: "0115" }, new Map())?.inApp).toBeNull();
    }
  });
});
