import { seatNote } from "@/i18n/count";
import guidance from "@/i18n/messages/guidance.json";
import clsx from "clsx";
import { CalendarDays, Check, MapPin, Users } from "lucide-react";
import Link from "next/link";
import { EventCover } from "@/components/EventCover";
import { voteEventTopic } from "@/server/actions/community";
import { EmptyState, PageTitle } from "@/components/shell/page";
import { ComingEvent, EventRow } from "@/components/v2";
import { shellDict } from "@/i18n/shell";
import { tr } from "@/i18n/config";
import { repo } from "@/lib/data";
import { comingEvent } from "@/lib/settings";
import { fmtDate, fmtTime } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import type { EventWithStats } from "@/lib/types";
import { memberTitle } from "@/lib/member-titles";

// Member events (A9, M7), ported from H/06-source-code/src/app/[locale]/app/events/page.tsx.
// Cancelled registrations count as none; the past tab marks only the events the member attended.

export const generateMetadata = memberTitle((l) => shellDict[l].events);

export default async function AppEvents({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const q = await searchParams;
  // Two choices only since 17 Nov 2026 (PLAN D91, Mostafa): Upcoming and Past; older ?f=near and ?f=mine links show Upcoming
  const past = sp(q.f) === "past";
  const f = past ? "past" : "upcoming";
  const events = (await repo.listEvents({ when: past ? "past" : "upcoming", viewerId: v.id })).map((e): EventWithStats => {
    const st = e.my_registration?.status;
    const keep = past ? st === "attended" : st === "registered" || st === "waitlist" || st === "attended";
    return keep ? e : { ...e, my_registration: null };
  });
  const list = events;
  const coming = !past && comingEvent(await repo.getSettings());
  const b = `/${locale}/app`;
  // Product decision 10 Nov 2026: the next upcoming event leads the page as a large card with the registration call.
  const lead = !past ? list[0] : undefined;
  const rest = lead ? list.slice(1) : list;
  const leadSt = lead?.my_registration?.status;
  const seats = lead?.capacity != null ? Math.max(0, lead.capacity - lead.registered_count) : null;
  const G = guidance[locale];
  // Nothing scheduled: the member's votes on the next topic and the last event with its recap
  const quiet = !past && f === "upcoming" && events.length === 0;
  const voted = quiet ? await repo.myEventTopicVotes(v.id).catch(() => []) : [];
  const last = quiet ? (await repo.listEvents({ when: "past", viewerId: v.id }).catch(() => [])).sort((a, z) => z.starts_at.localeCompare(a.starts_at))[0] ?? null : null;
  const GOING_FROM = 5;
  const labels = { registered: past ? t.events.attended : t.events.registered, online: t.events.online, waitlist: t.events.waitlisted };
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={S.events} />
      {/* Links, not toggles: aria-current instead of the shared FilterChips' aria-pressed (axe aria-allowed-attr), 44 px targets */}
      <nav className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label={S.events}>
        {[
          { href: `${b}/events`, label: t.events.upcoming, on: !past },
          { href: `${b}/events?f=past`, label: t.events.past, on: past },
        ].map((i) => <Link key={i.href} href={i.href} aria-current={i.on ? "page" : undefined} className={clsx("chip h-11 px-4 text-[14px]", i.on && "chip-on")}>{i.label}</Link>)}
      </nav>
      {/* Coming soon (D101): alone at the top when nothing is scheduled, after the dated events otherwise (it is the latest) */}
      {coming && !lead && <ComingEvent locale={locale} className="mb-4" />}
      {lead && (
        // On a wide screen the photo sits beside the text at a fixed height (Mostafa, 17 Nov 2026: one event filled the
        // whole screen); on a phone it stays above, a little lower than before
        <Link href={`${b}/events/${lead.id}`} data-testid="event-lead" className="mb-4 block overflow-hidden rounded-[20px] bg-navy text-white transition-shadow hover:shadow-[var(--shadow-float)] md:flex md:items-stretch">
          {/* Beside the text on a wide screen the photo takes its own shape at the card's height (Mostafa, 15 Dec 2026: no
              bands or corners around it), between 4:5 and 2:1 and never more than half the card */}
          {lead.cover_url && <EventCover src={lead.cover_url} size="card" className="max-h-[260px] md:max-h-none md:min-h-[240px] md:w-auto md:max-w-[50%] md:shrink-0" />}
          <span className="flex min-w-0 flex-1 flex-col justify-center p-5 sm:p-6">
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-white/85">
              <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4 shrink-0 text-mint" aria-hidden />{fmtDate(lead.starts_at, locale, { weekday: "long", day: "numeric", month: "long" })} · <bdi dir="ltr">{fmtTime(lead.starts_at, locale)}</bdi></span>
              <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0 text-mint" aria-hidden />{lead.is_online ? t.events.online : tr(lead.location, locale)}</span>
            </span>
            <span className="mt-2 block text-balance text-[20px] font-bold leading-8 lg:text-[28px] lg:leading-9">{tr(lead.title, locale)}</span>
            <span className="mt-4 flex flex-wrap items-center gap-3">
              <span className="btn btn-mint">{leadSt === "waitlist" ? t.events.waitlisted : leadSt ? t.events.registered : seats === 0 ? t.events.joinWaitlist : t.events.register}</span>
              {!leadSt && !!seats && seatNote(locale, lead.capacity, lead.registered_count) && <span className="text-[14px] text-white/85">{seatNote(locale, lead.capacity, lead.registered_count)}</span>}
              {/* D116 (UI-15): how many are coming, as a number only (who registered stays private, D50), from five up */}
              {lead.registered_count >= GOING_FROM && <span className="flex items-center gap-1.5 text-[14px] text-white/85" data-testid="event-going"><Users className="h-4 w-4 text-mint" aria-hidden />{t.events.goingCount.replace("{n}", String(lead.registered_count))}</span>}
            </span>
          </span>
        </Link>
      )}
      {rest.length ? <div className="list">{rest.map((e) => <EventRow key={e.id} e={e} locale={locale} href={`${b}/events/${e.id}`} labels={labels} />)}</div>
        : !lead && (past
          ? <EmptyState title={G.empty.noPastEvents} />
          : f === "upcoming" ? (
            /* Nothing scheduled: what should the next event be about, and what the last one was (from the home page, 13 Nov 2026) */
            <>
              <div className="rounded-[20px] border border-line bg-white p-4" data-testid="event-topics" id="event-topics">
                <p className="text-[16px] font-bold leading-6 text-navy-ink">{G.next.noEvents}</p>
                {sp(q.topic) ? <p role="status" className="mt-2 text-[14px] text-green-deep">{G.next.topicThanks}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {G.next.topics.map((topic, i) => (
                    <form key={topic} action={voteEventTopic}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="topic" value={i} />
                      <button disabled={voted.includes(i)} aria-pressed={voted.includes(i)} className="flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[14px] text-ink hover:border-navy disabled:border-navy disabled:bg-mint-soft disabled:font-bold disabled:text-navy">
                        {voted.includes(i) && <Check className="h-4 w-4" aria-hidden />}{topic}
                      </button>
                    </form>
                  ))}
                </div>
              </div>
              {last && (
                <>
                  <p className="list-label">{G.next.lastEvent}</p>
                  <div className="list"><EventRow e={last} locale={locale} href={`${b}/events/${last.id}`} labels={labels} /></div>
                  {!!last.recap?.trim() && <p className="mt-2 line-clamp-3 px-1 text-[14px] leading-6 text-ink-2" dir="auto" data-testid="last-recap">{last.recap}</p>}
                </>
              )}
            </>
          )
          : <EmptyState title={t.events.noEvents} text={G.empty.events} action={<Link href={`${b}/events?f=past`} className="btn btn-secondary">{G.empty.eventsPast}</Link>} />)}
      {coming && lead && <ComingEvent locale={locale} className="mt-4" />}
    </div>
  );
}
