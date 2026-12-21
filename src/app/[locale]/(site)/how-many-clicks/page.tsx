import clsx from "clsx";
import Link from "next/link";
import { KeypadGame } from "@/components/site/KeypadGame";
import { pagesDict } from "@/i18n/pages";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";

// «كم كبسة لتكتب اسمك؟» (Mustafa, 21 Dec 2026): the clickable old-phone keypad from the conference campaign, on the
// site so the posters and the video can point to it. The page sits on the campaign's paper grey, which the phone photo
// fades into. The conference link takes the way in that the conference card uses (PLAN D122): the application,
// remembered as came_for=conference; a member who follows it lands on Home, which leads to the conference.

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "clicks", "/how-many-clicks");
}

export default async function HowManyClicks({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const S = pagesDict[locale].clicks;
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

        <KeypadGame S={S} locale={locale} />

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
