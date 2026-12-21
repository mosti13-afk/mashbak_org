import { notFound, redirect } from "next/navigation";
import { EventDetail } from "@/components/EventDetail";
import { SnakeEventCard } from "@/components/site/SnakeEventCard";
import { JsonLd } from "@/components/site/JsonLd";
import { Notice } from "@/components/ui";
import { tr } from "@/i18n/config";
import { pagesDict } from "@/i18n/pages";
import { repo } from "@/lib/data";
import { publicCancelledEvent } from "@/lib/data/pg/public-events";
import { pageLocale } from "@/lib/page";
import { breadcrumbJsonLd, eventDescription, eventJsonLd, eventLang, eventShareImage, pageMetadata } from "@/lib/seo";
import { getViewer } from "@/lib/session";
import { loginPath } from "@/server/actions/back";
import type { EventWithStats } from "@/lib/types";

// Ported from H/06-source-code/src/app/[locale]/(site)/events/[id]/page.tsx (P4, V2, decision 14).
// Review 16 Nov 2026: an event written once has one canonical URL in its own language (SEO-01); the share image is a
// 1200x630 JPEG of the cover (SEO-03); a cancelled event keeps its page and says so (SEO-12).

type P = { params: Promise<{ locale: string; id: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(id: string): Promise<EventWithStats | null> {
  if (!UUID.test(id)) return null;
  const e = await repo.getEvent(id);
  if (e && e.status === "published") return e;
  if (e && e.status === "cancelled") return { ...e, online_url: null };
  return publicCancelledEvent(id);
}

export async function generateMetadata({ params }: P) {
  const { locale } = await pageLocale(params);
  const e = await load((await params).id);
  if (!e) return {};
  // Shared links show the event's own cover photo (covers of published and cancelled events are public: api/media/event)
  // An event written once is described in its own language on every URL (SEO-01), not half in the page's language
  const lang = eventLang(e);
  return pageMetadata({
    locale, path: `/events/${e.id}`, title: tr(e.title, locale), description: eventDescription(e, lang ?? locale), lang, ...eventShareImage(e),
  });
}

export default async function EventPage({ params, searchParams }: P) {
  const { locale, t } = await pageLocale(params);
  const id = (await params).id;
  const e = await load(id);
  if (!e) {
    // A member's app link opened signed out (the proxy adds ?from=app) to an event visitors cannot see, such as a
    // closed group's: sign in and come back to it, instead of a "not found" (code review of PR #40)
    if ((await searchParams)?.from === "app" && UUID.test(id)) redirect(loginPath(locale, `/${locale}/app/events/${id}`));
    notFound();
  }
  const viewer = await getViewer();
  // Members register on the member page (decision 14), which shows every published event this page shows.
  if (viewer && (viewer.status === "active" || viewer.role === "admin")) redirect(`/${locale}/app/events/${e.id}`);
  const cancelled = e.status === "cancelled";
  return (
    <div className="container-x py-6 sm:py-10 lg:pb-16">
      <JsonLd data={eventJsonLd(e, locale)} />
      <JsonLd data={breadcrumbJsonLd(locale, [[t.nav.events, "/events"], [tr(e.title, locale), `/events/${e.id}`]])} />
      {cancelled && (
        <div data-testid="event-cancelled-public" className="mx-auto max-w-3xl"><Notice tone="amber">{pagesDict[locale].eventCancelled}</Notice></div>
      )}
      <EventDetail e={e} locale={locale} t={t} viewer={viewer} backHref={`/${locale}/events`} extra={e.snake_game ? <SnakeEventCard locale={locale} open={false} /> : undefined} />
    </div>
  );
}
