"use client";

import { Download, Share } from "lucide-react";
import { useEffect, useState } from "react";

// PWA client pieces (docs/plans/M5.md decision 17, spec 7.12, X4), ported from H/06-source-code/src/components/pwa.tsx.

/** Registers /sw.js in production builds only (staging, production and the e2e standalone build). */
export function ServiceWorker(): null {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Account screen row: the native install prompt on Chrome (Android, desktop), the "Add to Home Screen" hint on iPhone
 *  and iPad, nothing once installed or when the browser cannot install. */
export function InstallRow({ label, iosHint }: { label: string; iosHint: string }) {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hint, setHint] = useState(false);
  const [installed, setInstalled] = useState(true);

  useEffect(() => {
    // Browser-only facts, read once after hydration (the server renders nothing).
    /* eslint-disable react-hooks/set-state-in-effect */
    setInstalled(isStandalone());
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    /* eslint-enable react-hooks/set-state-in-effect */
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); };
    const onInstalled = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!evt && !ios)) return null;
  return (
    <div data-testid="install-row">
      <button
        type="button"
        className="row w-full text-start"
        aria-expanded={evt ? undefined : hint}
        onClick={async () => {
          if (evt) {
            await evt.prompt();
            await evt.userChoice.catch(() => null);
            setEvt(null);
          } else setHint((h) => !h);
        }}
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-sky text-navy" aria-hidden><Download className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0 flex-1 text-[16px] text-ink">{label}</span>
      </button>
      {hint && (
        <p className="mx-4 mb-3 flex items-center gap-1.5 rounded-xl bg-mint-soft p-3 text-[14px] text-green-deep" role="status">
          <Share className="h-4 w-4 shrink-0" aria-hidden />{iosHint}
        </p>
      )}
    </div>
  );
}
