import { describe, expect, it } from "vitest";
import { canNudge, daysSinceEnd, pickAfterEvent, type AfterEventPerson } from "@/lib/after-event";
import type { Connection } from "@/lib/types";

const con = (status: Connection["status"]): Connection =>
  ({ id: "c", requester_id: "me", recipient_id: "x", message: "", status, responded_at: null, created_at: "2026-11-01T00:00:00Z" });
const p = (id: string, extra: Partial<AfterEventPerson> = {}): AfterEventPerson => ({ id, connection: null, ...extra });
// Noon in Jerusalem on 28 Nov 2026 (UTC+2)
const NOW = new Date("2026-11-28T10:00:00Z");

describe("daysSinceEnd (Jerusalem days)", () => {
  it("counts calendar days in Jerusalem, not 24-hour blocks", () => {
    // 23:30 Jerusalem on 27 Nov is 21:30 UTC: the next morning is day 1
    expect(daysSinceEnd("2026-11-27T21:30:00Z", NOW)).toBe(1);
    // 00:30 Jerusalem on 28 Nov is still 27 Nov in UTC: it is today in Jerusalem
    expect(daysSinceEnd("2026-11-27T22:30:00Z", NOW)).toBe(0);
    expect(daysSinceEnd("2026-11-21T10:00:00Z", NOW)).toBe(7);
  });
});

describe("canNudge", () => {
  it("keeps people with no request or a withdrawn one", () => {
    expect(canNudge(p("a"))).toBe(true);
    expect(canNudge(p("a", { connection: con("withdrawn") }))).toBe(true);
  });
  it("drops connected, pending and declined people, and members closed to chats", () => {
    for (const s of ["pending", "accepted", "declined"] as const) expect(canNudge(p("a", { connection: con(s) }))).toBe(false);
    expect(canNudge(p("a", { open_to_chats: false }))).toBe(false);
  });
});

describe("pickAfterEvent", () => {
  const ev = (id: string, ends_at: string) => ({ id, ends_at });

  it("shows nothing on the day of the event, from the day after until day 7, then nothing", () => {
    const people = [p("a")];
    expect(pickAfterEvent([{ event: ev("e", "2026-11-28T08:00:00Z"), people }], NOW)).toBeNull();
    expect(pickAfterEvent([{ event: ev("e", "2026-11-27T18:00:00Z"), people }], NOW)?.event.id).toBe("e");
    expect(pickAfterEvent([{ event: ev("e", "2026-11-21T18:00:00Z"), people }], NOW)?.event.id).toBe("e");
    expect(pickAfterEvent([{ event: ev("e", "2026-11-20T18:00:00Z"), people }], NOW)).toBeNull();
  });

  it("never shows an event that has not ended", () => {
    expect(pickAfterEvent([{ event: ev("e", "2026-11-30T18:00:00Z"), people: [p("a")] }], NOW)).toBeNull();
  });

  it("shows at most three people, in the order given", () => {
    const r = pickAfterEvent([{ event: ev("e", "2026-11-27T18:00:00Z"), people: ["a", "b", "c", "d", "e"].map((x) => p(x)) }], NOW);
    expect(r?.people.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("skips people already reached and fills from the rest", () => {
    const r = pickAfterEvent([{ event: ev("e", "2026-11-27T18:00:00Z"), people: [p("a", { connection: con("accepted") }), p("b", { connection: con("pending") }), p("c"), p("d")] }], NOW);
    expect(r?.people.map((x) => x.id)).toEqual(["c", "d"]);
  });

  it("takes the newest event with someone left; hides the card when nobody is left", () => {
    const done = [p("a", { connection: con("accepted") })];
    const r = pickAfterEvent([
      { event: ev("old", "2026-11-23T18:00:00Z"), people: [p("x")] },
      { event: ev("new", "2026-11-26T18:00:00Z"), people: done },
    ], NOW);
    expect(r?.event.id).toBe("old");
    expect(pickAfterEvent([{ event: ev("new", "2026-11-26T18:00:00Z"), people: done }], NOW)).toBeNull();
    expect(pickAfterEvent([], NOW)).toBeNull();
  });
});
