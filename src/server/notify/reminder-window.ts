// Which reminder an event is due for (docs/plans/M3.md decision 7, Q33 A, spec 7.8). Pure: the scheduler runs every
// 15 minutes, so each window is 15 minutes wider than its nominal lead time. Times are compared as instants, so the
// Israeli daylight-saving changes do not move a reminder: "24 h before" is 24 real hours.

const H = 3_600_000;
const M = 60_000;
/** 24 h reminder: the event starts in more than 3 h and at most 24 h 15 min. */
export const WINDOW_24H = { min: 3 * H, max: 24 * H + 15 * M };
/** 2 h reminder: the event starts in more than 0 and at most 2 h 15 min. */
export const WINDOW_2H = { min: 0, max: 2 * H + 15 * M };
/** Published events starting within this lead are looked at. */
export const LOOKAHEAD_MS = WINDOW_24H.max;

export interface ReminderState {
  starts_at: string | Date;
  send_24h_reminder: boolean;
  send_2h_reminder: boolean;
  reminded_24h_at: string | Date | null;
  reminded_2h_at: string | Date | null;
}

export type ReminderKind = "24h" | "2h";

export function reminderDue(e: ReminderState, now: Date): ReminderKind | null {
  const left = new Date(e.starts_at).getTime() - now.getTime();
  if (e.send_2h_reminder && !e.reminded_2h_at && left > WINDOW_2H.min && left <= WINDOW_2H.max) return "2h";
  if (e.send_24h_reminder && !e.reminded_24h_at && left > WINDOW_24H.min && left <= WINDOW_24H.max) return "24h";
  return null;
}
