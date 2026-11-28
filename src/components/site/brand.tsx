import clsx from "clsx";
import type { ReactNode } from "react";

/* Mashbak's own marks on the public site (pre-launch review, 28 Nov 2026: the pages were on brand in colour and type,
   but nothing on them could only be Mashbak's). Three things here:
   - ClipFrame: the outline of the Mashbak logo (the paperclip that is also a speech bubble, its tail at the bottom
     left, the wire left open) drawn as one line around a picture. It draws itself once when the page opens.
   - BubbleBand: the closing call to action as one filled speech bubble, the same silhouette.
   - Stations: the five stations every Mashbak program belongs to, shown as stops on one line, each in its own colour.
   Both are decoration and content only: no script, and with reduced motion they simply stand still. */

/**
 * The logo outline around its parent, which must be `relative` with a 4:3 picture inside. The line is one stroke that
 * starts at the tip of the tail, runs up and around the picture, and stops short of where it began: an open wire, as
 * in the logo. The tail stays at the bottom left in every language, like the logo itself.
 */
export function ClipFrame({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 640 519" fill="none" className={clsx("clip-frame pointer-events-none absolute left-[-5%] top-[-6%] h-[119%] w-[110%]", className)}>
      <path pathLength={1} d="M86 476 L14 512 V71 A60 60 0 0 1 74 11 H566 A60 60 0 0 1 626 71 V416 A60 60 0 0 1 566 476 H168"
        stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The closing band of a page as one filled speech bubble: the logo's silhouette, tail at the bottom left (in every
 * language, like the logo). The tail is a plain triangle under the band's square corner.
 */
export function BubbleBand({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx("relative mb-10", className)}>
      <div className="rounded-[28px] rounded-bl-none bg-navy-deep px-6 py-12 text-center text-white sm:px-12 sm:py-14">{children}</div>
      <svg aria-hidden viewBox="0 0 80 40" className="absolute left-0 top-full h-10 w-20 text-navy-deep"><path d="M0 0 H80 L0 40 Z" fill="currentColor" /></svg>
    </div>
  );
}

/** The five station icons from the brand kit (03_Pillar_Icons, on their colour circle), in the order of the items:
 *  positioning, peer learning, training, networking, leadership (28 Nov 2026, Mustafa sent the kit). */
const STATION_ICONS = ["positioning", "peer-learning", "training", "networking", "leadership"] as const;

/** The five stations as stops on one line: down the page on a phone, across it from md. */
export function Stations({ title, sub, items }: { title: string; sub: string; items: { t: string; d: string }[] }) {
  return (
    <section data-landing-section="stations" className="bg-white pb-16 md:pb-24">
      <div className="container-x">
        <div className="max-w-2xl">
          <h2 className="text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[40px]">{title}</h2>
          <p className="mt-3 text-[16px] leading-8 text-ink-2 md:text-[20px]">{sub}</p>
        </div>
        <ol className="stations relative mt-9 grid gap-7 md:mt-12 md:grid-cols-5 md:gap-5" data-testid="stations">
          {/* the line the stops sit on */}
          <li aria-hidden className="absolute bottom-4 start-[23px] top-4 w-0.5 rounded-full bg-navy/15 md:inset-x-0 md:bottom-auto md:top-[23px] md:h-0.5 md:w-auto" />
          {items.map((s, i) => (
            <li key={s.t} className="relative ps-16 md:ps-0 md:pt-16">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media/stations/${STATION_ICONS[i % STATION_ICONS.length]}.webp`} alt="" width={48} height={48} loading="lazy" data-testid="station-icon"
                className="absolute start-0 top-0 h-12 w-12 rounded-full ring-4 ring-white" />
              <h3 className="text-[20px] font-bold leading-7 text-navy-ink">{s.t}</h3>
              <p className="mt-1 text-[16px] leading-7 text-ink-2" dir="auto">{s.d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
