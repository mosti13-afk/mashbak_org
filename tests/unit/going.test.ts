import { describe, expect, it } from "vitest";
import { GOING_MIN, goingSummary, joinNames, orderGoing } from "@/lib/going";

// "Who's coming" (PLAN D124): ordering and the summary on the event card and Home.
const p = (id: string, sector: string | null = null, accepted = false) => ({ id, sector, connection: accepted ? { status: "accepted" } : null });
const viewer = { id: "me", sector: "Software" };

describe("orderGoing", () => {
  it("puts connections first, then the viewer's field, then database order, and leaves the viewer out", () => {
    const out = orderGoing([p("a"), p("b", "software"), p("me", "Software"), p("c", null, true), p("d", "Software")], viewer);
    expect(out.map((x) => x.id)).toEqual(["c", "b", "d", "a"]);
  });
  it("keeps database order when the viewer has no field", () => {
    expect(orderGoing([p("a", "x"), p("b")], { id: "me" }).map((x) => x.id)).toEqual(["a", "b"]);
  });
});

describe("goingSummary", () => {
  const people = [p("a"), p("b", "Software"), p("c"), p("d"), p("e"), p("f"), p("g")];
  it("shows from the 3rd registration only", () => {
    expect(goingSummary([p("a"), p("b")], GOING_MIN - 1, viewer).show).toBe(false);
    expect(goingSummary([p("a"), p("b"), p("c")], GOING_MIN, viewer).show).toBe(true);
  });
  it("shows five faces and counts the rest, hidden names included, as +N", () => {
    const s = goingSummary(people, 12, viewer);
    expect(s.faces).toHaveLength(5);
    expect(s.faces[0].id).toBe("b");
    expect(s.more).toBe(7);
    expect(s.named.map((x) => x.id)).toEqual(["b", "a"]);
    expect(s.sameField).toBe(1);
  });
  it("does not count the viewer's own seat in +N, listed or hidden", () => {
    expect(goingSummary([...people, p("me", "Software")], 12, viewer).more).toBe(6);
    expect(goingSummary(people, 12, viewer, true).more).toBe(6);
  });
  it("never goes below zero", () => {
    expect(goingSummary(people, 3, viewer).more).toBe(0);
  });
});

describe("joinNames", () => {
  it("joins two names with the page's word for and", () => {
    expect(joinNames(["سلمى", "أحمد"], " و")).toBe("سلمى وأحمد");
    expect(joinNames(["Salma", "Ahmad"], " and ")).toBe("Salma and Ahmad");
    expect(joinNames(["Salma"], " and ")).toBe("Salma");
    expect(joinNames([], " and ")).toBe("");
  });
});
