import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import options from "@/server/seed/data/form-dropdown-options.json";

// Bug 28 Nov 2026 (Mustafa): the join form showed the organisation "zz_test_org". Deleting it in Admin did not last:
// every deploy reseeds missing default content, so the seed put it back. The seed must carry no test entries, and a
// migration switches off the copy already in production.
describe("seeded dropdown lists", () => {
  it("carry no test entries", () => {
    const keys = (options as { key: string }[]).map((o) => o.key);
    expect(keys.filter((k) => /^zz_|_test\b|\btest_/i.test(k))).toEqual([]);
  });
});

describe("migration 0042", () => {
  it("switches off zz_test_org in a database that already has it, without deleting it", () => {
    const sql = readFileSync("db/migrations/0042_hide_test_org.sql", "utf8");
    expect(sql).toMatch(/update public\.dropdown_options\s+set is_active = false\s+where type = 'ORGANIZATION' and key = 'zz_test_org'/);
    expect(sql).not.toMatch(/\bdelete\b/i);
  });
});
