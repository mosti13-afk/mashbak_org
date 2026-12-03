"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { MashbakniButton } from "@/components/app/MashbakniButton";
import type tour from "@/i18n/messages/tour.json";
import type { ShellDict } from "@/i18n/shell";
import { placeCard, TOUR_STEPS, type Box } from "@/lib/tour";
import { finishTour } from "@/server/actions/tour";

// The app tour (PLAN D91, Mostafa 17 Nov 2026: "a tour of the application ... what does this button do"). It opens by
// itself once, right after the onboarding questions (and once for members who joined before it existed), and again
// from Account > "Tour of Mashbak" (?tour=1). Each step lights up one place of the navigation that is on screen: the
// sidebar from 1024 px, the bottom bar and the top bar below it (data-tour attributes in AppNav). A step whose place
// is not on screen is skipped. The page behind cannot be clicked while it is open; Escape or "Skip tour" ends it.
// Finishing or skipping records profiles.tour_done_at (actions/tour.ts), so it does not open by itself again.

export type TourCopy = (typeof tour)["ar"];
/** The page behind, dimmed (navy-deep at 62 %) */
const DIM = "rgba(3, 30, 48, 0.62)";
type NavKey = "home" | "members" | "mashbakni" | "events" | "jobs" | "activity" | "account";

/** The visible element for a place: phones and desktops each have their own copy of the navigation. */
function placeOf(key: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

export function AppTour({ auto, locale, C, S, base }: { auto: boolean; locale: string; C: TourCopy; S: ShellDict; base: string }) {
  const search = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const asked = search.get("tour") === "1";
  // Closed by the member: the automatic tour for this visit, or the one asked for from the account page (cleared when
  // the ?tour=1 link goes away, so the same link opens it again)
  const [autoClosed, setAutoClosed] = useState(false);
  const [askedClosed, setAskedClosed] = useState(false);
  if (!asked && askedClosed) setAskedClosed(false);
  // D116 (UI-07): the automatic tour opens on Home only, and only once: it is recorded as seen the moment it shows, so
  // leaving the page or closing the browser without touching it does not bring it back on every page.
  const [autoShown, setAutoShown] = useState(false);
  if (auto && !autoShown && !autoClosed && path === base) setAutoShown(true);
  const open = asked ? !askedClosed : autoShown && !autoClosed;
  useEffect(() => { if (autoShown) void finishTour(locale).catch(() => {}); }, [autoShown, locale]);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState({ w: 360, h: 240 });
  const [view, setView] = useState({ w: 0, h: 0 });
  const cardRef = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // The steps whose place is on screen (measured once the layout is drawn)
  const [steps, setSteps] = useState<string[]>([...TOUR_STEPS]);
  const step = steps[Math.min(i, steps.length - 1)];

  const measure = useCallback(() => {
    setSteps((cur) => {
      const now = TOUR_STEPS.filter((s) => s === "welcome" || s === "done" || placeOf(s));
      return now.length === cur.length && now.every((s, k) => s === cur[k]) ? cur : now;
    });
    setView({ w: window.innerWidth, h: window.innerHeight });
    const el = step === "welcome" || step === "done" ? null : placeOf(step);
    if (!el) { setBox(null); return; }
    const r = el.getBoundingClientRect();
    const pad = 6;
    setBox({ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 });
  }, [step]);

  useLayoutEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [open, measure]);

  // The card's own size decides where it fits
  useEffect(() => {
    const el = cardRef.current;
    if (!open || !el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e.target.getBoundingClientRect();
      setCard((c) => (Math.round(r.width) === c.w && Math.round(r.height) === c.h ? c : { w: Math.round(r.width), h: Math.round(r.height) }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  // Focus goes back to where it was when the tour closes
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    return () => { if (before && before.isConnected) before.focus({ preventScroll: true }); };
  }, [open]);

  // The heading takes focus once the card is placed (it is hidden until then)
  const placed = view.w > 0;
  useEffect(() => { if (open && placed) heading.current?.focus(); }, [open, step, placed]);

  // The page behind does not scroll while the tour is open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  // `leaving`: a link of the card navigates elsewhere, so the ?tour=1 link is not replaced as well (two navigations)
  const close = useCallback((leaving = false) => {
    setAutoClosed(true);
    if (asked) setAskedClosed(true);
    setI(0);
    void finishTour(locale).catch(() => {});
    if (asked && !leaving) router.replace(path, { scroll: false });
  }, [asked, locale, path, router]);

  useEffect(() => {
    if (!open) return;
    // Escape closes; Tab stays inside the card (the page behind is not reachable while the tour is open)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab" || !cardRef.current) return;
      const items = [...cardRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")];
      if (!items.length) return;
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : (at < 0 || at === items.length - 1 ? 0 : at + 1);
      e.preventDefault();
      items[next].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open || !step) return null;
  const first = step === "welcome";
  const last = step === "done";
  const nav = first || last ? null : (step as NavKey);
  const title = nav ? S[nav] : C.steps[step as "welcome" | "done"].t;
  const body = C.steps[step as keyof TourCopy["steps"]].b;
  const pos = view.w ? placeCard(box, view.w, view.h, card.w, card.h) : { left: 16, top: 16 };
  const n = steps.indexOf(step);

  return (
    <div className="fixed inset-0 z-[130]" data-testid="app-tour" data-step={step}>
      {/* Catches every click on the page behind */}
      <div className="absolute inset-0" aria-hidden onClick={(e) => e.stopPropagation()} />
      {box ? (
        <div aria-hidden className="pointer-events-none absolute rounded-[20px] outline outline-2 outline-mint motion-safe:transition-all motion-safe:duration-300"
          style={{ left: box.left, top: box.top, width: box.width, height: box.height, boxShadow: `0 0 0 9999px ${DIM}` }} />
      ) : (
        <div aria-hidden className="absolute inset-0" style={{ background: DIM }} />
      )}
      <div ref={cardRef} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body"
        className="absolute w-[min(360px,calc(100vw-32px))] rounded-[20px] bg-white p-5 shadow-2xl motion-safe:transition-[left,top] motion-safe:duration-300"
        style={{ left: pos.left, top: pos.top, visibility: view.w ? "visible" : "hidden" }}>
        <div className="flex items-center justify-between gap-3">
          {!first && !last && <p className="text-[14px] font-bold text-ink-2" data-testid="tour-step">{C.step.replace("{n}", String(n)).replace("{total}", String(steps.length - 2))}</p>}
          {!last && (
            <button type="button" onClick={() => close()} className="ms-auto min-h-11 px-1 text-[14px] font-bold text-ink-2 underline-offset-4 hover:underline" data-testid="tour-skip">{C.skip}</button>
          )}
        </div>
        {(first || last) && <MashbakniButton size={56} state={last ? "idle" : "listening"} label={C.label} className="mb-3 mt-1" />}
        <h2 id="tour-title" ref={heading} tabIndex={-1} className="text-[20px] font-bold leading-8 text-navy-ink outline-none">{title}</h2>
        <p id="tour-body" className="mt-1.5 text-[16px] leading-7 text-ink-2">{body}</p>
        <div className="mt-5 flex items-center gap-3">
          {!first && !last && <button type="button" onClick={() => setI(n - 1)} className="btn btn-ghost btn-lg">{C.back}</button>}
          {last ? (
            <>
              <button type="button" onClick={() => close()} className="btn btn-primary btn-lg flex-1" data-testid="tour-finish">{C.finish}</button>
              <Link href={`${base}/profile`} onClick={() => close(true)} className="btn btn-secondary btn-lg flex-1">{C.profile}</Link>
            </>
          ) : (
            <button type="button" onClick={() => setI(n + 1)} className="btn btn-primary btn-lg ms-auto min-w-32" data-testid="tour-next">{first ? C.start : C.next}</button>
          )}
        </div>
      </div>
    </div>
  );
}
