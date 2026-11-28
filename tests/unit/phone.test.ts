import { describe, expect, it } from "vitest";
import { samePhone, toE164, waDigits } from "@/lib/phone";

// Phone normalisation for WhatsApp, SMS and verification (docs/plans/M5.md section 2; A3, lesson i). Fictional numbers only.
describe("toE164", () => {
  it("reads Israeli local numbers as +972", () => {
    expect(toE164("0500000001")).toBe("+972500000001");
    expect(toE164("050-000-0001")).toBe("+972500000001");
    expect(toE164("050 000 0001")).toBe("+972500000001");
    expect(toE164("(050) 000.0001")).toBe("+972500000001");
    expect(toE164("040000001")).toBe("+97240000001"); // landline, 9 digits
  });

  it("keeps international numbers and turns 00 into +", () => {
    expect(toE164("+972500000001")).toBe("+972500000001");
    expect(toE164("+972 50 000 0001")).toBe("+972500000001");
    expect(toE164("00972500000001")).toBe("+972500000001");
    expect(toE164("+15550000001")).toBe("+15550000001");
    expect(toE164("972500000001")).toBe("+972500000001");
    // review: a national number missing its 0 is not a foreign number; other countries need + or 00
    expect(toE164("501234567")).toBeNull();
    expect(toE164("50-123-4567")).toBeNull();
    expect(toE164("15550000001")).toBeNull();
  });

  it("drops a trunk 0 written after +972", () => {
    expect(toE164("+972 050 000 0001")).toBe("+972500000001");
    expect(toE164("009720500000001")).toBe("+972500000001");
  });

  it("reads Arabic-Indic digits", () => {
    expect(toE164("٠٥٠٠٠٠٠٠٠١")).toBe("+972500000001");
    expect(toE164("۰۵۰۰۰۰۰۰۰۱")).toBe("+972500000001");
  });

  it("refuses letters, a + that is not first, and empty input", () => {
    expect(toE164("")).toBeNull();
    expect(toE164("   ")).toBeNull();
    expect(toE164("050abc0001")).toBeNull();
    expect(toE164("050+0000001")).toBeNull();
    expect(toE164("++972500000001")).toBeNull();
    expect(toE164("+972500000001 ext 2")).toBeNull();
  });

  it("refuses numbers shorter than 8 or longer than 15 digits", () => {
    expect(toE164("+1234567")).toBeNull();
    expect(toE164("+12345678")).toBe("+12345678");
    expect(toE164("+123456789012345")).toBe("+123456789012345");
    expect(toE164("+1234567890123456")).toBeNull();
    expect(toE164("+0123456789")).toBeNull();
  });

  it("refuses input longer than 32 characters before parsing (lesson i)", () => {
    expect(toE164(`+972500000001${" ".repeat(20)}`)).toBeNull();
    expect(toE164("1".repeat(33))).toBeNull();
    const t = performance.now();
    expect(toE164("0".repeat(100_000))).toBeNull();
    expect(performance.now() - t).toBeLessThan(50);
  });
});

describe("waDigits", () => {
  it("drops the leading +", () => {
    expect(waDigits("+972500000001")).toBe("972500000001");
    expect(waDigits("972500000001")).toBe("972500000001");
  });
});

describe("samePhone", () => {
  it("compares after normalisation", () => {
    expect(samePhone("0500000001", "+972500000001")).toBe(true);
    expect(samePhone("+972 50-000-0001", "972500000001")).toBe(true);
    expect(samePhone("+972500000001", "+972500000002")).toBe(false);
  });

  it("is false when either side is missing or invalid", () => {
    expect(samePhone(null, "+972500000001")).toBe(false);
    expect(samePhone("+972500000001", undefined)).toBe(false);
    expect(samePhone("", "")).toBe(false);
    expect(samePhone("abc", "abc")).toBe(false);
  });
});
