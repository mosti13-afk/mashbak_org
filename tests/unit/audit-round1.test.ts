import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fmtDate, fmtDateTime, fmtTileDay, otherYear } from "@/lib/format";
import { securityTxt } from "@/lib/security-txt";

// Audit of 22 Nov 2026, round 1. Each block names the finding it covers.

describe("B3: a date in another year shows its year", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-11-22T12:00:00Z"), toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());
  const thisYear = "2026-12-03T16:00:00Z"; // Thursday 3 December 2026, 18:00 in Jerusalem
  const nextYear = "2027-01-15T07:00:00Z"; // Friday 15 January 2027, 09:00 in Jerusalem

  it("leaves a date of this year exactly as it was", () => {
    expect(fmtDateTime(thisYear, "en")).toBe("Thursday 3 December · 18:00");
    expect(fmtDateTime(thisYear, "ar")).toBe("الخميس، 3 ديسمبر · 18:00");
    expect(fmtDate(thisYear, "he", { weekday: "long", day: "numeric", month: "long" })).not.toMatch(/2026/);
    expect(otherYear(thisYear)).toBe("");
  });
  it("adds the year to a date of another year, in every language, with Western digits", () => {
    expect(fmtDateTime(nextYear, "en")).toBe("Friday, 15 January 2027 · 09:00");
    expect(fmtDateTime(nextYear, "ar")).toBe("الجمعة، 15 يناير 2027 · 09:00");
    for (const l of ["ar", "en", "he"] as const) {
      expect(fmtDate(nextYear, l, { weekday: "long", day: "numeric", month: "long" }), l).toContain("2027");
      expect(fmtDate(nextYear, l, { day: "numeric", month: "short" }), l).toContain("2027");
      expect(fmtDateTime(nextYear, l), l).not.toMatch(/[٠-٩]/);
    }
    expect(otherYear(nextYear)).toBe("2027");
    expect(otherYear("2025-06-01T10:00:00Z")).toBe("2025");
  });
  it("does not touch a format that asks for a year, or for a month or a day alone", () => {
    expect(fmtDate(nextYear, "en")).toBe("15 January 2027");
    expect(fmtDate(nextYear, "en", { month: "long" })).toBe("January");
    expect(fmtDate(nextYear, "en", { day: "numeric" })).toBe("15");
    expect(fmtDate(nextYear, "en", { hour: "2-digit", minute: "2-digit" })).toBe("09:00");
  });
  it("judges the year in Jerusalem, on both sides of midnight on 31 December", () => {
    // 22:30 UTC on 31 December is 00:30 on 1 January in Jerusalem
    expect(otherYear("2026-12-31T22:30:00Z")).toBe("2027");
    expect(otherYear("2026-12-31T21:30:00Z")).toBe("");
    vi.setSystemTime(new Date("2026-12-31T22:30:00Z")); // now it is already 2027 in Jerusalem
    expect(otherYear("2027-01-15T07:00:00Z")).toBe("");
    expect(otherYear("2026-12-31T21:30:00Z")).toBe("2026");
  });
  it("beside a date tile: the weekday this year, the whole date with its year another year", () => {
    expect(fmtTileDay(thisYear, "ar")).toBe("الخميس");
    expect(fmtTileDay(thisYear, "en")).toBe("Thursday");
    expect(fmtTileDay(nextYear, "ar")).toBe("الجمعة، 15 يناير 2027");
    expect(fmtTileDay(nextYear, "en")).toBe("Friday, 15 January 2027");
  });
  it("an unreadable date has no year to add", () => {
    expect(otherYear("not a date")).toBe("");
  });
});

describe("S4: security.txt", () => {
  it("names the contact, the canonical address and an expiry one year ahead", () => {
    const s = securityTxt(new Date("2026-11-22T10:00:00.123Z"), "https://mashbak.org/");
    expect(s).toBe("Contact: mailto:info@mashbak.org\nExpires: 2027-11-22T10:00:00Z\nPreferred-Languages: ar, he, en\nCanonical: https://mashbak.org/.well-known/security.txt\n");
  });
});
