"use client";

import { useEffect } from "react";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const isField = (t: unknown): t is Field => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
/** Holds the words this helper set on a field, so it never clears a message a form set for itself. */
const MARK = "fieldMessage";

/**
 * A required field left empty, or an email that is not one, is answered in the page's language (audit 22 Nov 2026, U1:
 * the browser answers in its own language, so the Arabic join form said "Please fill out this field." on an English
 * phone). The browser still does the checking and shows its own bubble; only the words change. Every other kind of
 * mistake keeps the browser's words, and a field that carries its own message (the LinkedIn address, the event times)
 * is left alone.
 *
 * A message set here makes the field invalid until it is cleared, so it is cleared as soon as anything in the form
 * changes, and again just before the browser checks the form (a click or Enter inside it): a field filled by code,
 * with no typing, is then judged afresh.
 */
export function FieldMessages({ required, email }: { required: string; email: string }) {
  useEffect(() => {
    // Only while the field still says the words set here: a form that has since set its own message keeps it
    const clear = (el: Field) => {
      const words = el.dataset[MARK];
      if (!words) return;
      if (el.validationMessage === words) el.setCustomValidity("");
      delete el.dataset[MARK];
    };
    const clearAround = (t: EventTarget | null) => {
      if (!(t instanceof Element)) return;
      const control = t.closest("button, input, select, textarea");
      const form = (control && "form" in control ? (control as HTMLButtonElement).form : null) ?? t.closest("form");
      if (form) { for (const el of form.elements) if (isField(el)) clear(el); }
      else if (isField(t)) clear(t);
    };
    const onInvalid = (e: Event) => {
      const el = e.target;
      if (!isField(el)) return;
      clear(el); // judge the field itself, not a message left from the last time
      const v = el.validity;
      if (v.customError) return; // the form's own message
      const words = v.valueMissing ? required : v.typeMismatch && el.type === "email" ? email : "";
      if (!words) return;
      el.setCustomValidity(words);
      el.dataset[MARK] = words;
    };
    const onChange = (e: Event) => clearAround(e.target);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter") clearAround(e.target); };
    document.addEventListener("invalid", onInvalid, true); // "invalid" does not bubble
    document.addEventListener("input", onChange, true);
    document.addEventListener("change", onChange, true);
    document.addEventListener("click", onChange, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onChange, true);
      document.removeEventListener("change", onChange, true);
      document.removeEventListener("click", onChange, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [required, email]);
  return null;
}
