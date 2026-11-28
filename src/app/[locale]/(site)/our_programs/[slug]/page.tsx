import { Check, Clock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/site/JsonLd";
import { PageHero, programLength } from "@/components/site/sections";
import { tr } from "@/i18n/config";
import { pagesDict } from "@/i18n/pages";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { pageLocale } from "@/lib/page";
import { breadcrumbJsonLd, pageMetadata, programDescription } from "@/lib/seo";

// Ported from H/06-source-code/src/app/[locale]/(site)/our_programs/[slug]/page.tsx (P3, V2). Sessions and duration only where provided (Q28).

type P = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: P) {
  const { locale } = await pageLocale(params);
  const { slug } = await params;
  const p = await repo.getProgram(slug);
  if (!p) return {};
  // A title that says what the program is (SEO-08) and a written description where the summary was cut (SEO-09); a
  // program an admin adds later keeps its name and summary. Its own artwork is the share image (SEO-16); the bundled
  // artwork is 1600x800, an uploaded one has no known size.
  const seo = (pagesDict[locale].programSeo as Record<string, { title: string; description: string } | undefined>)[p.slug];
  const image = p.image_url ?? undefined;
  const bundled = !!image?.startsWith("/media/programs/");
  return pageMetadata({
    locale, path: `/our_programs/${p.slug}`, title: seo?.title || tr(p.title, locale),
    description: seo?.description || programDescription(tr(p.summary, locale), locale),
    image, ...(bundled ? { imageWidth: 1600, imageHeight: 800 } : {}),
  });
}

export default async function ProgramPage({ params }: P) {
  const { locale } = await pageLocale(params);
  const t = siteDict[locale];
  const p = await repo.getProgram((await params).slug);
  if (!p) notFound();
  const len = programLength(p, locale);
  return (
    <>
      <JsonLd data={breadcrumbJsonLd(locale, [[t.nav.programs, "/our_programs"], [tr(p.title, locale), `/our_programs/${p.slug}`]])} />
      <PageHero a={tr(p.title, locale)} sub={tr(p.summary, locale)} back={{ href: `/${locale}/our_programs`, label: t.nav.programs }}>
        {/* The artwork is a logo on a wide white canvas (2:1, no transparency): the frame gives it an edge, otherwise the logo floats */}
        {p.image_url && (
          <span className="inline-block overflow-hidden rounded-[20px] bg-white align-top ring-1 ring-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.image_url} alt="" width={240} height={120} className="h-[120px] w-auto max-w-full object-contain" />
          </span>
        )}
      </PageHero>
      <section className="container-x grid gap-6 pb-16 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 rounded-[24px] border border-line bg-white p-5 sm:p-7">
          <p className="whitespace-pre-line text-[16px] leading-8 text-ink-2">{tr(p.body, locale)}</p>
          {p.benefits.length > 0 && (
            <>
              <h2 className="mb-3 mt-8 t-h2">{t.programs.offers}</h2>
              <ul className="space-y-2">{p.benefits.map((x, i) => <li key={i} className="flex gap-2.5 text-[16px] text-ink-2"><Check className="mt-1.5 h-4 w-4 shrink-0 text-green-deep" aria-hidden />{tr(x, locale)}</li>)}</ul>
            </>
          )}
        </div>
        <aside className="h-fit min-w-0 space-y-4 rounded-[24px] bg-sky p-5 sm:p-6 lg:sticky lg:top-24">
          {p.target_audience.length > 0 && (
            <div>
              <h2 className="mb-2 font-bold text-ink">{t.programs.forWho}</h2>
              <ul className="space-y-1.5">{p.target_audience.map((x, i) => <li key={i} className="flex gap-2 text-[16px] text-ink-2"><Check className="mt-1 h-4 w-4 shrink-0 text-green-deep" aria-hidden />{tr(x, locale)}</li>)}</ul>
            </div>
          )}
          {len && <p className="flex items-center gap-2 text-[14px] text-ink-2" data-testid="program-length"><Clock className="h-4 w-4" aria-hidden />{len}</p>}
          <Link href={`/${locale}/application`} className="btn btn-primary btn-lg w-full">{t.programs.join}</Link>
        </aside>
      </section>
    </>
  );
}
