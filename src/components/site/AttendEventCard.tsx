import clsx from "clsx";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { pagesDict } from "@/i18n/pages";

// The way to the «رح أكون هناك» story card (/attending) from the conference's event page, for a member registered for it.
// Only there, never on Home (Mustafa, 1 Jan 2027); the address itself stays open to anyone who has it.

export function AttendEventCard({ locale }: { locale: Locale }) {
  const S = pagesDict[locale].attending;
  return (
    <section className="mt-6 flex items-center gap-4 overflow-hidden rounded-[24px] bg-mint-soft p-4" data-testid="attend-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/media/attending/phones/nokia-3310.webp" alt="" width={681} height={1342} className="h-[132px] w-auto shrink-0" aria-hidden />
      <div className="min-w-0">
        <h2 className="text-[20px] font-extrabold text-navy">{S.title}</h2>
        <p className="mt-1 text-[14px] leading-6 text-ink">{S.lead}</p>
        <Link href={`/${locale}/attending`} className={clsx("btn btn-primary btn-sm mt-3", locale === "ar" && "pb-[3px]")} data-testid="attend-card-open">{S.cardButton}</Link>
      </div>
    </section>
  );
}
