import { describe, expect, it } from "vitest";
import { audienceFilter } from "@/lib/data/pg/map";

// D8 (M4 review): a broadcast audience is "all", "mentors" or "sector:<name>"; anything else throws instead of reaching
// every member.
describe("audienceFilter", () => {
  it("all, mentors and sector:<x>", () => {
    expect(audienceFilter("all", 1)).toEqual({ sql: "true", val: null });
    expect(audienceFilter("mentors", 1)).toEqual({ sql: "p.open_to_mentoring", val: null });
    // either of a member's two fields (PLAN D107)
    expect(audienceFilter("sector:Tech", 2)).toEqual({ sql: "(p.sector = $2 or p.sector_2 = $2 or p.sector_3 = $2)", val: "Tech" });
  });

  it.each(["", "everyone", "All", "mentor", "sector", "sector:", "admins"])("throws on unknown audience %j", (a) => {
    expect(() => audienceFilter(a, 1)).toThrow(/audience/);
  });
});
