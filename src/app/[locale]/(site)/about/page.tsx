import Link from "next/link";
import { VideoCard } from "@/components/site/interactive";
import { Community, Platform } from "@/components/site/landing";
import { Stations } from "@/components/site/brand";
import { CtaBand, PageHero } from "@/components/site/sections";

// Ported from H/06-source-code/src/app/[locale]/(site)/about/page.tsx (P2). Video ships in the image (M2 decision 6).
import { landingDict } from "@/i18n/landing";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { heroFacts, sectionTitle, txt } from "@/lib/settings";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "about", "/about");
}

export default async function About({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const t = siteDict[locale];
  const s = await repo.getSettings();
  const ab = s.ABOUT_PLATFORM_SECTION ?? {};
  const facts = heroFacts(s, locale);
  return (
    <>
      <PageHero a={sectionTitle(ab, locale) || t.about.titleA} sub={txt(ab.description, locale)}>
        <Link href={`/${locale}/application`} className="btn btn-primary btn-lg">{t.apply}</Link>
      </PageHero>

      <section className="container-x pb-16 md:pb-24">
        <div className="grid items-center gap-8 rounded-[24px] bg-sky p-4 sm:p-8 lg:grid-cols-[1fr_1.2fr] lg:gap-12">
          <div className="px-2">
            <h2 className="t-h2">{t.about.cardTop}</h2>
            <p className="mt-3 text-[16px] leading-8 text-ink-2">{t.about.body.replace("{companies}", facts.companies.replace(/\D/g, "") || "300")}</p>
          </div>
          {/* The community video is back in this card (Mostafa, 14 Nov 2026); it loads only when played */}
          <VideoCard src="/videos/mashbek-intro.mp4" poster="/media/home/video-poster-960.webp" label={t.about.video}
            transcript={{ title: t.about.transcriptTitle, note: t.about.transcriptNote, lines: t.about.transcript }} />
        </div>
      </section>

      {/* 28 Nov 2026 (pre-launch review, approved by Mostafa): the principles, vision and mission, "what sets Mashbak
          apart" and values blocks left this page. Together they were the outline of any company brochure, and the
          same few abstract words carried all four. In their place: the five stations every Mashbak program belongs
          to. The four settings (PRINCIPLES_SECTION, VISION_MISSION_SECTION, WHY_MASHBEK_SECTION, OUR_VALUES_SECTION)
          stay in the database and in Admin, untouched. */}
      <Stations title={t.about.stations.title} sub={t.about.stations.sub} items={t.about.stations.items} />

      {/* From the home page (site review, 13 Nov 2026): the community block and the platform. The video plays in the
          first card of this page, so the community block shows the gathering photo here. */}
      <Community locale={locale} facts={facts} photo />
      <Platform L={landingDict[locale]} locale={locale} />
      <CtaBand locale={locale} />
    </>
  );
}
