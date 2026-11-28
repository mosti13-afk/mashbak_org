"use client";

import clsx from "clsx";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import assistant from "@/i18n/messages/assistant.json";

/* Mashbakni button v2.0 (design package Mashbakni-v2): a white disc with the Mashbak logo outline (an open line) and a
   face. Styles in app/mashbakni.css. The faces are ported unchanged from the package's react/MashbakniButton.tsx.
   Callers pass `label` from messages (assistant.json states.* for the chat states); the default is the Arabic state label.
   Idle eyes follow the pointer and every tap winks for 0.65 s; both stop under prefers-reduced-motion or `still`.
   While idle the character also plays a short mood every few seconds (Mostafa, 12 Nov 2026: "more animated"): a look
   around, a happy hop, a sway, a wink, a curious "o". The mood is its own attribute (data-mood), so data-state still
   says what Mashbakni is doing. */
export type MashbakniState = "idle" | "listening" | "thinking" | "answered" | "notify" | "rest" | "oops";
type Shown = MashbakniState | "tap";
type Mood = "look" | "answered" | "sway" | "tap" | "listening";
const MOODS: Mood[] = ["look", "answered", "sway", "tap", "listening"];

const LABELS: Record<MashbakniState, string> = assistant.ar.states;
const LOOK_X = 2.6;
const LOOK_Y = 1.4;
const BODY = "M60.1 48.8 H23 A15 15 0 0 1 23 18.8 H72 A20 20 0 0 1 72 58.8 H28.8 L8 81.2 V58.8";

function Face() {
  return (
    <svg className="mbk__svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <path className="mbk__body" d={BODY}/><path className="mbk__glint" pathLength={100} d={BODY}/>
        <g data-part="idle"><g className="mbk__eyes"><rect className="mbk__ink mbk__eye" x="37.4" y="26.5" width="5.2" height="12" rx="2.6"/><rect className="mbk__ink mbk__eye" x="59.4" y="26.5" width="5.2" height="12" rx="2.6"/></g><path className="mbk__line" d="M47 39.5 Q51 43.9 55 39.5"/><ellipse className="mbk__accent mbk__cheek" cx="30" cy="39" rx="4.2" ry="2.2"/><ellipse className="mbk__accent mbk__cheek" cx="72" cy="39" rx="4.2" ry="2.2"/></g>
        <g data-part="listening"><g className="mbk__eyes"><rect className="mbk__ink mbk__eye" x="37.1" y="24.3" width="5.8" height="14" rx="2.9"/><rect className="mbk__ink mbk__eye" x="59.1" y="24.3" width="5.8" height="14" rx="2.9"/></g><ellipse className="mbk__ink mbk__o" cx="51" cy="40.5" rx="2.3" ry="2.6"/><ellipse className="mbk__accent mbk__cheek" cx="30" cy="39" rx="4.2" ry="2.2"/><ellipse className="mbk__accent mbk__cheek" cx="72" cy="39" rx="4.2" ry="2.2"/></g>
        <g data-part="thinking"><g className="mbk__eyes"><rect className="mbk__ink mbk__eye" x="40" y="25.35" width="5.2" height="9.5" rx="2.6"/><rect className="mbk__ink mbk__eye" x="62" y="25.35" width="5.2" height="9.5" rx="2.6"/></g><g className="mbk__dots"><circle className="mbk__accent mbk__dot" cx="44" cy="40.6" r="2.35"/><circle className="mbk__accent mbk__dot" cx="51" cy="40.6" r="2.35"/><circle className="mbk__accent mbk__dot" cx="58" cy="40.6" r="2.35"/></g></g>
        <g data-part="answered"><g className="mbk__eyes"><path className="mbk__line" d="M35 35.5 Q40 27 45 35.5"/><path className="mbk__line" d="M57 35.5 Q62 27 67 35.5"/></g><path className="mbk__line" d="M46.4 38.5 Q51 43.56 55.6 38.5"/><ellipse className="mbk__accent mbk__cheek" cx="30" cy="39" rx="4.2" ry="2.2"/><ellipse className="mbk__accent mbk__cheek" cx="72" cy="39" rx="4.2" ry="2.2"/></g>
        <g data-part="tap"><g className="mbk__eyes"><path className="mbk__line" d="M35.5 30 L44 33 L35.5 36"/><rect className="mbk__ink mbk__eye" x="59.4" y="26.5" width="5.2" height="12" rx="2.6"/></g><path className="mbk__line" d="M46.4 38.5 Q51 43.56 55.6 38.5"/><ellipse className="mbk__accent mbk__cheek" cx="30" cy="39" rx="4.2" ry="2.2"/><ellipse className="mbk__accent mbk__cheek" cx="72" cy="39" rx="4.2" ry="2.2"/></g>
        <g data-part="notify"><g className="mbk__eyes"><path className="mbk__ink mbk__star" d="M39 26 Q40.19 31.81 46 33 Q40.19 34.19 39 40 Q37.81 34.19 32 33 Q37.81 31.81 39 26Z"/><path className="mbk__ink mbk__star" d="M63 26 Q64.19 31.81 70 33 Q64.19 34.19 63 40 Q61.81 34.19 56 33 Q61.81 31.81 63 26Z"/></g><path className="mbk__ink" d="M47.4 38 Q51 44.5 54.6 38 Z"/><ellipse className="mbk__accent mbk__cheek" cx="28" cy="39" rx="4.2" ry="2.2"/><ellipse className="mbk__accent mbk__cheek" cx="74" cy="39" rx="4.2" ry="2.2"/></g>
        <g data-part="rest"><g className="mbk__eyes"><path className="mbk__line" d="M35 32 Q40 38.5 45 32"/><path className="mbk__line" d="M57 32 Q62 38.5 67 32"/></g><path className="mbk__line" d="M47.8 40 Q51 43.52 54.2 40"/><ellipse className="mbk__accent mbk__cheek" cx="30" cy="39" rx="4.2" ry="2.2"/><ellipse className="mbk__accent mbk__cheek" cx="72" cy="39" rx="4.2" ry="2.2"/></g>
        <g data-part="oops"><g className="mbk__eyes"><circle className="mbk__ink mbk__eye" cx="39" cy="33" r="5.6"/><circle className="mbk__hole" cx="40.8" cy="31" r="2"/><circle className="mbk__ink mbk__eye" cx="63" cy="33" r="5.6"/><circle className="mbk__hole" cx="64.8" cy="31" r="2"/></g><ellipse className="mbk__ink mbk__o" cx="51" cy="40.5" rx="2.3" ry="2.8"/><ellipse className="mbk__accent mbk__cheek" cx="28" cy="39" rx="4.2" ry="2.2"/><ellipse className="mbk__accent mbk__cheek" cx="74" cy="39" rx="4.2" ry="2.2"/></g>
      </svg>
  );
}

/** The round button. As a link (nav) when href is given, otherwise a decorative avatar. */
export function MashbakniButton({ state = "idle", href, size, active, className, label, still, theme = "light" }: {
  state?: MashbakniState; href?: string; size?: number; active?: boolean; className?: string; label?: string; still?: boolean; theme?: "light" | "navy";
}) {
  const ref = useRef<HTMLElement | null>(null);
  // One stable callback: Next's <Link> registers the link for prefetch again whenever the ref it is given changes.
  const setRef = useCallback((n: HTMLElement | null) => { ref.current = n; }, []);
  const [tapping, setTapping] = useState(false);
  const [mood, setMood] = useState<Mood | null>(null);
  const shown: Shown = tapping ? "tap" : state;

  // idle moods: one every 4 to 7 seconds, for about a second and a half, in a fixed order from a random start
  useEffect(() => {
    if (state !== "idle" || still) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = Math.floor(Math.random() * MOODS.length);
    let wait: ReturnType<typeof setTimeout>, play: ReturnType<typeof setTimeout>;
    const loop = () => {
      wait = setTimeout(() => {
        setMood(MOODS[i++ % MOODS.length]);
        play = setTimeout(() => { setMood(null); loop(); }, 1500);
      }, 4000 + Math.random() * 3000);
    };
    loop();
    return () => { clearTimeout(wait); clearTimeout(play); setMood(null); };
  }, [state, still]);

  // eyes follow the finger or mouse
  useEffect(() => {
    const el = ref.current;
    if (!el || still) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 160);
        el.style.setProperty("--mb-look-x", ((dx / d) * LOOK_X * k).toFixed(2));
        el.style.setProperty("--mb-look-y", ((dy / d) * LOOK_Y * k).toFixed(2));
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); cancelAnimationFrame(raf); };
  }, [still]);

  // wink for a moment on tap
  useEffect(() => {
    if (!tapping) return;
    const t = setTimeout(() => setTapping(false), 650);
    return () => clearTimeout(t);
  }, [tapping]);

  const style = size ? ({ "--mb-btn-size": `${size}px` } as CSSProperties) : undefined;
  const props = { className: clsx("mbk", theme === "navy" && "mbk--navy", still && "mbk--still", className), "data-state": shown, "data-mood": shown === "idle" && mood ? mood : undefined, style };
  const inner = <><Face /><span className="mbk__badge" aria-hidden="true" /></>;
  if (href) {
    return (
      <Link href={href} {...props} ref={setRef} onClick={() => setTapping(true)}
        aria-label={label ?? LABELS[state]} aria-current={active ? "page" : undefined} aria-expanded={active ? true : undefined}>
        {inner}
      </Link>
    );
  }
  return <span {...props} ref={setRef} role="img" aria-label={label ?? LABELS[state]}>{inner}</span>;
}

/** Line mark for light backgrounds (sidebar icon; the heavier 5.6 line of the package's "-small" files). */
export function MashbakniMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d={BODY} fill="none" stroke="currentColor" strokeWidth="5.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="37.4" y="26.5" width="5.2" height="12" rx="2.6" fill="currentColor" /><rect x="59.4" y="26.5" width="5.2" height="12" rx="2.6" fill="currentColor" />
      <path d="M47 39.5 Q51 43.9 55 39.5" stroke="currentColor" strokeWidth="3.3" fill="none" strokeLinecap="round" />
      <ellipse cx="30" cy="39" rx="4.2" ry="2.2" fill="#78BF98" opacity=".85" /><ellipse cx="72" cy="39" rx="4.2" ry="2.2" fill="#78BF98" opacity=".85" />
    </svg>
  );
}
