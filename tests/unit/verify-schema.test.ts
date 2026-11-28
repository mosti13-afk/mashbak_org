import { describe, expect, it } from "vitest";
import { ConfirmVerifySchema, StartVerifySchema, TestMessageSchema } from "@/lib/schemas/verify";

// Phone verification forms (A3, spec 6.2; docs/plans/M5.md decision 9) and the admin test send (D3, decision 18).
const nonce = "0b7f0c55-3f7a-4c6b-9f61-0c5a4e1b2d3e";
const start = (phone: string) => StartVerifySchema.safeParse({ phone, channel: "sms", nonce, locale: "ar" });

describe("StartVerifySchema (A3)", () => {
  it.each(["0501234567", "+972 50-123-4567", "00972501234567"])("accepts %s", (phone) => {
    const r = start(phone);
    expect(r.success).toBe(true);
    expect(r.data?.phone).toBe(phone.trim());
  });

  it.each([["letters", "05abc12345"], ["40 digits", "1".repeat(40)], ["empty", ""], ["blank", "   "]])("refuses %s", (_n, phone) => {
    expect(start(phone).success).toBe(false);
  });

  it("refuses an unknown channel, a missing nonce and an unknown locale", () => {
    expect(StartVerifySchema.safeParse({ phone: "0501234567", channel: "email", nonce, locale: "ar" }).success).toBe(false);
    expect(StartVerifySchema.safeParse({ phone: "0501234567", channel: "sms", nonce: "x", locale: "ar" }).success).toBe(false);
    expect(StartVerifySchema.safeParse({ phone: "0501234567", channel: "sms", nonce, locale: "fr" }).success).toBe(false);
  });
});

describe("ConfirmVerifySchema (A3)", () => {
  it("accepts six digits with spaces and Arabic-Indic digits", () => {
    expect(ConfirmVerifySchema.parse({ code: "123 456" }).code).toBe("123456");
    expect(ConfirmVerifySchema.parse({ code: " 1 2 3 4 5 6 " }).code).toBe("123456");
    expect(ConfirmVerifySchema.parse({ code: "١٢٣٤٥٦" }).code).toBe("123456");
  });

  it.each(["12345", "1234567", "12a456", ""])("refuses %j", (code) => {
    expect(ConfirmVerifySchema.safeParse({ code }).success).toBe(false);
  });
});

describe("TestMessageSchema (D3)", () => {
  it("normalises a WhatsApp or SMS phone to E.164", () => {
    expect(TestMessageSchema.parse({ channel: "whatsapp", to: "050-000-0009", nonce }).to).toBe("+972500000009");
    expect(TestMessageSchema.parse({ channel: "sms", to: "+972 50 000 0009", nonce }).to).toBe("+972500000009");
  });

  it("needs an email for email and refuses unknown channels and bad phones", () => {
    expect(TestMessageSchema.safeParse({ channel: "email", to: "admin@mashbak.test", nonce }).success).toBe(true);
    expect(TestMessageSchema.safeParse({ channel: "email", to: "+972500000009", nonce }).success).toBe(false);
    expect(TestMessageSchema.safeParse({ channel: "whatsapp", to: "not a phone", nonce }).success).toBe(false);
    expect(TestMessageSchema.safeParse({ channel: "push", to: "+972500000009", nonce }).success).toBe(false);
  });
});
