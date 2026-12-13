import { describe, expect, it } from "vitest";
import { pickTalked, TALKED_ASK_FROM, TALKED_ASK_UNTIL, TALKED_REMIND_DAYS, type TalkedAnswer } from "@/lib/talked";

// «تحدّثتما؟» on Home (D121): which accepted تشبيك request, if any, Home asks about.
const NOW = new Date("2026-12-13T10:00:00Z"); // noon in Jerusalem
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const con = (id: string, accepted: number | null, over: Partial<{ direction: "incoming" | "outgoing"; status: string }> = {}) => ({
  id, direction: "outgoing" as const, status: "accepted", responded_at: accepted === null ? null : daysAgo(accepted), ...over,
});
const none = new Map<string, TalkedAnswer>();

describe("pickTalked", () => {
  it("asks from day 7 to day 21 after the yes, not before and not after", () => {
    expect(pickTalked([con("a", TALKED_ASK_FROM - 1)], none, NOW)).toBeNull();
    expect(pickTalked([con("a", TALKED_ASK_FROM)], none, NOW)).toEqual({ c: expect.objectContaining({ id: "a" }), state: "ask" });
    expect(pickTalked([con("a", TALKED_ASK_UNTIL)], none, NOW)?.state).toBe("ask");
    expect(pickTalked([con("a", TALKED_ASK_UNTIL + 1)], none, NOW)).toBeNull();
  });

  it("only asks about requests the member sent that were accepted", () => {
    expect(pickTalked([con("in", 8, { direction: "incoming" })], none, NOW)).toBeNull();
    for (const status of ["pending", "declined", "withdrawn"]) expect(pickTalked([con("x", 8, { status })], none, NOW)).toBeNull();
    expect(pickTalked([con("x", null)], none, NOW)).toBeNull();
  });

  it("asks about the request accepted longest ago first", () => {
    expect(pickTalked([con("new", 8), con("old", 15), con("mid", 10)], none, NOW)?.c.id).toBe("old");
  });

  it("never asks again after «نعم», and after «ليس بعد» reminds for a week, then stops", () => {
    const yes = new Map<string, TalkedAnswer>([["a", { answer: "yes", answered_at: daysAgo(1) }]]);
    expect(pickTalked([con("a", 9)], yes, NOW)).toBeNull();
    const notYet = (d: number) => new Map<string, TalkedAnswer>([["a", { answer: "not_yet", answered_at: daysAgo(d) }]]);
    expect(pickTalked([con("a", 9)], notYet(0), NOW)?.state).toBe("remind");
    expect(pickTalked([con("a", 9)], notYet(TALKED_REMIND_DAYS - 1), NOW)?.state).toBe("remind");
    expect(pickTalked([con("a", 9)], notYet(TALKED_REMIND_DAYS), NOW)).toBeNull();
  });

  it("a reminder comes before a new question", () => {
    const answers = new Map<string, TalkedAnswer>([["b", { answer: "not_yet", answered_at: daysAgo(2) }]]);
    expect(pickTalked([con("a", 15), con("b", 12)], answers, NOW)).toEqual({ c: expect.objectContaining({ id: "b" }), state: "remind" });
  });
});
