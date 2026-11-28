"use client";

import clsx from "clsx";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { locales, localeMeta, type Locale } from "@/i18n/config";
import uiClient from "@/i18n/messages/ui-client.json";

export function SubmitButton({ children, className = "btn btn-primary", pendingText, confirm }: { children: ReactNode; className?: string; pendingText?: string; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
          {pendingText ?? children}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function LangSwitcher({ locale, light = false }: { locale: Locale; light?: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const go = (l: Locale) => {
    const parts = path.split("/");
    parts[1] = l;
    router.push(parts.join("/") + window.location.search);
  };
  return (
    <div className={clsx("flex items-center rounded-full border p-0.5 text-xs font-bold", light ? "border-white/20" : "border-line bg-white")}>
      {locales.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => go(l)}
          aria-label={localeMeta[l].label}
          aria-pressed={l === locale}
          className={clsx(
            "min-w-8 rounded-full px-2 py-1.5 transition",
            l === locale ? (light ? "bg-white text-navy" : "bg-navy text-white") : light ? "text-white/70 hover:text-white" : "text-ink-2 hover:text-navy",
          )}
        >
          {localeMeta[l].short}
        </button>
      ))}
    </div>
  );
}

const UI = uiClient as Record<Locale, { close: string; loading: string }>;
/** The locale of the current page from its first path segment (client components that have no dictionary passed in). */
function usePageLocale(): Locale {
  const seg = usePathname()?.split("/")[1];
  return (locales as readonly string[]).includes(seg ?? "") ? (seg as Locale) : "ar";
}

/** Native <dialog> wrapper with a trigger button. Named by its title, a 44 px close button named in the page's
    language, and the first field of its form takes the focus when it opens (review 16 Nov 2026, A11Y-07). */
export function Dialog({ trigger, triggerClass = "btn btn-primary", title, children, openInitially = false }: { trigger: ReactNode; triggerClass?: string; title: string; children: ReactNode; openInitially?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = UI[usePageLocale()].close;
  useEffect(() => {
    if (openInitially) openDialog(ref.current);
  }, [openInitially]);
  return (
    <>
      <button type="button" className={triggerClass} onClick={() => openDialog(ref.current)}>
        {trigger}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        className="m-auto w-[min(92vw,520px)] rounded-[var(--radius-card)] border border-line p-0 shadow-[var(--shadow-lift)] backdrop:bg-navy-ink/40 backdrop:backdrop-blur-sm"
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
      >
        <div className="p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={titleId} className="t-h2">{title}</h2>
            <button type="button" onClick={() => ref.current?.close()} className="-m-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-sky hover:text-ink" aria-label={close}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}

/** Opens a dialog and puts the focus in its first field, the caret after any text already there; a dialog without a
    field (a confirmation) keeps the browser's choice. */
function openDialog(d: HTMLDialogElement | null) {
  if (!d) return;
  if (!d.open) d.showModal();
  const field = d.querySelector<HTMLElement>("[data-autofocus], textarea:not([disabled]), input:not([type=hidden]):not([disabled]), select:not([disabled])");
  if (!field) return;
  field.focus();
  if (field instanceof HTMLTextAreaElement) field.setSelectionRange(field.value.length, field.value.length);
}

/** An action behind a confirmation dialog (docs/plans/M2.md section 7; moved here from components/admin in the review
    of 16 Nov 2026, CON-05, so member actions that cannot be undone ask first too). `fields` become hidden inputs. */
export function ConfirmButton({ action, fields, label, title, body, cancel, icon, confirmLabel, triggerClass = "btn btn-ghost btn-sm max-lg:h-11", confirmClass = "btn btn-primary" }: {
  action: (f: FormData) => Promise<void>; fields: Record<string, string | number>; label: string; title: string; body: string; cancel: string;
  icon?: ReactNode; triggerClass?: string; confirmClass?: string; confirmLabel?: string;
}) {
  return (
    <Dialog trigger={<>{icon}{label}</>} triggerClass={triggerClass} title={title}>
      <p className="mb-5 text-[14px] leading-6 text-ink-2">{body}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <form action={action}>
          {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <SubmitButton className={confirmClass}>{confirmLabel ?? label}</SubmitButton>
        </form>
        {/* A native method="dialog" form closes the surrounding <dialog> without a request */}
        <form method="dialog"><button className="btn btn-outline">{cancel}</button></form>
      </div>
    </Dialog>
  );
}


export function MobileMenu({ children, light = false }: { children: ReactNode; light?: boolean }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // Close on navigation (React's "adjust state when a value changes" pattern; an effect here fails react-hooks/set-state-in-effect)
  const [menuPath, setMenuPath] = useState(path);
  if (menuPath !== path) {
    setMenuPath(path);
    setOpen(false);
  }
  return (
    <div className="lg:hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="menu" className={clsx("rounded-full p-2", light ? "text-white hover:bg-white/10" : "text-navy hover:bg-navy/5")}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">{open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
      </button>
      {open && <div className="absolute inset-x-0 top-full z-50 border-b border-line bg-white px-4 pb-5 pt-2 shadow-[var(--shadow-lift)]">{children}</div>}
    </div>
  );
}

export function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="btn btn-outline btn-sm" onClick={() => navigator.clipboard.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1600); })}>
      {ok ? done : label}
    </button>
  );
}

/** Full-width language choice with the language names (used in Account and the public footer). */
export function LanguageSeg({ locale, dark = false }: { locale: Locale; dark?: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const names: Record<Locale, string> = { ar: "العربية", en: "English", he: "עברית" };
  return (
    <div className={clsx("flex gap-1 rounded-[14px] p-1", dark ? "bg-white/10" : "bg-haze")} role="radiogroup" data-testid="language-switcher">
      {locales.map((l) => (
        <button key={l} type="button" role="radio" aria-checked={l === locale} lang={l}
          onClick={() => { const p = path.split("/"); p[1] = l; router.push(p.join("/") + window.location.search); }}
          className={clsx("h-11 flex-1 rounded-[10px] px-3 text-[14px] transition-colors",
            l === locale ? (dark ? "bg-white font-bold text-navy" : "bg-white font-bold text-navy shadow-[0_1px_2px_rgb(6_42_64/0.08)]") : dark ? "text-white/75 hover:text-white" : "text-ink-2")}>
          {names[l]}
        </button>
      ))}
    </div>
  );
}

/** Compact language switch for the public header (product decision 10 Nov 2026, replaces CL-4 on the public site):
    only the current language's letter shows; a tap opens the other two beside it. The member area keeps its
    language rows on the account page. */
const LETTER: Record<Locale, string> = { ar: "ع", en: "A", he: "ע" };
export function LanguageMini({ locale, className }: { locale: Locale; className?: string }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const go = (l: Locale) => { setOpen(false); const p = path.split("/"); p[1] = l; router.push(p.join("/") + window.location.search); };
  return (
    <div ref={ref} className={clsx("flex shrink-0 items-center gap-0.5 rounded-full", open && "bg-haze", className)} data-testid="language-mini">
      <button type="button" lang={locale} aria-label={localeMeta[locale].label} aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className={clsx("grid h-11 w-11 place-items-center rounded-full text-[16px] font-bold leading-none transition-colors", open ? "bg-navy text-white" : "text-navy hover:bg-haze")}>
        {LETTER[locale]}
      </button>
      {open && locales.filter((l) => l !== locale).map((l) => (
        <button key={l} type="button" lang={l} aria-label={localeMeta[l].label} onClick={() => go(l)}
          className="grid h-11 w-11 place-items-center rounded-full text-[16px] font-bold leading-none text-ink-2 transition-colors hover:bg-white hover:text-navy">
          {LETTER[l]}
        </button>
      ))}
    </div>
  );
}
