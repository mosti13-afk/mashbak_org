import clsx from "clsx";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { pagesDict } from "@/i18n/pages";
import { PHONE_PHOTO } from "./oldPhone";

// Snake on the event page (Mustafa, 21 Dec 2026: "if you register to the event, you can play it from there"): an event
// with the game says so; a member holding a registration gets the way to the game.
// Member Home has the same card (Mustafa, 29 Dec 2026: "put it in the home screen... as a separate card... only people
// who registered can play"): there a member not registered yet gets the way to the conference page instead.

export function SnakeEventCard({ locale, open, registerHref, className = "mt-6", testid = "snake-card" }: {
  locale: Locale; open: boolean; registerHref?: string; className?: string; testid?: string;
}) {
  const S = pagesDict[locale].snake;
  const text = open ? S.cardOpen : S.cardLocked;
  return (
    <section className={clsx("flex items-center gap-4 overflow-hidden rounded-[24px] bg-[#e9eae6] p-4", className)} data-testid={testid}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={PHONE_PHOTO} alt="" width={780} height={1610} className="h-[132px] w-[64px] shrink-0 object-cover object-[50%_30%]" aria-hidden />
      <div className="min-w-0">
        <h2 className="text-[20px] font-extrabold text-navy">{S.cardTitle}</h2>
        <p className="mt-1 text-[14px] leading-6 text-ink">
          {text.split(/(\{date\})/).map((p, i) => (p === "{date}" ? <span key={i} dir="ltr">14.1.27</span> : p))}
        </p>
        {open ? (
          <Link href={`/${locale}/snake`} className={clsx("btn btn-primary btn-sm mt-3", locale === "ar" && "pb-[3px]")} data-testid="snake-card-play">{S.cardButton}</Link>
        ) : registerHref && (
          <Link href={registerHref} className={clsx("btn btn-primary btn-sm mt-3", locale === "ar" && "pb-[3px]")} data-testid="snake-card-register">{S.toEvent}</Link>
        )}
      </div>
    </section>
  );
}
