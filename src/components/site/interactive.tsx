"use client";

import clsx from "clsx";
import { ChevronDown, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

// Ported from H/06-source-code/src/components/site/interactive.tsx (Faq, VideoCard; HeroSlider, Carousel and ReviewCard are unused in V2).

/** `level` is the heading level of each question: 3 under a section title (the home page), 2 directly under the page title (/faq). */
export function Faq({ items, firstOpen = true, level = 3 }: { items: { q: string; a: string }[]; firstOpen?: boolean; level?: 2 | 3 }) {
  const H = level === 2 ? "h2" : "h3";
  const [open, setOpen] = useState<number | null>(firstOpen ? 0 : null);
  // Answers fade in only after the visitor has opened or closed one. The answer that is open as the page loads is there
  // from the first frame: a fade on load is motion nobody asked for, and axe read the half-faded text as low contrast.
  const [touched, setTouched] = useState(false);
  const id = useId();
  return (
    <div className="list">
      {items.map((f, i) => (
        <div key={i}>
          <H>
            <button type="button" onClick={() => { setTouched(true); setOpen(open === i ? null : i); }} aria-expanded={open === i} aria-controls={`${id}-${i}`}
              className="flex min-h-[64px] w-full items-center justify-between gap-4 px-5 py-4 text-start transition-colors hover:bg-sky">
              <span className="text-[16px] font-bold text-ink">{f.q}</span>
              <ChevronDown className={clsx("h-5 w-5 shrink-0 text-navy transition-transform motion-reduce:transition-none", open === i && "rotate-180")} aria-hidden />
            </button>
          </H>
          <div id={`${id}-${i}`} hidden={open !== i}>
            {/* fades in when the visitor opens its panel (opacity and transform only; off under reduced motion) */}
            <p className={clsx("whitespace-pre-line px-5 pb-5 text-[16px] leading-7 text-ink-2", touched && "animate-[rise_0.28s_ease-out_both] motion-reduce:animate-none")}>{f.a}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/** A video's full text under it (accessibility review, 9 Dec 2026: Israeli standard 5568 asks for a transcript of
    prerecorded speech; the burned-in captions are Arabic only). Closed by default so the card keeps its height. */
export type VideoTranscript = { title: string; note: string; lines: readonly string[] };

/** Plays only on click (decision 6): preload none, poster first. */
export function VideoCard({ src, poster, label, transcript }: { src: string; poster: string; label: string; transcript?: VideoTranscript }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  return (
    <div>
      <div className="relative overflow-hidden rounded-[20px] bg-navy shadow-[0_20px_25px_-5px_rgba(0,0,0,0.12)]">
        <video ref={ref} src={src} poster={poster} controls={playing} playsInline preload="none" className={clsx("aspect-video w-full", playing ? "object-contain" : "object-cover")}
          onPlay={() => setPlaying(true)} aria-label={label} />
        {!playing && (
          <button type="button" onClick={() => void ref.current?.play()} aria-label={label}
            className="absolute inset-0 grid place-items-center bg-navy/10 transition hover:bg-navy/0">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-navy text-white shadow-[0_10px_30px_rgba(11,72,109,0.45)]"><Play className="ms-1 h-6 w-6" fill="currentColor" aria-hidden /></span>
          </button>
        )}
      </div>
      {transcript && (
        <details className="group mt-3 rounded-2xl border border-line bg-white px-4" data-testid="video-transcript">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-[14px] font-bold text-navy [&::-webkit-details-marker]:hidden">
            {transcript.title}
            <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
          </summary>
          <div className="pb-4 text-[14px] leading-7 text-ink-2">
            <p className="mb-2">{transcript.note}</p>
            {transcript.lines.map((l, i) => <p key={i}>{l}</p>)}
          </div>
        </details>
      )}
    </div>
  );
}

/** Success stories rail (product decision 10 Nov 2026): three stories show at a time from md, one on phones; the rest
    come by swipe or by the two arrow buttons. scrollBy with a signed page width works in both directions. */
export function ReviewsRail({ children, label, prev, next }: { children: ReactNode; label: string; prev: string; next: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const page = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: dir * (rtl ? -1 : 1) * el.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const btn = "grid h-11 w-11 place-items-center rounded-full bg-white text-navy ring-1 ring-line transition-colors hover:bg-mint-soft";
  return (
    <div className="mt-10">
      <div ref={ref} tabIndex={0} role="region" aria-label={label} data-testid="reviews-rail"
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-2 md:mx-0 md:scroll-px-0 md:px-0">
        {children}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className={btn} aria-label={prev} onClick={() => page(-1)}><ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden /></button>
        <button type="button" className={btn} aria-label={next} onClick={() => page(1)}><ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden /></button>
      </div>
    </div>
  );
}

/** A member's quote, five lines at first. "Read more" shows only when the text is really cut, and opens it in place. */
export function Quote({ children, more, less }: { children: string; more: string; less: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => { if (!open) setCut(el.scrollHeight > el.clientHeight + 2); };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [open, children]);
  return (
    <>
      <p ref={ref} className={clsx(!open && "line-clamp-5")} data-testid="review-quote">{children}</p>
      {(cut || open) && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-2 inline-flex min-h-11 items-center font-bold text-navy underline-offset-4 hover:underline">{open ? less : more}</button>
      )}
    </>
  );
}

/** Hero faces (product decision 11 Nov 2026): three at a time from the public photos the page was given (the admin's
    picks and the success stories). One face changes at a time, in turn, every 3.5 s, and the new photo fades in over
    the old one (Mostafa, 14 Nov 2026: three changing together was restless). The next photo is loaded before it is
    shown. Still under prefers-reduced-motion and when 3 or fewer. */
export function RotatingFaces({ faces }: { faces: string[] }) {
  const [slots, setSlots] = useState<{ src: string; prev?: string }[]>(() => faces.slice(0, 3).map((src) => ({ src })));
  useEffect(() => {
    if (faces.length <= 3 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let next = 3;
    let turn = 0;
    let alive = true;
    const t = setInterval(() => {
      const src = faces[next++ % faces.length];
      const slot = turn++ % 3;
      const img = new Image();
      img.onload = () => { if (alive) setSlots((s) => s.map((x, i) => (i === slot ? { src, prev: x.src } : x))); };
      img.src = src;
    }, 3500);
    return () => { alive = false; clearInterval(t); };
  }, [faces]);
  // Tailwind 4 space-x is logical, so no rtl reverse (it un-overlapped the faces in Arabic and Hebrew)
  return (
    <div className="flex shrink-0 -space-x-3" data-testid="hero-faces">
      {slots.map((s, i) => (
        <span key={i} className="relative h-11 w-11 overflow-hidden rounded-full border-2 border-white bg-haze">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {s.prev && <img key={`was-${s.prev}`} src={s.prev} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={s.src} src={s.src} alt="" width={44} height={44} className={clsx("absolute inset-0 h-full w-full object-cover", s.prev && "animate-[fade-in_1.2s_ease-in-out]")} />
        </span>
      ))}
    </div>
  );
}
