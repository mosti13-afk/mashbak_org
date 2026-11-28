import { JsonLd } from "@/components/site/JsonLd";
import { Faq } from "@/components/site/interactive";
import { CtaBand, PageHero } from "@/components/site/sections";
import { tr } from "@/i18n/config";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";

// Ported from H/06-source-code/src/app/[locale]/(site)/faq/page.tsx (P5). FAQPage JSON-LD (decision 7).

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "faq", "/faq");
}

export default async function FaqPage({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const items = (await repo.listFaqs()).map((f) => ({ q: tr(f.question, locale), a: tr(f.answer, locale) }));
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: locale,
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <>
      <JsonLd data={ld} />
      <PageHero narrow a={siteDict[locale].faq.titleA} />
      <section className="container-x max-w-3xl pb-6"><Faq items={items} level={2} /></section>
      <CtaBand locale={locale} />
    </>
  );
}
