import { FinalCta, Hero, HomeEvents, HowToJoin, WhatIs } from "@/components/site/landing";
import { JsonLd } from "@/components/site/JsonLd";
import { FaqSection, ProgramsStrip, ReviewsSection } from "@/components/site/sections";
import { landingDict } from "@/i18n/landing";
import { pagesDict } from "@/i18n/pages";
import { repo } from "@/lib/data";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { siteJsonLd, staticPageMetadata } from "@/lib/seo";
import { contact, hero, heroFacts, comingEvent } from "@/lib/settings";

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "home", "/");
}

/* Home (P1, V1, CL-2): 7 sections since the site review of 13 Nov 2026 (10 before, 9.7 phone screens): hero, what
   Mashbak is, events, three success stories, programs, how to join (with the questions), one call to action. The
   "community all year" block is gone and the platform block lives on the About page. Ported from H/06-source-code/src/app/[locale]/(site)/page.tsx, then
   reordered community-first (11 Nov 2026) and shortened after the product review of the same day. */
export default async function Home({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const L = landingDict[locale];
  const [settings, programs, reviews, faqs, events] = await Promise.all([repo.getSettings(), repo.listPrograms(), repo.listReviews(), repo.listFaqs(), repo.listEvents({ when: "upcoming" })]);
  const h = hero(settings);
  // Community faces in the hero: the admin's picks first, then the members behind the success stories (up to 6 shown)
  const faces = [...new Set([...(h.statsAvatars ?? []), ...(reviews.map((r) => r.photo_url).filter(Boolean) as string[])])];
  const c = contact(settings);
  // One Organization and one WebSite for the whole domain, the same on the three home pages (SEO-11, AI-22)
  const [org, site] = siteJsonLd({
    description: pagesDict.ar.seo.about.description, email: c.email || "info@mashbak.org", sameAs: [c.linkedInUrl, c.instagramUrl].filter(Boolean) as string[],
  });

  const facts = heroFacts(settings, locale);
  // No upcoming event: show the latest past ones instead, so the events section is never empty
  const pastEvents = events.length ? [] : (await repo.listEvents({ when: "past" })).slice(0, 3);
  return (
    <>
      <JsonLd data={org} />
      <JsonLd data={site} />
      <Hero locale={locale} L={L} faces={faces} facts={facts} />
      <WhatIs L={L} />
      <HomeEvents events={events.length ? events : comingEvent(settings) ? [] : pastEvents} locale={locale} past={!events.length && !comingEvent(settings)} coming={comingEvent(settings)} />
      {/* Every active story is in the rail: three show at a time and the rest come by swipe or the arrows (decision of
          10 Nov 2026). A limit of three here (13 Nov) left the other stories nowhere on the site (Mostafa, 15 Nov). */}
      <ReviewsSection reviews={reviews} locale={locale} />
      <ProgramsStrip programs={programs} locale={locale} />
      <HowToJoin L={L} />
      {/* D116 (UI-17): two questions and the link to all of them, so the page is shorter on a phone */}
      <FaqSection faqs={faqs} locale={locale} limit={2} more nested />
      <FinalCta L={L} locale={locale} />
    </>
  );
}
