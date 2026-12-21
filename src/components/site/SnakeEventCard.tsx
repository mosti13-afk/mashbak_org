import clsx from "clsx";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { pagesDict } from "@/i18n/pages";
import { PHONE_PHOTO } from "./oldPhone";

// Snake on the event page (Mustafa, 21 Dec 2026: "if you register to the event, you can play it from there"): an event
// with the game says so; a member holding a registration gets the way to the game.

export function SnakeEventCard({ locale, open }: { locale: Locale; open: boolean }) {
  const S = pagesDict[locale].snake;
  const text = open ? S.cardOpen : S.cardLocked;
  return (
    <section className="mt-6 flex items-center gap-4 overflow-hidden rounded-[24px] bg-[#e9eae6] p-4" data-testid="snake-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={PHONE_PHOTO} alt="" width={780} height={1610} className="h-[132px] w-[64px] shrink-0 object-cover object-[50%_30%]" aria-hidden />
      <div className="min-w-0">
        <h2 className="text-[20px] font-extrabold text-navy">{S.cardTitle}</h2>
        <p className="mt-1 text-[14px] leading-6 text-ink">
          {text.split(/(\{date\})/).map((p, i) => (p === "{date}" ? <span key={i} dir="ltr">14.1.27</span> : p))}
        </p>
        {open && (
          <Link href={`/${locale}/snake`} className={clsx("btn btn-primary btn-sm mt-3", locale === "ar" && "pb-[3px]")} data-testid="snake-card-play">{S.cardButton}</Link>
        )}
      </div>
    </section>
  );
}
