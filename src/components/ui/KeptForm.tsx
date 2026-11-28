"use client";

import { useEffect, useRef, type ComponentProps } from "react";

// A form that keeps what the member typed when the server sends the page back with an error (review 16 Nov 2026,
// BUG-04: a profile saved with one wrong phone number came back with the new bio and headline gone). On submit the
// named fields go to sessionStorage. React resets a form once its action's answer arrives; after that reset the copy
// is put back when the page says `restore` (it saw ?error=), on every error in a row, and removed otherwise. A form
// that opens without an error removes every kept copy, of any form, so nothing typed earlier on this device (by
// another member, before a sign-out) is ever filled in or left behind. Files, hidden fields and passwords are never
// kept.

const PREFIX = "mbk-form-";
type Saved = Record<string, string | string[] | boolean>;

/** Sets a field's value so React sees it too (controlled fields such as the counted text areas). */
function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, v);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

function collect(form: HTMLFormElement): Saved {
  const out: Saved = {};
  for (const el of Array.from(form.elements)) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) || !el.name) continue;
    if (el instanceof HTMLInputElement && ["hidden", "file", "password", "submit", "button"].includes(el.type)) continue;
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      const group = form.querySelectorAll(`input[name="${CSS.escape(el.name)}"]`);
      if (group.length > 1) {
        if (!Array.isArray(out[el.name])) out[el.name] = [];
        if (el.checked) (out[el.name] as string[]).push(el.value);
      } else out[el.name] = el.checked;
      continue;
    }
    out[el.name] = el.value;
  }
  return out;
}

function apply(form: HTMLFormElement, saved: Saved) {
  for (const [name, v] of Object.entries(saved)) {
    const els = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${CSS.escape(name)}"]`);
    els.forEach((el) => {
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        const want = Array.isArray(v) ? v.includes(el.value) : v === true;
        // A click, not .checked: React's controlled choices (the referral box) follow the click event
        if (el.checked !== want && (want || el.type === "checkbox")) el.click();
      } else if (typeof v === "string") setValue(el, v);
    });
  }
}

export function KeptForm({ keep, restore, onSubmit, ...props }: ComponentProps<"form"> & { keep: string; restore: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  const restoreNow = useRef(restore);
  useEffect(() => { restoreNow.current = restore; });
  useEffect(() => {
    const form = ref.current;
    const key = PREFIX + keep;
    const putBack = () => {
      try {
        const raw = sessionStorage.getItem(key);
        if (restoreNow.current && raw && ref.current) apply(ref.current, JSON.parse(raw) as Saved);
        else sessionStorage.removeItem(key);
      } catch { /* storage unavailable or not JSON: the form keeps the stored values */ }
    };
    try {
      if (restoreNow.current) putBack();
      else for (const k of Object.keys(sessionStorage)) if (k.startsWith(PREFIX)) sessionStorage.removeItem(k);
    } catch { /* storage unavailable */ }
    // After React's reset of the form (each answer to its action): put the copy back on an error, or drop it
    const onReset = () => { setTimeout(putBack, 0); };
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  }, [keep]);
  return (
    <form ref={ref} {...props}
      onSubmit={(e) => {
        try { sessionStorage.setItem(PREFIX + keep, JSON.stringify(collect(e.currentTarget))); } catch { /* storage unavailable */ }
        onSubmit?.(e);
      }} />
  );
}

/** On the sign-in page (where signing out lands): drops every kept form copy, so the next member on this device
 *  finds nothing typed by the last one. Renders nothing. */
export function ForgetKeptForms() {
  useEffect(() => {
    try { for (const k of Object.keys(sessionStorage)) if (k.startsWith(PREFIX)) sessionStorage.removeItem(k); } catch { /* storage unavailable */ }
  }, []);
  return null;
}
