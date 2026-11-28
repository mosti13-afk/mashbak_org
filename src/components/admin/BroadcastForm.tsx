"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { SubmitButton } from "@/components/ui/client";
import { CountedTextarea } from "@/components/ui/CountedTextarea";
import type { AdminDict } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { sendBroadcast } from "@/server/actions/broadcast";

/* Admin broadcast card (D3 broadcast part, D8; docs/plans/M4.md decision 11, task A1.4), ported from the reference
   admin/notifications/page.tsx form. "Send" checks the fields, then a confirmation dialog names the audience; its
   "Send" button submits the same form (the dialog sits inside the form). Single column below lg.
   Review A1: a disabled hidden submit button comes first, so Enter in a field (implicit submission) never reaches the
   dialog's button, and onSubmit refuses any submit while the dialog is closed. A2/A3: the form carries a nonce made per
   mount; when a submit finishes (pending goes back to false, also after the same-route redirect) the dialog closes and
   a fresh nonce is made, while a double click inside one submit reuses the nonce and the server dedupes it. */

/** crypto.randomUUID needs a secure context; fall back to getRandomValues (v4 layout) elsewhere. */
function newNonce(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Calls onDone when the form's submit finishes. */
function OnSubmitted({ onDone }: { onDone: () => void }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending) onDone();
    was.current = pending;
  }, [pending, onDone]);
  return null;
}

export function BroadcastForm({ locale, L, cancel, close, audiences, nonce: firstNonce }: {
  locale: Locale; L: AdminDict["notifications"]; cancel: string; close: string; audiences: { value: string; label: string }[];
  /** Made by the page on the server for this render. */
  nonce: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [audience, setAudience] = useState(audiences[0]?.label ?? "");
  const [nonce, setNonce] = useState(firstNonce);
  const done = useCallback(() => {
    dialog.current?.close();
    setNonce(newNonce());
  }, []);
  const open = () => {
    const f = form.current;
    if (!f || !f.reportValidity()) return;
    const sel = f.elements.namedItem("audience") as HTMLSelectElement | null;
    setAudience(sel?.selectedOptions[0]?.text ?? "");
    dialog.current?.showModal();
  };
  return (
    <form ref={form} action={sendBroadcast} id="broadcast" className="card scroll-mt-24 space-y-3 p-5" aria-labelledby="broadcast-title"
      onSubmit={(e) => { if (!dialog.current?.open) e.preventDefault(); }}>
      <button type="submit" disabled hidden aria-hidden tabIndex={-1} />
      <OnSubmitted onDone={done} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="nonce" value={nonce} />
      <h2 id="broadcast-title" className="font-bold">{L.broadcast}</h2>
      <label className="block"><span className="label">{L.bTitle}</span>
        <input name="title" required minLength={2} maxLength={140} className="input" dir="auto" autoComplete="off" /></label>
      <label className="block"><span className="label">{L.bMsg}</span>
        <CountedTextarea name="message" required min={2} max={3000} rows={4} dir="auto" /></label>
      <div className="grid gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <label className="block"><span className="label">{L.audience}</span>
          <select name="audience" className="select">
            {audiences.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>
        <label className="block"><span className="label">{L.bLink}</span>
          <input name="link" maxLength={200} className="input" dir="ltr" inputMode="url" autoCapitalize="none" autoComplete="off" placeholder="/app/events" /></label>
      </div>
      <p className="text-xs text-ink-2">{L.inapp}</p>
      <div className="flex flex-wrap gap-x-5">
        {(["email", "whatsapp"] as const).map((n) => (
          <label key={n} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink">
            <input type="checkbox" name={n} className="h-5 w-5 shrink-0 accent-navy" />{n === "email" ? L.alsoEmail : L.alsoWa}
          </label>
        ))}
      </div>
      <button type="button" onClick={open} className="btn btn-primary max-lg:w-full">{L.sendB}</button>

      <dialog ref={dialog} aria-labelledby="broadcast-confirm"
        className="m-auto w-[min(92vw,520px)] rounded-[var(--radius-card)] border border-line p-0 shadow-[var(--shadow-lift)] backdrop:bg-navy-ink/40 backdrop:backdrop-blur-sm"
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
        <div className="p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id="broadcast-confirm" className="h-display text-xl">{L.confirmTitle}</h2>
            <button type="button" onClick={() => dialog.current?.close()} className="-m-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-sky hover:text-ink" aria-label={close}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <p className="mb-5 break-words text-sm text-ink-2" data-testid="broadcast-confirm-body">{L.confirmBody.replace("{audience}", () => audience) /* replacer: a "$" in a sector name stays literal */}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <SubmitButton className="btn btn-primary">{L.sendB}</SubmitButton>
            <button type="button" onClick={() => dialog.current?.close()} className="btn btn-outline">{cancel}</button>
          </div>
        </div>
      </dialog>
    </form>
  );
}
