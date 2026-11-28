"use client";

import { useEffect, useRef } from "react";

/**
 * The two time rules of the event form, checked in the browser with the server's own sentences (audit 22 Nov 2026,
 * AD1), so a form with the end before the start, or with registration closing after the start, is not sent at all.
 * The rules are EventSchema's (lib/schemas/admin-ops.ts), which still decides. What was typed is kept across a save
 * the server refuses by KeptForm, around the same form.
 */
export function EventFormGuard({ beforeStart, afterStart }: { beforeStart: string; afterStart: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const at = (name: string) => { const el = form.elements.namedItem(name); return el instanceof HTMLInputElement ? el : null; };
    const starts = at("starts_at"), ends = at("ends_at"), regEnds = at("registration_ends_at");
    if (!starts) return;
    // datetime-local values ("2027-01-15T09:00") compare as text; an empty field is left to `required` and the server
    const check = () => {
      ends?.setCustomValidity(ends.value && starts.value && ends.value < starts.value ? beforeStart : "");
      regEnds?.setCustomValidity(regEnds.value && starts.value && regEnds.value > starts.value ? afterStart : "");
    };
    // After React's reset of the form and KeptForm's refill of it (both on the same tick or the next)
    const afterReset = () => { setTimeout(check, 50); };
    check();
    form.addEventListener("input", check);
    form.addEventListener("change", check);
    form.addEventListener("reset", afterReset);
    return () => {
      form.removeEventListener("input", check);
      form.removeEventListener("change", check);
      form.removeEventListener("reset", afterReset);
    };
  }, [beforeStart, afterStart]);
  return <span ref={ref} hidden />;
}
