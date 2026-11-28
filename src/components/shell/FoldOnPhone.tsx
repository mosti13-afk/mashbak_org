"use client";

import clsx from "clsx";
import { SlidersHorizontal } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/** Content that a phone opens with one button (review 16 Nov 2026, UX-11: the Members page had eight blocks above the
    first member); from sm it is always shown and the button is gone. Open from the start while one of its filters is on. */
export function FoldOnPhone({ label, open: initial, children }: { label: string; open: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} data-testid="filters-fold"
        className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-[14px] font-bold text-navy sm:hidden">
        <SlidersHorizontal className="h-4 w-4" aria-hidden />{label}
      </button>
      <div id={id} className={clsx(!open && "max-sm:hidden")}>{children}</div>
    </>
  );
}
