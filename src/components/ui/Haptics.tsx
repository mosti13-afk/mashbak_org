"use client";

import { useEffect } from "react";
import { buzz } from "@/lib/haptics";

// What counts as pressed: buttons, the bottom bar tabs and round icon links (.tap), list rows, switcher tabs and
// cards that are one link. The press animation for the same things is in globals.css.
const PRESSABLE = ".btn, .tap, a.row, button.row, .seg > a, .seg > button, .card-link";

/** A short tick when something is pressed (Mostafa, 14 Nov 2026). `navigator.vibrate` exists on Android browsers
    only: iPhones do not let a website vibrate, and there the press animation is the whole answer. On `click`, not on
    touch start, so a finger that starts a scroll on a button does not buzz. Off under "reduce motion". */
export function Haptics() {
  useEffect(() => {
    if (typeof navigator.vibrate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest(PRESSABLE) : null;
      if (!el || el.matches(":disabled, [aria-disabled='true']")) return;
      buzz("tick");
    };
    document.addEventListener("click", tick, { passive: true });
    return () => document.removeEventListener("click", tick);
  }, []);
  return null;
}

/** D116 (UI-25): one vibration when it appears, for a moment that finished (a request sent, a seat booked). */
export function Buzz({ kind }: { kind: "success" | "error" }) {
  useEffect(() => { buzz(kind); }, [kind]);
  return null;
}
