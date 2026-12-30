import clsx from "clsx";
import Link from "next/link";
import { AttendCard } from "@/components/site/AttendCard";
import { pagesDict } from "@/i18n/pages";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { pageMetadata } from "@/lib/seo";
import { getViewer } from "@/lib/session";
import { snakeEvent } from "@/server/snake";

// The «رح أكون هناك» story card (conference campaign, Mustafa, 21 to 29 Dec 2026): a visitor's photo on the first phone
// they had, to post before the conference. The way in is the conference's own event page (the event that has the Snake
// contest, migration 0060), as Mustafa asked, or the events list when there is none.

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const seo = pagesDict[locale].seo.attending;
  return pageMetadata({ locale, path: "/attending", title: seo.title, description: seo.description, image: "/media/attending/og.jpg", imageWidth: 1200, imageHeight: 630 });
}

export default async function AttendingPage({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const C = pagesDict[locale].clicks;
  const [viewer, event] = await Promise.all([getViewer(), snakeEvent()]);
  const events = `/${locale}/${viewer?.status === "active" ? "app/" : ""}events`;
  const fill = (tpl: string, values: Record<string, string>) =>
    tpl.split(/(\{\w+\})/).map((part, i) => {
      const v = /^\{(\w+)\}$/.exec(part)?.[1];
      return v && values[v] ? <span key={i} dir="ltr">{values[v]}</span> : part;
    });
  return (
    <div className="bg-white text-ink">
      <div className="mx-auto max-w-[1040px] px-4 pb-10 pt-6 sm:px-5 md:pt-10">
        <AttendCard S={pagesDict[locale].attending} locale={locale} />

        <section className="mt-8 flex flex-wrap items-center justify-between gap-x-9 gap-y-5 rounded-[20px] bg-mint-soft p-5 md:p-7" aria-label={C.confTitle}>
          <p className="m-0 text-[16px] leading-[1.7]">
            <strong className="text-[19px] font-extrabold text-green-deep">{C.confTitle}</strong>
            <br />
            {fill(C.confDate, { date: "15.1.27" })}
            <br />
            {fill(C.confTime, { from: "9:00", to: "15:00" })}
            <br />
            {C.confWhere}
          </p>
          <Link href={event ? `${events}/${event}` : events} className={clsx("btn btn-primary btn-lg max-md:w-full", locale === "ar" && "pb-[3px]")} data-testid="attend-cta">{C.cta}</Link>
        </section>
      </div>
    </div>
  );
}
