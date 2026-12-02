// A slimmer home page (PLAN D111, Mostafa 2 Dec 2026: "the main page feels overwhelming", then "D6, do"): two blocks
// are for a member's first days only. "New members in Mashbak" shows a newcomer they are not alone, and the question
// about community news on WhatsApp is asked in the first week; later the choice lives in the notification settings.

/** How long "New members in Mashbak" stays on a member's home page */
export const NEW_MEMBERS_DAYS = 14;
/** How long the one-time question about community news on WhatsApp is asked */
export const NEWS_ASK_DAYS = 7;

/** The member joined at most `days` days ago. Without a join date: not a newcomer. */
export function joinedWithin(createdAt: string | null | undefined, days: number, now: Date = new Date()): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && now.getTime() - t <= days * 24 * 60 * 60 * 1000;
}

/** This time is still ahead (the rejection notice of PLAN D110: "goes out on" or "went out on") */
export function isAhead(iso: string, now: Date = new Date()): boolean {
  return new Date(iso).getTime() > now.getTime();
}
