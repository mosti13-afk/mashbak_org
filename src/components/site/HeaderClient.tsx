"use client";

import clsx from "clsx";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Sticky header shadow on scroll, active link, and the mobile menu sheet. */
export function SiteNav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="hidden items-center gap-1 md:flex">
      {links.map((l) => {
        const on = path === l.href || path.startsWith(`${l.href}/`);
        return <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}
          className={clsx("rounded-full px-3.5 py-2 text-[16px] transition-colors", on ? "bg-mint-soft font-bold text-navy" : "text-ink-2 hover:text-navy")}>{l.label}</Link>;
      })}
    </nav>
  );
}

export function HeaderShell({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return <header className={clsx("sticky top-0 z-40 bg-white/95 backdrop-blur transition-shadow", scrolled && "shadow-[0_1px_0_#e3e9ee]")}>{children}</header>;
}

export function MobileMenu({ links, join, login, menuLabel, closeLabel }: { links: { href: string; label: string }[]; join: { href: string; label: string }; login: { href: string; label: string }; menuLabel: string; closeLabel: string }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // Close on navigation (React's "adjust state when a value changes" pattern; an effect here fails react-hooks/set-state-in-effect)
  const [menuPath, setMenuPath] = useState(path);
  if (menuPath !== path) {
    setMenuPath(path);
    setOpen(false);
  }
  const trigger = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  // While open: lock the page behind, make it inert (Tab stays in the sheet, A11Y-09), close on Escape, and hand focus
  // back to the menu button afterwards (not after a menu link was followed: focus then belongs to the new page)
  useEffect(() => {
    if (!open) return;
    const button = trigger.current;
    const openedAt = window.location.pathname;
    document.body.style.overflow = "hidden";
    const behind = Array.from(document.body.children).filter((el): el is HTMLElement => el instanceof HTMLElement && el !== sheet.current && !el.inert);
    for (const el of behind) el.inert = true;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    // A link to the page we are already on changes no pathname, so the check above never closes the menu: do it here
    const onLink = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (a && new URL(a.href, window.location.href).pathname === window.location.pathname) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onLink);
    return () => {
      for (const el of behind) el.inert = false;
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onLink);
      if (window.location.pathname === openedAt) button?.focus({ preventScroll: true });
    };
  }, [open]);
  return (
    <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-label={menuLabel} aria-expanded={open} className="grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-sky md:hidden">
        <Menu className="h-6 w-6" aria-hidden />
      </button>
      {open && createPortal(
        <div ref={sheet} className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={menuLabel}>
          <button type="button" aria-label={closeLabel} tabIndex={-1} className="absolute inset-0 animate-[fade_0.2s_ease-out_both] bg-navy-deep/40 motion-reduce:animate-none" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 top-0 max-h-dvh animate-[sheet_0.28s_cubic-bezier(0.2,0.7,0.2,1)_both] overflow-y-auto overscroll-contain rounded-b-[24px] bg-white p-4 pb-6 shadow-[var(--shadow-float)] motion-reduce:animate-none">
            <div className="flex justify-end">
              <button type="button" onClick={() => setOpen(false)} aria-label={closeLabel} autoFocus className="grid h-11 w-11 place-items-center rounded-full hover:bg-sky"><X className="h-6 w-6" aria-hidden /></button>
            </div>
            <nav className="list mt-1">
              {links.map((l) => <Link key={l.href} href={l.href} className="row min-h-[56px] text-[16px] text-ink">{l.label}</Link>)}
            </nav>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link href={login.href} className="btn btn-outline btn-lg">{login.label}</Link>
              <Link href={join.href} className="btn btn-primary btn-lg">{join.label}</Link>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/** Mobile-only sticky "Apply" bar that appears once the visitor scrolls past the first screen. */
export function StickyJoin({ href, label }: { href: string; label: string }) {
  const [show, setShow] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const on = () => setShow(window.scrollY > window.innerHeight * 0.7);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  if (/\/(application|login|how-many-clicks|snake|attending)|\/events\/[^/]+$/.test(path)) return null; // event detail has its own bottom bar; the keypad page its own conference button, and the bar would cover the keys; the card page keeps its save button there
  return (
    // Pushed below the screen it is neither a tab stop nor read (A11Y-04)
    <div inert={!show || undefined} className={clsx("fixed inset-x-0 bottom-0 z-30 p-3 pb-[calc(12px+env(safe-area-inset-bottom))] transition-transform duration-300 md:hidden", show ? "translate-y-0" : "translate-y-full")}>
      <Link href={href} className="btn btn-primary btn-lg w-full shadow-[var(--shadow-float)]">{label}</Link>
    </div>
  );
}
