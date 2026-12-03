/* D116 (UI-25): three kinds of vibration on Android (iPhones do not let a website vibrate; there the visual answer is
   the whole answer). The tick on every press stays in components/ui/Haptics.tsx. All of it is off under "reduce
   motion", and a browser that refuses simply has none. */
export const HAPTIC = {
  tick: 8,
  read: 60, // the door scanner read a ticket
  success: [12, 60, 24],
  error: [40, 60, 40],
} as const;
export type HapticKind = keyof typeof HAPTIC;

export function buzz(kind: HapticKind): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  const p = HAPTIC[kind];
  try { return navigator.vibrate(typeof p === "number" ? p : [...p]); } catch { return false; }
}
