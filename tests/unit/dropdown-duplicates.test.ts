import { describe, expect, it } from "vitest";
import options from "@/server/seed/data/form-dropdown-options.json";
import { labelOf } from "@/lib/dropdowns";
import type { DropdownOption } from "@/lib/types";

// Bug report 14 Nov 2026 (Mostafa): the join form listed the master's degree twice. The seed had the same option
// under two keys that differ only by an Arabic vowel mark, both active. A list must never show one label twice.
const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[ً-ْٰـ]/g, "") // Arabic vowel marks and tatweel
    .replace(/[\s\-_/().,،]+/g, "")
    .toLowerCase();

describe("seeded dropdown lists", () => {
  it("show no option twice in any language (active options, labels compared without vowel marks)", () => {
    const rows = options as { type: string; key: string; is_active: boolean; label?: DropdownOption["label"] }[];
    const twice: string[] = [];
    for (const locale of ["ar", "en", "he"] as const) {
      const seen = new Map<string, string>();
      for (const o of rows.filter((r) => r.is_active)) {
        const id = `${o.type}|${norm(labelOf({ key: o.key, label: o.label ?? {} }, locale))}`;
        const first = seen.get(id);
        if (first) twice.push(`${o.type} (${locale}): "${first}" and "${o.key}"`);
        else seen.set(id, o.key);
      }
    }
    expect(twice).toEqual([]);
  });
});
