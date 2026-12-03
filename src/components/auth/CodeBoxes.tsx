"use client";

import { useEffect, useState } from "react";

/* D116 (UI-02): the six-digit sign-in code drawn as six boxes. There is still ONE real input over the boxes (transparent),
   so a pasted code fills all six, the phone's code suggestion (autocomplete one-time-code) works, and a screen reader
   hears one field with its label. Arabic-Indic digits are accepted as before (the server normalises them). */
export function CodeBoxes({ label }: { label: string }) {
  const [v, setV] = useState("");
  const [focus, setFocus] = useState(false);
  const digits = [...v.slice(0, 6)];
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className="relative block" dir="ltr">
        <span aria-hidden className="grid grid-cols-6 gap-2">
          {Array.from({ length: 6 }, (_, k) => {
            const on = focus && (k === Math.min(digits.length, 5));
            return (
              <span key={k} className={`grid h-14 place-items-center rounded-xl border bg-white text-[28px] font-bold text-ink transition-colors ${on ? "border-navy ring-4 ring-mint/25 forced-colors:outline forced-colors:outline-2" : "border-line"}`}>
                {digits[k] ?? ""}
              </span>
            );
          })}
        </span>
        <input name="code" required autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9٠-٩۰-۹]{6}" maxLength={6}
          value={v} onChange={(e) => setV(e.target.value.replace(/[^0-9٠-٩۰-۹]/g, "").slice(0, 6))}
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          data-testid="login-code"
          // the focus shows on the box being typed into (the page-wide focus outline would frame all six at once)
          style={{ outline: "none" }}
          className="absolute inset-0 h-full w-full cursor-text rounded-xl bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent" />
      </span>
    </label>
  );
}

/* D116 (UI-02): "send a new code" waits 45 seconds after a code was sent, with the time left on the button. The server's
   own limits stay as they are; this only stops a second tap before the first code had a chance to arrive. */
export function ResendAfter({ label, waiting }: { label: string; waiting: string }) {
  const [left, setLeft] = useState(45);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const t = `0:${String(Math.max(left, 0)).padStart(2, "0")}`;
  return (
    <>
      <button disabled={left > 0} className="h-11 font-bold text-navy disabled:font-normal disabled:text-ink-2" data-testid="login-resend">
        {left > 0 ? <span>{waiting.split("{t}")[0]}<span dir="ltr">{t}</span>{waiting.split("{t}")[1] ?? ""}</span> : label}
      </button>
    </>
  );
}
