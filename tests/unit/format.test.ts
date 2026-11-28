import { describe, expect, it } from "vitest";
import { fmtDate, fmtTime, fromLocalInput, toLocalInput } from "@/lib/format";

describe("format (X1, Q29 c)", () => {
  it("uses Western digits in Arabic", () => {
    expect(fmtDate("2026-12-01T10:00:00Z", "ar")).not.toMatch(/[٠-٩۰-۹]/);
    expect(fmtDate("2026-12-01T10:00:00Z", "ar")).toMatch(/2026/);
  });
  it("shows Jerusalem time across daylight saving", () => {
    expect(fmtTime("2026-01-15T10:00:00Z", "en")).toMatch(/12:00/); // UTC+2 in winter
    expect(fmtTime("2026-07-15T10:00:00Z", "en")).toMatch(/13:00/); // UTC+3 in summer
  });
});

// Review R9: datetime-local values are Israel wall time; the offset must be taken at the real instant, also in the
// hours next to both 2026 DST changes (spring: Fri 27 Mar 02:00 -> 03:00; autumn: Sun 25 Oct 02:00 -> 01:00).
describe("fromLocalInput across DST (R9)", () => {
  it("spring change: wall times before and after the skipped hour", () => {
    expect(fromLocalInput("2026-03-27T00:30")).toBe("2026-03-26T22:30:00.000Z"); // UTC+2
    expect(fromLocalInput("2026-03-27T01:30")).toBe("2026-03-26T23:30:00.000Z"); // UTC+2, the old code gave 22:30Z
    expect(fromLocalInput("2026-03-27T03:30")).toBe("2026-03-27T00:30:00.000Z"); // UTC+3
    expect(fromLocalInput("2026-03-27T02:30")).toBe("2026-03-27T00:30:00.000Z"); // skipped hour moves forward
  });
  it("autumn change: wall times before, during and after the repeated hour", () => {
    expect(fromLocalInput("2026-10-25T00:30")).toBe("2026-10-24T21:30:00.000Z"); // UTC+3, the old code gave 22:30Z
    expect(fromLocalInput("2026-10-25T01:30")).toBe("2026-10-24T23:30:00.000Z"); // repeated hour: standard time
    expect(fromLocalInput("2026-10-25T02:30")).toBe("2026-10-25T00:30:00.000Z"); // UTC+2
  });
  it("round-trips every quarter hour of both change days (except the skipped hour)", () => {
    for (const day of ["2026-03-26", "2026-03-27", "2026-10-24", "2026-10-25"]) {
      for (let m = 0; m < 24 * 60; m += 15) {
        const v = `${day}T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
        if (day === "2026-03-27" && v >= "2026-03-27T02:00" && v < "2026-03-27T03:00") continue;
        expect(toLocalInput(fromLocalInput(v)), v).toBe(v);
      }
    }
  });
});
