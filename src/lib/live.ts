// Live notifications (PLAN D112, Mostafa 2 Dec 2026: "Live notifications go"): while the member area is open, the bell
// follows the server once a minute, and a new notification shows as a small toast. Pure rules, shared by the route
// (the payload) and the shell (what to do with it).

/** How often an open, visible tab asks */
export const LIVE_EVERY_MS = 60_000;
/** How long the toast stays */
export const LIVE_TOAST_MS = 8_000;

export type LivePayload = { badge: number; latest: { id: string; title: string } | null };
export type LiveStep = { badge: number; latestId: string | null; toast: { id: string; title: string } | null };

/**
 * What one answer from the server means. `known` is the newest unread notification seen so far: undefined before the
 * first answer, which only sets the baseline (a member who opens the app with unread notifications gets the bell, not a
 * toast for something that arrived yesterday). After that a different newest notification is new, and shows once.
 */
export function nextLive(known: string | null | undefined, now: LivePayload): LiveStep {
  const latestId = now.latest?.id ?? null;
  const fresh = known !== undefined && !!now.latest && latestId !== known;
  return { badge: Math.max(0, Math.trunc(now.badge) || 0), latestId, toast: fresh ? now.latest : null };
}
