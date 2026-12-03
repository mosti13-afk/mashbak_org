import { Check, Clock } from "lucide-react";
import Link from "next/link";
import { CtaBand, PageHero, programLength } from "@/components/site/sections";
import { tr } from "@/i18n/config";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";

// Ported from H/06-source-code/src/app/[locale]/(site)/our_programs/page.tsx (P3, V2).

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "programs", "/our_programs");
}

export default async function Programs({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const t = siteDict[locale];
  const programs = await repo.listPrograms();
  return (
    <>
      <PageHero a={t.programs.pageTitleA} b={t.programs.pageTitleB} sub={t.programs.pageSub} />
      <section className="container-x pb-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {programs.map((p) => {
            const len = programLength(p, locale);
            return (
              <article key={p.id} id={p.slug} data-testid="program" className="flex min-w-0 flex-col rounded-[24px] border border-line bg-white p-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-[20px] bg-sky p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.icon_url ? <img src={p.icon_url} alt="" className="max-h-full max-w-full object-contain" /> : null}
                  </span>
                  <h2 className="min-w-0"><Link href={`/${locale}/our_programs/${p.slug}`} className="py-2.5 text-[20px] font-bold leading-6 text-navy-ink hover:text-navy" dir="auto">{tr(p.title, locale)}</Link></h2>
                </div>
                <p className="mt-4 line-clamp-4 text-[16px] leading-7 text-ink-2">{tr(p.summary, locale)}</p>
                {p.target_audience.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-[14px] font-bold text-ink-2">{t.programs.forWho}</p>
                    <ul className="space-y-1.5">{p.target_audience.slice(0, 3).map((x, i) => <li key={i} className="flex gap-2 text-[14px] leading-6 text-ink-2"><Check className="mt-1 h-4 w-4 shrink-0 text-green-deep" aria-hidden />{tr(x, locale)}</li>)}</ul>
                  </div>
                )}
                <div className="mt-auto flex items-center justify-between gap-3 pt-5">
                  {len ? <span className="flex items-center gap-1.5 text-[14px] text-ink-2"><Clock className="h-4 w-4" aria-hidden />{len}</span> : <span />}
                  <Link href={`/${locale}/our_programs/${p.slug}`} className="btn btn-outline btn-sm min-h-11" aria-label={`${t.programs.more}: ${tr(p.title, locale)}`}>{t.programs.more}</Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <CtaBand locale={locale} />
    </>
  );
}
