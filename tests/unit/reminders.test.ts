import { describe, expect, it } from "vitest";
import { fromLocalInput } from "@/lib/format";
import { reminderDue, WINDOW_24H, WINDOW_2H, type ReminderState } from "@/server/notify/reminder-window";

// The reminder windows (docs/plans/M3.md decision 7, Q33 A, spec 7.8), pure: 24 h reminder between 3 h and 24 h 15 min
// before the start, 2 h reminder within 2 h 15 min; instants, not wall-clock times, so the Israeli daylight-saving
// changes (25 Oct 2026 back to UTC+2, 26 Mar 2027 forward to UTC+3) do not move a reminder.
const IL = (local: string) => new Date(fromLocalInput(local)); // "YYYY-MM-DDTHH:mm" in Asia/Jerusalem
const ev = (startsAt: string | Date, o: Partial<ReminderState> = {}): ReminderState => ({
  starts_at: startsAt, send_24h_reminder: true, send_2h_reminder: true, reminded_24h_at: null, reminded_2h_at: null, ...o,
});
const H = 3_600_000;
const M = 60_000;

describe("reminderDue", () => {
  const start = new Date("2026-12-10T16:00:00Z");
  const at = (msBefore: number) => new Date(start.getTime() - msBefore);

  it("24 h window: more than 3 h and at most 24 h 15 min before the start", () => {
    expect(WINDOW_24H).toEqual({ min: 3 * H, max: 24 * H + 15 * M });
    expect(reminderDue(ev(start), at(24 * H + 16 * M))).toBeNull();
    expect(reminderDue(ev(start), at(24 * H + 15 * M))).toBe("24h");
    expect(reminderDue(ev(start), at(23 * H))).toBe("24h");
    expect(reminderDue(ev(start), at(3 * H + M))).toBe("24h");
    expect(reminderDue(ev(start, { send_2h_reminder: false }), at(3 * H))).toBeNull();
    expect(reminderDue(ev(start, { send_2h_reminder: false }), at(2 * H + 30 * M))).toBeNull();
  });

  it("2 h window: within 2 h 15 min, not after the start", () => {
    expect(WINDOW_2H).toEqual({ min: 0, max: 2 * H + 15 * M });
    expect(reminderDue(ev(start), at(2 * H + 16 * M))).toBeNull();
    expect(reminderDue(ev(start), at(2 * H + 15 * M))).toBe("2h");
    expect(reminderDue(ev(start), at(M))).toBe("2h");
    expect(reminderDue(ev(start), at(0))).toBeNull();
    expect(reminderDue(ev(start), at(-H))).toBeNull();
  });

  it("respects the switches and what was already sent", () => {
    expect(reminderDue(ev(start, { send_24h_reminder: false }), at(20 * H))).toBeNull();
    expect(reminderDue(ev(start, { reminded_24h_at: at(21 * H) }), at(20 * H))).toBeNull();
    expect(reminderDue(ev(start, { send_2h_reminder: false }), at(H))).toBeNull();
    expect(reminderDue(ev(start, { reminded_2h_at: at(2 * H) }), at(H))).toBeNull();
    expect(reminderDue(ev(start, { reminded_24h_at: at(22 * H) }), at(H))).toBe("2h");
    expect(reminderDue(ev(start.toISOString()), at(H))).toBe("2h"); // ISO strings too
  });

  it("autumn change (25 Oct 2026, UTC+3 to UTC+2): 'same time yesterday' is 25 real hours, so the 24 h reminder waits an hour", () => {
    const s = IL("2026-10-25T10:00");
    expect(s.toISOString()).toBe("2026-10-25T08:00:00.000Z");
    expect(reminderDue(ev(s), IL("2026-10-24T10:00"))).toBeNull(); // 25 h before
    expect(reminderDue(ev(s), IL("2026-10-24T10:45"))).toBe("24h"); // 24 h 15 min before
    expect(reminderDue(ev(s), IL("2026-10-25T08:00"))).toBe("2h");
  });

  it("spring change (26 Mar 2027, UTC+2 to UTC+3): 'same time yesterday' is 23 real hours, already inside the window", () => {
    const s = IL("2027-03-26T10:00");
    expect(s.toISOString()).toBe("2027-03-26T07:00:00.000Z");
    expect(reminderDue(ev(s), IL("2027-03-25T10:00"))).toBe("24h"); // 23 h before
    expect(reminderDue(ev(s), IL("2027-03-25T08:44"))).toBeNull(); // 24 h 16 min before
    const t = IL("2027-03-27T19:00");
    expect(reminderDue(ev(t), IL("2027-03-27T16:45"))).toBe("2h");
    expect(reminderDue(ev(t), IL("2027-03-27T16:44"))).toBeNull(); // 2 h 16 min before: between the two windows
  });
});
