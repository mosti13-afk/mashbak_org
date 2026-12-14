import { describe, expect, it } from "vitest";
import { PREAPPROVED_MAX, parsePreapproved, toPreapproved } from "@/lib/preapproved";

// PLAN D123: what admins paste into the auto-accept list
describe("toPreapproved", () => {
  it("reads emails (lowercased) and phones (E.164)", () => {
    expect(toPreapproved("  Rana@Example.COM ")).toEqual({ kind: "email", value: "rana@example.com" });
    expect(toPreapproved("mailto:a@b.co")).toEqual({ kind: "email", value: "a@b.co" });
    expect(toPreapproved("050-123 4567")).toEqual({ kind: "phone", value: "+972501234567" });
    expect(toPreapproved("+972 050 1234567")).toEqual({ kind: "phone", value: "+972501234567" });
    expect(toPreapproved("00972501234567")).toEqual({ kind: "phone", value: "+972501234567" });
    expect(toPreapproved("٠٥٠١٢٣٤٥٦٧")).toEqual({ kind: "phone", value: "+972501234567" });
  });
  it("refuses what is neither", () => {
    for (const bad of ["", "rana", "rana@", "@x.com", "a b@c.com", "501234567", "call me", "a@b"]) expect(toPreapproved(bad)).toBeNull();
  });
});

describe("parsePreapproved", () => {
  it("splits lines, commas and semicolons, drops repeats and counts what it cannot read", () => {
    const r = parsePreapproved("a@b.co, 0501234567\n\nA@B.co;+972501234567\nnot a contact\r\nc@d.org");
    expect(r.entries).toEqual([
      { kind: "email", value: "a@b.co" }, { kind: "phone", value: "+972501234567" }, { kind: "email", value: "c@d.org" },
    ]);
    expect(r.invalid).toBe(1);
  });
  it("keeps at most PREAPPROVED_MAX entries", () => {
    const many = Array.from({ length: PREAPPROVED_MAX + 3 }, (_, i) => `p${i}@x.co`).join("\n");
    const r = parsePreapproved(many);
    expect(r.entries).toHaveLength(PREAPPROVED_MAX);
    expect(r.invalid).toBe(3);
  });
});
