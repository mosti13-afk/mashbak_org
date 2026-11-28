import { toLocalInput } from "@/lib/format";

// When event messages may go out at night (review 16 Nov 2026, MSG-25). Pure, Asia/Jerusalem wall-clock time. The
// transactional lane has no quiet hours of its own, so the 2 h reminder of an early event and the survey after an
// evening event used to land at 05:45 or 22:00.

/** Minutes since midnight in Asia/Jerusalem. */
const localMinutes = (d: Date) => {
  const t = toLocalInput(d.toISOString());
  return Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16));
};
const localDate = (d: Date) => toLocalInput(d.toISOString()).slice(0, 10);

/** Night for event messages: 22:00 to 08:00 in Israel (the same hours as the bulk WhatsApp lane). */
export const EVENT_NIGHT = { from: 22 * 60, to: 8 * 60 } as const;
export const isNight = (now: Date) => {
  const m = localMinutes(now);
  return m >= EVENT_NIGHT.from || m < EVENT_NIGHT.to;
};

/**
 * Whether the 2 h reminder waits (or is left out): never at night; an event that starts after 08:30 gets it at 08:00,
 * when its window is still open; an event that starts before 08:30 does not get it (the 24 h reminder covered it).
 */
export function twoHourReminderHeld(startsAt: Date | string, now: Date): boolean {
  if (isNight(now)) return true;
  const s = localMinutes(new Date(startsAt));
  return s >= EVENT_NIGHT.to && s < EVENT_NIGHT.to + 30;
}

/** The survey after an event goes at 10:00 in Israel on the day after it ended (or later that day), never at night. */
export const SURVEY_HOUR = 10;
export function surveyDue(endsAt: Date | string, now: Date): boolean {
  const end = new Date(endsAt);
  if (now.getTime() <= end.getTime()) return false;
  return localDate(now) > localDate(end) && localMinutes(now) >= SURVEY_HOUR * 60 && !isNight(now);
}
