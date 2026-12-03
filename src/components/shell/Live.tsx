"use client";

import { Bell, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { LIVE_EVERY_MS, LIVE_TOAST_MS, OWN_BAR, nextLive, type LivePayload } from "@/lib/live";

/* Live notifications (PLAN D112, Mostafa 2 Dec 2026: "Live notifications go"). Before: the number on the bell was the
   one the server rendered with the page, so a member with Mashbak open learned about a new request only after a reload.
   Now the open member area asks /api/live once a minute while its tab is visible, and when the member returns to the
   tab. The bell takes the new number, and a notification that arrived since the last answer shows once as a small
   toast with a link to the updates. Nothing on the page itself is reloaded, so a form being filled in is left alone.
   It also asks after every move to another page, so the bell drops right after a notification is opened or a request
   answered (review of D112: it kept the old number for up to a minute). */

const Badge = createContext<number | null>(null);
/** The number for the bell: the live one inside the member area, else the one the server rendered. */
export const useLiveBadge = (fromServer: number) => useContext(Badge) ?? fromServer;

type Props = { initial: number; stamp: number; locale: Locale; href: string; copy: { view: string; close: string }; off?: boolean; children: ReactNode };

export function LiveProvider({ initial, stamp, locale, href, copy, off, children }: Props) {
  // The server's number wins every time the layout is rendered again (an action that answers a request or marks
  // notifications read re-renders it). By the render's stamp, not by the number: after a poll raised the bell, the
  // server may come back with the number it had at page load, and that is still the newer truth (review of D112).
  const [state, setState] = useState({ from: stamp, badge: initial });
  if (state.from !== stamp) setState({ from: stamp, badge: initial });
  const [toast, setToast] = useState<{ id: string; title: string } | null>(null);
  const seen = useRef<string | null | undefined>(undefined);
  const asker = useRef<() => void>(() => {});
  const path = usePathname();

  useEffect(() => {
    if (off) return;
    let stopped = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/live?l=${locale}`, { cache: "no-store", credentials: "same-origin" });
        if (!res.ok || stopped) return;
        const step = nextLive(seen.current, (await res.json()) as LivePayload);
        if (stopped) return;
        seen.current = step.seen;
        setState((s) => (s.badge === step.badge ? s : { ...s, badge: step.badge }));
        if (step.toast) setToast(step.toast);
      } catch {
        // Offline or a deploy in progress: the next minute asks again
      }
    };
    asker.current = () => void ask();
    const timer = setInterval(() => void ask(), LIVE_EVERY_MS);
    const onShow = () => void ask();
    document.addEventListener("visibilitychange", onShow);
    void ask(); // the baseline: what is already unread is on the bell, and gets no toast
    return () => {
      stopped = true;
      asker.current = () => {};
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [locale, off]);

  // Another page: the count may have changed there (a notification opened, a request answered)
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    asker.current();
  }, [path]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), LIVE_TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <Badge.Provider value={state.badge}>
      {children}
      {/* The region is always there, so a screen reader announces the text when it appears */}
      <div role="status" aria-live="polite" className={`pointer-events-none fixed inset-x-4 z-40 mx-auto max-w-sm lg:inset-x-auto lg:bottom-auto lg:end-6 lg:top-6 lg:mx-0 lg:w-[360px] ${OWN_BAR.test(path) ? "top-[68px]" : "bottom-[calc(100px+env(safe-area-inset-bottom))]"}`}>
        {toast && (
          <div className="toast-in pointer-events-auto flex items-center gap-3 rounded-[20px] border border-line bg-white p-3 ps-4 shadow-[0_10px_30px_rgb(10_71_109/0.18)]" data-testid="live-toast">
            <Bell className="h-5 w-5 shrink-0 text-green-deep" aria-hidden />
            <p className="line-clamp-2 min-w-0 flex-1 text-[14px] font-bold leading-5 text-ink" dir="auto">{toast.title}</p>
            <Link href={href} onClick={() => setToast(null)} className="tap flex min-h-11 shrink-0 items-center rounded-xl px-2 text-[14px] font-bold text-navy hover:underline" data-testid="live-toast-view">{copy.view}</Link>
            <button type="button" onClick={() => setToast(null)} aria-label={copy.close} className="tap -ms-1 grid h-11 w-9 shrink-0 place-items-center rounded-xl text-mist hover:text-navy"><X className="h-5 w-5" aria-hidden /></button>
          </div>
        )}
      </div>
    </Badge.Provider>
  );
}
