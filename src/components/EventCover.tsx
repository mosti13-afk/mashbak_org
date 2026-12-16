"use client";

import clsx from "clsx";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { mediaVariant } from "@/server/storage/names";

/**
 * An event's photo, shown whole whatever its shape (Mostafa, 15 Nov 2026: "whether vertical, horizontal, whatever
 * size it is, make it fit").
 *
 * Until the photo arrives the frame has a fixed shape, so the page does not jump (review 16 Nov 2026, PERF-03), and a
 * soft blurred copy fills it. Once the photo is in (Mostafa, 15 Dec 2026: no bands or corners around the picture, the
 * photo itself takes the rounded corners):
 * - page: the frame takes the photo's own shape, as wide as the column allows and at most 60% of the window (640 px)
 *   high, centred, so the rounded corners are the photo's corners and nothing shows around it.
 * - card (events list): the frame follows the photo's shape (on a phone between square and 2:1 and at most 260 px
 *   high, beside the text between 4:5 and 2:1 at the card's height) and the photo fills it (cover), so only a very tall
 *   or very wide photo loses a little at its edges; the full photo is on the event page.
 * The blurred copy is the 160 px square (PERF-02), the photo comes at 800 px on phones and 1600 px on wide screens.
 */
export function EventCover({ src, size = "page", className }: { src: string; size?: "page" | "card"; className?: string }) {
  const small = mediaVariant(src, 160) ?? src;
  const mid = mediaVariant(src, 800);
  const srcSet = mid && mid !== src ? `${mid} 800w, ${src} 1600w` : undefined;
  const img = useRef<HTMLImageElement>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const read = (el: HTMLImageElement | null) => {
    if (el && el.naturalWidth > 0 && el.naturalHeight > 0) setRatio(el.naturalWidth / el.naturalHeight);
  };
  // A photo already in the browser's cache can finish before React listens for onLoad
  useEffect(() => { if (img.current?.complete) read(img.current); }, [src]);

  const page = size === "page";
  const style = ratio
    ? page
      ? { aspectRatio: String(ratio), width: `min(100%, calc(min(60vh, 640px) * ${ratio.toFixed(4)}))` }
      : ({ "--cover-r": String(Math.min(2, Math.max(1, ratio))), "--cover-r-wide": String(Math.min(2, Math.max(0.8, ratio))) } as CSSProperties)
    : undefined;
  return (
    <span data-testid="event-cover" data-fit={ratio ? "photo" : "frame"} style={style}
      className={clsx("relative block overflow-hidden bg-navy-deep",
        page ? "mx-auto w-full max-w-full" : "w-full md:w-auto",
        !ratio && (page ? "aspect-[16/10] max-h-[min(60vh,640px)]" : "aspect-[4/3] md:aspect-auto md:w-[45%]"),
        // a card's shape: on a phone between square and 2:1 above the text; beside the text (md) the card's height sets
        // the photo's width, between 4:5 and 2:1
        ratio && !page && "aspect-[var(--cover-r)] md:aspect-[var(--cover-r-wide)]",
        className)}>
      {!ratio && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={small} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={src} srcSet={srcSet} sizes={srcSet ? "(min-width: 768px) 720px, 100vw" : undefined} alt="" data-testid="event-cover-photo"
        onLoad={(ev) => read(ev.currentTarget)}
        className={clsx("absolute inset-0 h-full w-full", page ? "object-contain" : "object-cover")} />
    </span>
  );
}
