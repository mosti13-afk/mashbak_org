import type { Metadata } from "next";
import { cache } from "react";
import { localeOf } from "@/lib/member-titles";
import { QrCode } from "lucide-react";
import { notFound } from "next/navigation";
import { EventDetail, type RegNotice } from "@/components/EventDetail";
import { AttendEventCard } from "@/components/site/AttendEventCard";
import { SnakeEventCard } from "@/components/site/SnakeEventCard";
import { PersonRow } from "@/components/v2";
import { GoingCard } from "@/components/app/Going";
import { GOING_MIN } from "@/lib/going";
import { communityDict, memberDict } from "@/i18n/member";
import guidance from "@/i18n/messages/guidance.json";
import { EventSurvey } from "@/components/app/EventSurvey";
import { repo } from "@/lib/data";
import { myEventTable } from "@/lib/data/pg/event-tables";
import { fieldLabel, listLabel } from "@/lib/member-labels";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";

// Member event page with registration and the QR ticket (A9, M7, decisions 5 and 6),
// ported from H/06-source-code/src/app/[locale]/app/events/[id]/page.tsx.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOTICES: RegNotice[] = ["registered", "waitlist", "full", "closed", "cancelled", "deadline"];

/** Outside the component so the render stays pure (react-hooks/purity). */
const hasEnded = (iso: string) => Date.parse(iso) <= Date.now();

/** One read of the event per request, shared by the title and the page (A11Y-02: the title is the event's name) */
const loadEvent = cache((id: string, viewerId: string) => (UUID.test(id) ? repo.getEvent(id, viewerId) : Promise.resolve(null)));
export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const locale = await localeOf(params);
  const v = await requireMember(locale);
  const e = await loadEvent((await params).id, v.id);
  return e ? { title: e.title[locale] || e.title.ar || "" } : notFound();
}

export default async function AppEvent({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const v = await requireMember(locale);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const e = await loadEvent(id, v.id);
  // R24: a cancelled event stays visible to a member who held a registration (getEvent returns it to them), with a notice
  const heldCancelled = e?.status === "cancelled" && !!e.my_registration;
  if (!e || (e.status !== "published" && !heldCancelled && v.role !== "admin")) notFound();
  const q = await searchParams;
  const reg = sp(q.reg);
  const notice = NOTICES.find((n) => n === reg) ?? null;
  // The survey after the event (Mostafa, 13 Nov 2026): for members who were registered or checked in, once it ended
  const st = e.my_registration?.status;
  const surveyOpen = hasEnded(e.ends_at) && (st === "registered" || st === "attended");
  const answer = surveyOpen ? await repo.mySurvey(v.id, e.id).catch(() => null) : null;
  // Who came (Mostafa, 13 Nov 2026: everyone who attended is listed), for the members who came, for 14 days after
  // the event; the database decides who is listed and who may see the list (event_attendees, migration 0012)
  const attendees = surveyOpen ? await repo.eventAttendees(e.id).catch(() => []) : [];
  const dropdowns = attendees.length ? await repo.listDropdowns().catch(() => []) : [];
  const H = guidance[locale].hub.attendees;
  // A door helper of this event (13 Nov 2026) gets the way to the door page; admins use Admin
  const door = v.role !== "admin" && (await repo.atDoor(e.id).catch(() => false));
  // Who's coming (D124): from the 3rd registration, on an upcoming published event
  const upcoming = e.status === "published" && !hasEnded(e.ends_at);
  const going = upcoming && e.registered_count >= GOING_MIN ? await repo.eventGoing(e.id, v.id).catch(() => []) : [];
  const mine = e.my_registration?.status === "registered" || e.my_registration?.status === "attended";
  // The table number on the ticket, once the member is checked in (D127); the ticket never fails because of it
  const table = mine ? await myEventTable(e.id).catch(() => undefined) : undefined;
  return (
    <>
      <EventDetail e={e} table={table} locale={locale} t={t} viewer={v} backHref={`/${locale}/app/events`} member={{ C: communityDict[locale], notice }}
        going={upcoming && e.registered_count >= GOING_MIN && <GoingCard people={going} total={e.registered_count} viewer={v} viewerCounted={mine} locale={locale} href={`/${locale}/app/events/${e.id}/going`} />}
        extra={(door || e.snake_game) && (
          <>
          {/* The event with the game is the conference, the one the story card is about (as on /attending) */}
          {e.snake_game && mine && upcoming && <AttendEventCard locale={locale} />}
          {e.snake_game && <SnakeEventCard locale={locale} open={mine && upcomingish(e.ends_at)} />}
          {door && <div className="mt-6">
            {/* A full page load, not an in-app move: the door page then has its own camera permission, so the scanner opens
                without a reload (D97) */}
            <a href={`/${locale}/app/events/${e.id}/door`} className="btn btn-secondary w-full sm:w-auto" data-testid="door-link">
              <QrCode className="h-4 w-4" aria-hidden />{guidance[locale].next.door.title}
            </a>
          </div>}
          </>
        )} />
      {surveyOpen && <EventSurvey eventId={e.id} locale={locale} C={guidance[locale].next.survey} answer={answer} notice={sp(q.survey)} />}
      {attendees.length > 0 && (
        <section className="mx-auto mt-8 max-w-3xl" data-testid="event-attendees">
          <h2 className="t-h2">{H.title} <span className="text-[14px] font-normal text-ink-2" dir="ltr">({attendees.length})</span></h2>
          <p className="t-small mb-3 mt-1">{H.sub}</p>
          <div className="list">{attendees.map((m) => <PersonRow key={m.id} m={m} locale={locale} M={memberDict[locale]} field={fieldLabel(dropdowns, m, locale)} city={listLabel(dropdowns, "CITY", m.city, locale)} />)}</div>
        </section>
      )}
    </>
  );
}

/** The game stays open for a day after the event ends (snake_my_event, migration 0057). */
const upcomingish = (endsAt: string) => Date.parse(endsAt) > Date.now() - 86_400_000;
