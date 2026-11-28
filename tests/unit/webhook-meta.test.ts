import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isOptOutText, verifyMetaSignature } from "@/server/notify/webhook";

// Security (docs/plans/M5.md decision 8, 09-testing-qa security checks): X-Hub-Signature-256 over the raw body,
// constant-time; opt-out words parsed in linear time with a length cap first (lesson i).
const secret = "app-secret-for-tests";
const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [] }] });
const sign = (raw: string, s = secret) => `sha256=${createHmac("sha256", s).update(raw, "utf8").digest("hex")}`;

describe("verifyMetaSignature", () => {
  it("accepts a valid signature (also in upper case hex)", () => {
    expect(verifyMetaSignature(body, sign(body), secret)).toBe(true);
    expect(verifyMetaSignature(body, `sha256=${sign(body).slice(7).toUpperCase()}`, secret)).toBe(true);
    const arabic = JSON.stringify({ text: "إيقاف" });
    expect(verifyMetaSignature(arabic, sign(arabic), secret)).toBe(true);
  });
  it("refuses a tampered body, a wrong secret, a missing header, an empty secret", () => {
    expect(verifyMetaSignature(body + " ", sign(body), secret)).toBe(false);
    expect(verifyMetaSignature(body, sign(body, "other-secret"), secret)).toBe(false);
    expect(verifyMetaSignature(body, null, secret)).toBe(false);
    expect(verifyMetaSignature(body, sign(body), "")).toBe(false);
  });
  it("refuses the sha1= prefix and malformed headers", () => {
    const sha1 = `sha1=${createHmac("sha1", secret).update(body).digest("hex")}`;
    expect(verifyMetaSignature(body, sha1, secret)).toBe(false);
    expect(verifyMetaSignature(body, `sha256=${"z".repeat(64)}`, secret)).toBe(false);
    expect(verifyMetaSignature(body, `${sign(body)}00`, secret)).toBe(false);
    expect(verifyMetaSignature(body, sign(body).slice(0, 60), secret)).toBe(false);
  });
});

describe("isOptOutText", () => {
  it.each(["stop", "STOP", "Stop ", "  stop\n", "unsubscribe", "إيقاف", "ايقاف", "توقف", "עצור", "הסר"])("%j opts out", (t) => {
    expect(isOptOutText(t)).toBe(true);
  });
  it.each(["please stop", "stop it", "", "   ", "stopp", "إيقاف الرسائل"])("%j does not", (t) => {
    expect(isOptOutText(t)).toBe(false);
  });
  it("refuses a 10 KB text fast", () => {
    const t = Date.now();
    expect(isOptOutText(" ".repeat(10_000) + "stop")).toBe(false);
    expect(isOptOutText("stop".repeat(2500))).toBe(false);
    expect(Date.now() - t).toBeLessThan(20);
  });
});
