import guidance from "@/i18n/messages/guidance.json";
import { PageHero } from "@/components/site/sections";
import { EmptyState, SectionTabs } from "@/components/shell/page";
import { ComingEvent, EventRow } from "@/components/v2";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { comingEvent } from "@/lib/settings";
import { pagesDict } from "@/i18n/pages";
import { pageMetadata, staticPageMetadata } from "@/lib/seo";

// Ported from H/06-source-code/src/app/[locale]/(site)/events/page.tsx (P4, V2). Published events only, members-only
// ones included (decision 14); registration status is not shown on the public site (M3 member pages show it).

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  // The past list is its own page, the record of what Mashbak has held (review 16 Nov 2026, SEO-15)
  if (sp((await searchParams).when) === "past") {
    const s = pagesDict[locale].pastEventsSeo;
    return pageMetadata({ locale, path: "/events?when=past", title: s.title, description: s.description });
  }
  return staticPageMetadata(locale, "events", "/events");
}

export default async function Events({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const when = sp((await searchParams).when) === "past" ? "past" : "upcoming";
  const [events, settings] = await Promise.all([repo.listEvents({ when }), repo.getSettings()]);
  const coming = when === "upcoming" && comingEvent(settings);
  const labels = { registered: t.events.registered, online: t.events.online, waitlist: t.events.waitlisted };
  return (
    <>
      <PageHero narrow a={t.events.title} sub={t.events.sub} />
      <section className="container-x max-w-3xl pb-16">
        <SectionTabs items={[
          { href: `/${locale}/events`, label: t.events.upcoming, active: when === "upcoming" },
          { href: `/${locale}/events?when=past`, label: t.events.past, active: when === "past" },
        ]} />
        {events.length ? (
          <div className="list" data-testid="event-list">{events.map((e) => <EventRow key={e.id} e={e} locale={locale} href={`/${locale}/events/${e.id}`} labels={labels} />)}</div>
        ) : !coming && <EmptyState title={when === "past" ? guidance[locale].empty.noPastEvents : t.events.noEvents} />}
        {/* Coming soon (D101): after the dated events, as the latest on the list; alone when nothing is scheduled */}
        {coming && <ComingEvent locale={locale} apply className={events.length ? "mt-4" : undefined} />}
      </section>
    </>
  );
}
