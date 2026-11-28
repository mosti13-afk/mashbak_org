import { ContactBlock, CtaBand, PageHero } from "@/components/site/sections";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";

// Ported from H/06-source-code/src/app/[locale]/(site)/contact/page.tsx (P6). Action: src/server/actions/contact.ts.

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "contact", "/contact");
}

export default async function Contact({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const t = siteDict[locale];
  const q = await searchParams;
  const err = sp(q.error);
  const s = await repo.getSettings();
  return (
    <>
      <PageHero a={t.contact.pageTitleA} b={t.contact.pageTitleB} sub={t.contact.pageSub} />
      <section className="container-x pb-14"><ContactBlock s={s} locale={locale} sent={!!sp(q.ok)} error={err === "rate" ? "rate" : err ? "1" : null} /></section>
      <CtaBand locale={locale} />
    </>
  );
}
