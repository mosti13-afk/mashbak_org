"use client";

import clsx from "clsx";
import { useState, type TextareaHTMLAttributes } from "react";

/** A textarea with a live character counter (Western digits, LTR). Controlled when value and onValue are given. */
export function CountedTextarea({ min, max, value, onValue, className, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "minLength" | "maxLength"> & {
  min: number; max: number; value?: string; onValue?: (v: string) => void;
}) {
  const [own, setOwn] = useState(String(rest.defaultValue ?? ""));
  const text = value ?? own;
  const n = text.trim().length;
  const { defaultValue, ...props } = rest;
  void defaultValue;
  return (
    <span className="block">
      <textarea {...props} minLength={min} maxLength={max} value={text} className={className ?? "textarea"}
        onChange={(e) => (onValue ? onValue(e.target.value) : setOwn(e.target.value))} />
      <span className={clsx("mt-1 flex justify-end text-[12px]", n > 0 && n < min ? "text-danger-deep" : "text-ink-2")} aria-hidden>
        <span dir="ltr">{n}/{max}</span>
      </span>
    </span>
  );
}
