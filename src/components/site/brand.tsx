import clsx from "clsx";
import type { ReactNode } from "react";

/* Shared blocks of the public site: the closing band and the five stations (the stations are Mashbak's own: every
   program belongs to one of them, each with its colour). Content only: no script, still with reduced motion. */

/**
 * The closing band of a page: one navy block with the call to action. It was drawn as a speech bubble with a tail for a
 * few hours on 28 Nov 2026; Mostafa found the imitation of the logo not well done, so it is a plain rounded band.
 */
export function BubbleBand({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("rounded-[24px] bg-navy-deep px-6 py-12 text-center text-white sm:px-12 sm:py-16", className)}>{children}</div>;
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
