// Live notifications (PLAN D112, Mostafa 2 Dec 2026: "Live notifications go"): while the member area is open, the bell
// follows the server once a minute, and a new notification shows as a small toast. Pure rules, shared by the route
// (the payload) and the shell (what to do with it).

/** How often an open, visible tab asks */
export const LIVE_EVERY_MS = 60_000;
/** A mark of one render of the member layout on the server. The shell compares it to tell "the server has just counted
 *  again" (after an action that re-renders the layout) from "the same page as before", even when the number is equal. */
export const renderStamp = (): number => Date.now();
/** How long the toast stays */
export const LIVE_TOAST_MS = 8_000;

export type LivePayload = { badge: number; latest: { id: string; title: string; at: string } | null };
export type LiveStep = { badge: number; seen: string | null; toast: { id: string; title: string } | null };

/**
 * What one answer from the server means. `seen` is the time of the newest notification the page has heard of:
 * undefined before the first answer, which only sets the baseline (a member who opens the app with unread
 * notifications gets the bell, not a toast for something that arrived yesterday). After that only a notification newer
 * than `seen` is new, and shows once. Reading the newest one leaves an older unread one as "newest unread": it is not
 * newer than what was seen, so it gets no toast (review of D112).
 */
export function nextLive(seen: string | null | undefined, now: LivePayload): LiveStep {
  const at = now.latest?.at ?? null;
  const fresh = seen !== undefined && !!now.latest && !!at && (seen === null || at > seen);
  const newest = at && (!seen || at > seen) ? at : seen ?? null;
  return { badge: Math.max(0, Math.trunc(now.badge) || 0), seen: newest, toast: fresh && now.latest ? { id: now.latest.id, title: now.latest.title } : null };
}

/** A member page with its own bar at the bottom (an event page): the tab bar has no fade there, and the live toast
 *  shows under the top bar instead of over the event's buttons (review of D116). */
export const OWN_BAR = /\/app\/events\/[^/]+$/;
