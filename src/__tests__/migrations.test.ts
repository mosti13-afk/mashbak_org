import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("migration 0006", () => {
  it("hides the zz_test_org organisation without deleting it", () => {
    const sql = readFileSync("supabase/migrations/0006_hide_test_dropdown.sql", "utf8");
    expect(sql).toMatch(/update public\.dropdown_options\s+set is_active = false\s+where type = 'ORGANIZATION' and key = 'zz_test_org'/);
    expect(sql).not.toMatch(/\bdelete\b/i);
  });
});
