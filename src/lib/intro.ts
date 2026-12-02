// «تعارف هذا اليوم» (PLAN D107): the best matches take turns, one per Jerusalem day, in their order of fit. Pure.

/** The day number of a YYYY-MM-DD date (days since 1970-01-01, UTC). */
export const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

/** Today's pick of a ranked list: yesterday's neighbour, so no one leads two days in a row while there is a choice. */
export function introOfDay<T>(ranked: T[], day: string): T | null {
  if (!ranked.length) return null;
  const n = dayNumber(day);
  return ranked[((n % ranked.length) + ranked.length) % ranked.length];
}
