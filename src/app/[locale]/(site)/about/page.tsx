import { Picture } from "@/components/site/Picture";
import Link from "next/link";
import { VideoCard } from "@/components/site/interactive";
import { Community, Platform } from "@/components/site/landing";
import { CtaBand, PageHero, SafeSvg, SectionHead } from "@/components/site/sections";

// Ported from H/06-source-code/src/app/[locale]/(site)/about/page.tsx (P2). Video ships in the image (M2 decision 6).
import { tr } from "@/i18n/config";
import { landingDict } from "@/i18n/landing";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { heroFacts, sectionTitle, txt, type Section } from "@/lib/settings";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";

type L = Record<string, string>;

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "about", "/about");
}

export default async function About({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const t = siteDict[locale];
  const s = await repo.getSettings();
  const ab = s.ABOUT_PLATFORM_SECTION ?? {};
  const pr = s.PRINCIPLES_SECTION ?? {};
  const vm = s.VISION_MISSION_SECTION ?? {};
  const va = s.OUR_VALUES_SECTION ?? {};
  const why = s.WHY_MASHBEK_SECTION ?? {};
  const head = (x: Section) => ({ a: sectionTitle(x, locale), desc: txt(x.description, locale) });
  return (
    <>
      <PageHero a={sectionTitle(ab, locale) || t.about.titleA} sub={txt(ab.description, locale)}>
        <Link href={`/${locale}/application`} className="btn btn-primary btn-lg">{t.apply}</Link>
      </PageHero>

      <section className="container-x pb-16 md:pb-24">
        <div className="grid items-center gap-8 rounded-[32px] bg-sky p-4 sm:p-8 lg:grid-cols-[1fr_1.2fr] lg:gap-12">
          <div className="px-2">
            <h2 className="t-h2">{t.about.cardTop}</h2>
            <p className="mt-3 text-[16px] leading-8 text-ink-2">{t.about.body}</p>
          </div>
          {/* The community video is back in this card (Mostafa, 14 Nov 2026); it loads only when played */}
          <VideoCard src="/videos/mashbek-intro.mp4" poster="/media/home/video-poster-960.webp" label={t.about.video} />
        </div>
      </section>

      {!!pr.cards?.length && (
        <section className="bg-white pb-16 md:pb-24">
          <div className="container-x">
            <SectionHead {...head(pr)} center={false} />
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {pr.cards.map((c: { iconSvg?: string; title: L; description: L; subDescription: L }, i: number) => (
                <article key={i} className="rounded-[24px] border border-line bg-white p-6">
                  <span className="grid h-12 w-12 place-items-center rounded-[14px] bg-mint-soft text-navy"><SafeSvg svg={c.iconSvg} className="h-6 w-6" /></span>
                  <h3 className="mt-5 text-[20px] font-bold text-navy-ink">{tr(c.title, locale)}</h3>
                  <p className="mt-2 text-[16px] leading-7 text-ink-2">{tr(c.description, locale)}</p>
                  {c.subDescription && <p className="mt-3 text-[14px] leading-6 text-ink-2">{tr(c.subDescription, locale)}</p>}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {!!vm.blocks?.length && (
        <section className="bg-sky py-16 md:py-24">
          <div className="container-x">
            <SectionHead {...head(vm)} center={false} />
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {vm.blocks.map((bl: { key: string; iconSvg?: string; title: L; description: L; image?: string }, i: number) => (
                <article key={bl.key ?? i} className="overflow-hidden rounded-[24px] bg-white ring-1 ring-line">
                  {bl.image && <Picture src={bl.image} sizes="(min-width: 768px) 560px, 100vw" alt="" className="aspect-[2/1] w-full object-cover" loading="lazy" />}
                  <div className="p-6">
                    <h3 className="flex items-center gap-2.5 t-h2"><SafeSvg svg={bl.iconSvg} className="h-5 w-5 text-mint" />{tr(bl.title, locale)}</h3>
                    <p className="mt-3 text-[16px] leading-8 text-ink-2">{tr(bl.description, locale)}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {!!why.cards?.length && (
        <section className="bg-white py-16 md:py-24">
          <div className="container-x">
            <SectionHead {...head(why)} center={false} />
            <div className="list mt-8 md:grid md:grid-cols-2 md:divide-y-0">
              {why.cards.map((c: { iconSvg?: string; title: L; description: L }, i: number) => (
                <div key={i} className="row items-start py-5 md:border-b md:border-line">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-mint-soft text-navy"><SafeSvg svg={c.iconSvg} className="h-5 w-5" /></span>
                  <span><span className="row-title">{tr(c.title, locale)}</span><span className="mt-1 block text-[16px] leading-7 text-ink-2">{tr(c.description, locale)}</span></span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {!!va.values?.length && (
        <section className="bg-white pb-8">
          <div className="container-x">
            <SectionHead {...head(va)} center={false} />
            <div className="mt-6 flex flex-wrap gap-2.5">
              {va.values.map((v: { iconSvg?: string; label: L }, i: number) => (
                <span key={i} className="inline-flex h-11 items-center gap-2 rounded-full bg-sky px-4 text-[16px] font-bold text-navy-ink">
                  <SafeSvg svg={v.iconSvg} className="h-4 w-4 text-mint" />{tr(v.label, locale)}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* From the home page (site review, 13 Nov 2026): the community block and the platform. The video plays in the
          first card of this page, so the community block shows the gathering photo here. */}
      <Community locale={locale} facts={heroFacts(s, locale)} photo />
      <Platform L={landingDict[locale]} locale={locale} />
      <CtaBand locale={locale} />
    </>
  );
}
