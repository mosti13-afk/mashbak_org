// The app tour (PLAN D91): which places it shows, in order, and where its card sits next to the highlighted place.
// Pure, so the placement is unit-tested (tests/unit/tour.test.ts).

/** Steps in order; `welcome` and `done` have no place to point at. The others match a `data-tour` attribute in the
 *  app navigation (components/shell/AppNav.tsx), present on phones (bottom bar, top bar) and desktops (sidebar). */
export const TOUR_STEPS = ["welcome", "home", "members", "mashbakni", "events", "jobs", "activity", "account", "done"] as const;
export type TourStep = (typeof TOUR_STEPS)[number];
export const TOUR_PLACES = TOUR_STEPS.filter((s) => s !== "welcome" && s !== "done");

export interface Box { left: number; top: number; width: number; height: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/**
 * Where the card goes. No place: centred. A narrow place on a wide screen (the desktop sidebar): beside it, on the side
 * with more room. Otherwise below the place when the card fits there, else above it (the phone's bottom bar), and
 * centred on the place horizontally; always kept `margin` inside the viewport.
 */
export function placeCard(place: Box | null, vw: number, vh: number, cw: number, ch: number, gap = 14, margin = 16): { left: number; top: number } {
  if (!place) return { left: clamp((vw - cw) / 2, margin, vw - margin - cw), top: clamp((vh - ch) / 2, margin, vh - margin - ch) };
  const right = place.left + place.width;
  const bottom = place.top + place.height;
  const roomStart = place.left - gap - margin;
  const roomEnd = vw - right - gap - margin;
  if (vw >= 1024 && place.width <= vw / 3 && Math.max(roomStart, roomEnd) >= cw) {
    const left = roomEnd >= roomStart ? right + gap : place.left - gap - cw;
    return { left, top: clamp(place.top + place.height / 2 - ch / 2, margin, vh - margin - ch) };
  }
  const left = clamp(place.left + place.width / 2 - cw / 2, margin, vw - margin - cw);
  if (bottom + gap + ch <= vh - margin) return { left, top: bottom + gap };
  if (place.top - gap - ch >= margin) return { left, top: place.top - gap - ch };
  return { left, top: clamp(vh - margin - ch, margin, vh - margin - ch) };
}
