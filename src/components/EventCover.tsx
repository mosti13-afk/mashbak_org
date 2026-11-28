import clsx from "clsx";
import { mediaVariant } from "@/server/storage/names";

/**
 * An event's photo, shown whole whatever its shape (Mostafa, 15 Nov 2026: "whether vertical, horizontal, whatever
 * size it is, make it fit"). Before this the photo was cut to 16:9 when it was uploaded and to 2:1 where it was
 * shown, so a vertical poster lost most of itself.
 *
 * The photo keeps its own proportions (object-contain) inside a frame of fixed shape (review 16 Nov 2026, PERF-03: the
 * frame grew when the photo arrived and the events tab jumped by a third of a screen). The frame leaves the event's
 * name in sight under it (60% of the window on the event page, at most 640 px; a little less on the card of the events
 * list); the room around a tall or narrow photo is filled with a soft, blurred copy of the same photo, so there are no
 * empty bars. The blurred copy is the 160 px square (PERF-02), the photo comes at 800 px on phones and 1600 px on
 * wide screens; photos uploaded before the small copies existed are served whole under the same names.
 */
export function EventCover({ src, size = "page", className }: { src: string; size?: "page" | "card"; className?: string }) {
  const small = mediaVariant(src, 160) ?? src;
  const mid = mediaVariant(src, 800);
  const srcSet = mid && mid !== src ? `${mid} 800w, ${src} 1600w` : undefined;
  return (
    <span data-testid="event-cover"
      className={clsx("relative block w-full overflow-hidden bg-navy-deep", size === "page" ? "aspect-[16/10] max-h-[min(60vh,640px)]" : "aspect-[4/3] max-h-[min(56vh,420px)]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={small} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} srcSet={srcSet} sizes={srcSet ? "(min-width: 768px) 720px, 100vw" : undefined} alt="" data-testid="event-cover-photo"
        className="absolute inset-0 h-full w-full object-contain" />
    </span>
  );
}
