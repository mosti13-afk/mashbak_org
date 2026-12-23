import { describe, expect, it } from "vitest";
import { allocate, layout, sizes, spread, type Guest } from "@/lib/tables";

// Table numbers (PLAN D127): sizes stay even, and the mix is as close to half women, half men as the room allows.
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
const people = (n: number, women: number): Guest[] => Array.from({ length: n }, (_, i) => ({
  id: `p${i}`, gender: i < women ? "female" : "male", company: `c${i % 40}`, sector: `f${i % 10}`,
}));
const at = (out: Map<string, number>, guests: Guest[], no: number) => guests.filter((g) => out.get(g.id) === no);

describe("table sizes", () => {
  it("150 people at 9 a table: 17 tables, 14 of 9 and 3 of 8", () => {
    const t = layout(150, 9);
    expect(t).toHaveLength(17);
    expect(sizes(spread(150, t))).toEqual([{ people: 9, tables: 14 }, { people: 8, tables: 3 }]);
  });
  it("a kept table keeps its number and places without adding every table below it", () => {
    expect(layout(150, 15, null, new Map([[17, 1]])).map((t) => t.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 17]);
    expect(layout(6, 2, null, new Map([[3, 4]]))).toEqual([{ no: 1, seats: 2 }, { no: 3, seats: 4 }]);
  });
  it("more tables on request, a table of another size, and nobody beyond the places", () => {
    expect(sizes(spread(20, layout(20, 10, 4)))).toEqual([{ people: 5, tables: 4 }]);
    expect([...spread(14, [{ no: 1, seats: 12 }, { no: 2, seats: 6 }]).values()]).toEqual([10, 4]);
    expect([...spread(50, layout(10, 5)).values()]).toEqual([5, 5]);
  });
});

describe("who sits where", () => {
  it("everyone gets one place and women and men are split evenly", () => {
    const g = people(150, 75);
    const t = layout(150, 9);
    const out = allocate(g, t, new Map(), rng(1));
    expect(out.size).toBe(150);
    for (const { no } of t) {
      const here = at(out, g, no);
      const women = here.filter((p) => p.gender === "female").length;
      expect(Math.abs(women - (here.length - women))).toBeLessThanOrEqual(1);
      expect(new Set(here.map((p) => p.company)).size).toBe(here.length);
      expect(new Set(here.map((p) => p.sector)).size).toBeGreaterThanOrEqual(7);
    }
  });
  it("an uneven room shares the gap instead of leaving one table lopsided", () => {
    const g = people(90, 60);
    const out = allocate(g, layout(90, 9), new Map(), rng(2));
    for (let no = 1; no <= 10; no++) expect(at(out, g, no).filter((p) => p.gender === "female")).toHaveLength(6);
  });
  it("people who are fixed stay, and those beyond the places are left out", () => {
    const g = people(12, 6);
    const out = allocate(g, layout(10, 5), new Map([["p0", 2], ["p7", 2]]), rng(3));
    expect(out.get("p0")).toBe(2);
    expect(out.get("p7")).toBe(2);
    expect(out.size).toBe(10);
    expect(at(out, g, 1)).toHaveLength(5);
    expect(at(out, g, 2)).toHaveLength(5);
  });
  it("when places are short, people who had a table keep one", () => {
    const g = people(23, 12).map((p, i) => ({ ...p, seated: i >= 3 }));
    const out = allocate(g, layout(20, 10), new Map(), rng(5));
    expect(out.size).toBe(20);
    expect(["p0", "p1", "p2"].filter((id) => out.has(id))).toEqual([]);
  });
  it("a second or third field counts as a shared field", () => {
    const g: Guest[] = [{ id: "a", sector: "x", sector_2: "fin" }, { id: "b", sector: "y", sector_3: "fin" }, { id: "c", sector: "z" }, { id: "d", sector: "w" }];
    for (let i = 0; i < 10; i++) { const out = allocate(g, layout(4, 2), new Map(), rng(i)); expect(out.get("a")).not.toBe(out.get("b")); }
  });
  it("stays within its time for a very large event", () => {
    const t = Date.now();
    expect(allocate(people(2000, 1000), layout(2000, 10), new Map(), rng(6)).size).toBe(2000);
    expect(Date.now() - t).toBeLessThan(2500);
  });
  it("seats people whose gender, company or field is not known, and an empty list", () => {
    const g: Guest[] = Array.from({ length: 7 }, (_, i) => ({ id: `x${i}` }));
    expect(allocate(g, layout(7, 4), new Map(), rng(4)).size).toBe(7);
    expect(allocate([], layout(0, 4)).size).toBe(0);
  });
});
