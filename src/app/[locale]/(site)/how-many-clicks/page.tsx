import clsx from "clsx";
import Link from "next/link";
import { KeypadGame } from "@/components/site/KeypadGame";
import { pagesDict } from "@/i18n/pages";
import { count } from "@/i18n/count";
import { cleanName, pressesFor, touchesFor } from "@/lib/keypad";
import { pageLocale, sp, type LocaleParams, type SearchParams } from "@/lib/page";
import { localeUrl, pageMetadata } from "@/lib/seo";

// «كم كبسة لتكتب اسمك؟» (Mustafa, 21 Dec 2026): the clickable old-phone keypad from the conference campaign, on the
// site so the posters and the video can point to it. The page sits on the campaign's paper grey, which the phone photo
// fades into. The conference link takes the way in that the conference card uses (PLAN D122): the application,
// remembered as came_for=conference; a member who follows it lands on Home, which leads to the conference.

// A shared link (?name=, 22 Dec 2026) opens the page with that name on the phone, and its preview in a chat names the
// result: "مصطفى: 15 كبسة على هاتف زمان، 5 لمسات اليوم". The canonical address stays the page without a name.
type Props = LocaleParams & { searchParams: SearchParams };

export async function generateMetadata({ params, searchParams }: Props) {
  const { locale } = await pageLocale(params);
  const seo = pagesDict[locale].seo.clicks;
  const name = cleanName(sp((await searchParams).name));
  const title = name
    ? pagesDict[locale].clicks.shareTitle.replace("{name}", name).replace("{then}", count(locale, "press", pressesFor(name))).replace("{now}", count(locale, "touch", touchesFor(name)))
    : seo.title;
  const meta = pageMetadata({ locale, path: "/how-many-clicks", title, description: seo.description, image: "/media/how-many-clicks/og.jpg", imageWidth: 1200, imageHeight: 630 });
  // og:url names the shared address, not the canonical one: Facebook and LinkedIn read the preview from og:url.
  if (name) meta.openGraph = { ...meta.openGraph, url: `${localeUrl(locale, "/how-many-clicks")}?name=${encodeURIComponent(name)}` };
  return meta;
}

export default async function HowManyClicks({ params, searchParams }: Props) {
  const { locale } = await pageLocale(params);
  const S = pagesDict[locale].clicks;
  const name = cleanName(sp((await searchParams).name));
  // A date or time inside a sentence keeps its own left-to-right order.
  const fill = (tpl: string, values: Record<string, string>) =>
    tpl.split(/(\{\w+\})/).map((part, i) => {
      const v = /^\{(\w+)\}$/.exec(part)?.[1];
      return v && values[v] ? <span key={i} dir="ltr">{values[v]}</span> : part;
    });
  return (
    <div className="bg-[#e9eae6] text-ink">
      <div className="mx-auto max-w-[980px] px-4 pb-10 pt-4 sm:px-5">
        <div className="mb-2 flex justify-start max-md:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/media/how-many-clicks/wordmark.png" alt={S.wordmark} width={306} height={101} className="h-8 w-auto" />
        </div>

        <KeypadGame S={S} locale={locale} name={name} />

        <section className="mt-3 flex flex-wrap items-center justify-between gap-x-9 gap-y-6 border-t-[3px] border-dotted border-mint pt-7 md:mt-7" aria-label={S.confTitle} data-testid="keypad-conference">
          <div className="flex items-center gap-[18px] md:gap-7">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/media/how-many-clicks/lockup.png" alt={S.lockupAlt} width={520} height={608} className="block h-auto w-[112px] md:w-[150px]" />
            <p className="m-0 text-[16px] leading-[1.7]">
              <strong className="text-[19px] font-extrabold text-green-deep">{S.confTitle}</strong>
              <br />
              {fill(S.confDate, { date: "15.1.27" })}
              <br />
              {fill(S.confTime, { from: "9:00", to: "15:00" })}
              <br />
              {S.confWhere}
            </p>
          </div>
          <Link href={`/${locale}/application?for=conference`} className={clsx("btn btn-primary btn-lg max-md:w-full", locale === "ar" && "pb-[3px]")} data-testid="keypad-cta">{S.cta}</Link>
        </section>
      </div>
    </div>
  );
}
