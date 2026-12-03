"use client";

import clsx from "clsx";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

// Ported from H/06-source-code/src/components/forms/Combobox.tsx. Added: keyboard use (combobox + listbox with
// aria-activedescendant: arrows, Home, End, Enter, Escape), label association and 48 px targets.

export type Opt = { value: string; label: string };

const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim();

/** Searchable select (Arabic-friendly search). With `allowAdd`, unknown values can be typed in; they're
 * saved as suggestions that an admin approves before they appear for everyone (bug report #7). */
export function Combobox({ name, options, placeholder, required, allowAdd, defaultValue, searchPh, empty, addLabel, labelledBy, onPick }: {
  name: string; options: Opt[]; placeholder: string; required?: boolean; allowAdd?: boolean; defaultValue?: string;
  searchPh: string; empty: string; addLabel: string; labelledBy?: string; onPick?: (v: string) => void;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [val, setVal] = useState(defaultValue ?? "");
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const proxy = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const list = useMemo(() => options.filter((o) => !q || norm(o.label).includes(norm(q)) || norm(o.value).includes(norm(q))), [options, q]);
  const typed = q.trim();
  const canAdd = !!allowAdd && !!typed && !options.some((o) => norm(o.label) === norm(typed));
  // Rows: the filtered options, then "add" when allowed
  const rows = canAdd ? [...list.map((o) => o.value), typed] : list.map((o) => o.value);
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;
  const pick = (v: string) => {
    setVal(v);
    setOpen(false);
    setQ("");
    onPick?.(v);
    // D116: tell the form the required field changed (React sets the proxy's value, which fires no event of its own),
    // so a message under it goes away once a value is picked
    requestAnimationFrame(() => proxy.current?.dispatchEvent(new Event("input", { bubbles: true })));
    trigger.current?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(rows.length - 1); }
    else if (e.key === "Enter") { e.preventDefault(); const v = rows[active]; if (v !== undefined) pick(v); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); setQ(""); trigger.current?.focus(); }
  };
  const optId = (i: number) => `${id}-opt-${i}`;
  return (
    // data-field (D116): a form that shows its own field messages puts this field's message under the whole box
    <div ref={box} className="relative" data-field>
      <input type="hidden" name={name} value={val} />
      {required && <input ref={proxy} tabIndex={-1} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-12 w-full opacity-0" required value={val} onChange={() => {}} onFocus={() => trigger.current?.focus()} />}
      <button ref={trigger} type="button" onClick={() => { setOpen((o) => !o); setActive(0); }} aria-haspopup="listbox" aria-expanded={open} aria-labelledby={labelledBy ? `${labelledBy} ${id}-value` : undefined}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); setActive(0); } }}
        className="input flex h-12 items-center justify-between gap-2 text-start">
        <span id={`${id}-value`} className={clsx("min-w-0 truncate", !val && "text-mist")} dir="auto">{val ? labelOf(val) : placeholder}</span>
        <ChevronDown className={clsx("h-4 w-4 shrink-0 text-mist transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 rounded-xl border border-line bg-white p-2 shadow-[0_20px_40px_-20px_rgba(11,72,109,0.4)]">
          <label className="relative block">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" />
            <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey} placeholder={searchPh}
              role="combobox" aria-expanded aria-controls={listId} aria-autocomplete="list" aria-activedescendant={rows.length ? optId(active) : undefined}
              aria-label={searchPh} className="input h-12 ps-9" />
          </label>
          <ul id={listId} className="mt-1 max-h-60 overflow-y-auto overscroll-contain" role="listbox" aria-labelledby={labelledBy}>
            {list.map((o, i) => (
              <li key={o.value} id={optId(i)} role="option" aria-selected={val === o.value} onClick={() => pick(o.value)} onPointerMove={() => setActive(i)}
                className={clsx("flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-[16px]", active === i && "bg-sky")}>
                <span className="min-w-0 break-words" dir="auto">{o.label}</span>{val === o.value && <Check className="h-4 w-4 shrink-0 text-green-deep" />}
              </li>
            ))}
            {canAdd ? (
              <li id={optId(list.length)} role="option" aria-selected={false} onClick={() => pick(typed)} onPointerMove={() => setActive(list.length)}
                className={clsx("flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-start text-[16px] font-bold text-navy", active === list.length && "bg-sky")}>
                <Plus className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{addLabel}: <span dir="auto">{typed}</span></span>
              </li>
            ) : !list.length ? <li className="px-3 py-2 text-sm text-mist">{empty}</li> : null}
          </ul>
        </div>
      )}
    </div>
  );
}

const PRIORITY = [["972", "Israel · إسرائيل"], ["970", "Palestine · فلسطين"], ["962", "Jordan · الأردن"]];
const OTHERS = [["20", "Egypt"], ["971", "UAE"], ["966", "Saudi Arabia"], ["974", "Qatar"], ["965", "Kuwait"], ["973", "Bahrain"], ["968", "Oman"], ["961", "Lebanon"], ["49", "Germany"], ["44", "United Kingdom"], ["1", "USA / Canada"], ["33", "France"], ["31", "Netherlands"], ["90", "Türkiye"]];

/** Phone with country code; +972 and +970 first, codes shown left-to-right (bug report #6). */
export function PhoneInput({ id, name, placeholder, required, defaultValue, codeLabel }: { id?: string; name: string; placeholder: string; required?: boolean; defaultValue?: string; codeLabel: string }) {
  const [code, setCode] = useState("972");
  const [num, setNum] = useState(defaultValue ?? "");
  const full = num ? `+${code}${num.replace(/\D/g, "").replace(/^0/, "")}` : "";
  return (
    <div className="flex gap-2" dir="ltr" data-field>
      <input type="hidden" name={name} value={full} />
      <select value={code} onChange={(e) => setCode(e.target.value)} className="select w-28 shrink-0" aria-label={codeLabel}>
        {[...PRIORITY, ...OTHERS].map(([c, n]) => <option key={c + n} value={c}>+{c} {n.split(" · ")[0]}</option>)}
      </select>
      <input id={id} type="tel" inputMode="tel" required={required} value={num} onChange={(e) => setNum(e.target.value)} placeholder={placeholder}
        pattern="[0-9 \(\)\-]{7,16}" maxLength={16} className="input min-w-0" autoComplete="tel-national" />
    </div>
  );
}
