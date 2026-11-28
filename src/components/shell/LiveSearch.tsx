"use client";

import { ChevronDown, Loader2, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/** Characters before a search starts by itself (Mostafa, 15 Nov 2026: "after 3 characters it starts searching
    automatically, without clicking search or Enter"). Fewer letters wait for Enter; an emptied field shows all again. */
export const LIVE_SEARCH_MIN = 3;
const WAIT_MS = 350;

/**
 * The search field of a list page. Typing searches by itself: 350 ms after the last key, from the third character,
 * the page's results are replaced in place (the field keeps the focus and the caret; nothing reloads). Enter searches
 * at once, with any length. Without script it is an ordinary GET form.
 * `hidden`: the other query values the page keeps (the chosen filters). `clear`: the label of the X button.
 */
export function LiveSearch({ name = "q", defaultValue = "", placeholder, hidden, clear }: {
  name?: string; defaultValue?: string; placeholder: string; hidden?: Record<string, string>; clear: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(defaultValue);
  const [pending, start] = useTransition();
  const last = useRef(defaultValue.trim());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const keep = JSON.stringify(hidden ?? {});

  const go = (raw: string) => {
    const q = raw.trim().slice(0, 100);
    if (q === last.current) return;
    last.current = q;
    const p = new URLSearchParams(JSON.parse(keep) as Record<string, string>);
    if (q) p.set(name, q);
    const s = p.toString();
    start(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // The address changed without this field (the browser's Back, a link with another search): show its search.
  // The field's own searches arrive here too, with the value it already holds, and change nothing.
  // Never while the member is typing in it: an answer to an earlier search must not undo newer letters.
  useEffect(() => {
    if (defaultValue.trim() === last.current || document.activeElement === field.current) return;
    last.current = defaultValue.trim();
    setValue(defaultValue);
  }, [defaultValue]);

  const onChange = (v: string) => {
    setValue(v);
    if (timer.current) clearTimeout(timer.current);
    const n = v.trim().length;
    if (n >= LIVE_SEARCH_MIN || n === 0) timer.current = setTimeout(() => go(v), WAIT_MS);
  };

  return (
    <form className="mb-3" role="search" data-testid="live-search"
      onSubmit={(e) => { e.preventDefault(); if (timer.current) clearTimeout(timer.current); go(value); }}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="relative block">
        {pending
          ? <Loader2 className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-navy" aria-hidden data-testid="search-busy" />
          : <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mist" aria-hidden />}
        <input ref={field} name={name} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
          className="search pe-11" enterKeyHint="search" autoComplete="off" />
        {value && (
          <button type="button" aria-label={clear} onClick={() => onChange("")}
            className="tap absolute end-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-ink-2 hover:bg-white">
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
      </label>
    </form>
  );
}

/**
 * A filter with many values, as a pill that opens the device's own list. Choosing a value applies it at once. Each
 * option carries the address of the page with that value; the page builds them, so every other filter is kept.
 * The first option is "all" (its value is empty). Not the `.chip` class: its 44 px touch layer would sit on top of
 * the list and swallow the tap; the select itself is 44 px high inside the 36 px pill.
 */
export function FilterSelect({ label, value, options, testid }: {
  label: string; value: string; options: { value: string; label: string; href: string }[]; testid?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const on = value !== "";
  return (
    <span className={`relative inline-flex h-9 min-w-0 flex-1 items-center rounded-full border text-[14px] sm:max-w-[15rem] sm:flex-none ${on ? "border-navy bg-mint-soft font-bold text-navy" : "border-line bg-white text-ink-2"} ${pending ? "opacity-70" : ""}`}>
      <select value={value} aria-label={label} data-testid={testid}
        onChange={(e) => { const o = options.find((x) => x.value === e.target.value); if (o) start(() => router.push(o.href, { scroll: false })); }}
        className="-my-1 h-11 w-full min-w-0 cursor-pointer appearance-none truncate rounded-full bg-transparent ps-3.5 pe-8 text-inherit focus:outline-none focus-visible:ring-2 focus-visible:ring-navy">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden />
    </span>
  );
}
