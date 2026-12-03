"use client";

import clsx from "clsx";
import { SlidersHorizontal } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/** Content that a phone opens with one button (review 16 Nov 2026, UX-11: the Members page had eight blocks above the
    first member); from sm it is always shown and the button is gone. Open from the start while one of its filters is on. */
// D116 (UI-11): `everywhere` folds at every width (the Jobs filters took three rows on a wide screen), and `count`
// shows how many of the folded filters are on, next to the label.
export function FoldOnPhone({ label, open: initial, children, everywhere, count = 0 }: { label: string; open: boolean; children: ReactNode; everywhere?: boolean; count?: number }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} data-testid="filters-fold"
        className={clsx("mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-[14px] font-bold text-navy", !everywhere && "sm:hidden")}>
        <SlidersHorizontal className="h-4 w-4" aria-hidden />{label}
        {count > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-navy px-1.5 text-[12px] leading-none text-white" data-testid="filters-count">{count}</span>}
      </button>
      <div id={id} className={clsx(!open && (everywhere ? "hidden" : "max-sm:hidden"))}>{children}</div>
    </>
  );
}
