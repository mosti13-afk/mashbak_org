import { Plus } from "lucide-react";
import Link from "next/link";
import { Flash } from "@/components/admin/Flash";
import { EventCard } from "@/components/cards";
import { EmptyState } from "@/components/shell/page";
import { Notice, PageHeader, StatusBadge, Tabs } from "@/components/ui";
import { adminDict, fmtA } from "@/i18n/admin";
import { adminTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import guidance from "@/i18n/messages/guidance.json";
import { SubmitButton } from "@/components/ui/client";
import { fmtDate } from "@/lib/format";
import { disconnectCalendarAction } from "@/server/actions/calendar";
import { calendarStatus } from "@/server/calendar/google";

// Admin events (D4), ported from H/06-source-code/src/app/[locale]/admin/events/page.tsx: upcoming and past, drafts
// included, with status badges and the registered and waitlist counts. Cards stack in one column below lg.
export const generateMetadata = adminTitle((t) => t.admin.nav.events);

export default async function AdminEvents({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const when = sp(q.when) === "past" ? "past" : "upcoming";
  const events = await repo.listEvents({ when, includeDrafts: true });
  // What members asked for when no event was scheduled (UX review 13 Nov 2026, item 12)
  const N = guidance[locale].next;
  const topics = (await repo.eventTopicCounts().catch(() => [])).filter((x) => N.topics[x.topic]);
  const b = `/${locale}/admin/events`;
  // Shared calendar invites (PLAN D85): which Google account sends them, and connecting it
  const cal = await calendarStatus();
  const C = A.events.calendar;
  const calResult = sp(q.calendar);
  const calNotice = calResult && calResult in C.results ? C.results[calResult as keyof typeof C.results] : null;
  return (
    <>
      <PageHeader title={t.admin.nav.events}
        actions={<Link href={`${b}/new`} className="btn btn-primary"><Plus className="h-4 w-4" aria-hidden />{t.admin.newEvent}</Link>} />
      <Flash q={q} A={A} />
      {calNotice && <Notice tone={calResult === "ok" || calResult === "off" ? undefined : "red"}>{calNotice}</Notice>}
      <section className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4" data-testid="calendar-card">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-sm font-bold text-navy-ink">{C.title}</p>
          <p className="text-sm text-ink-2">
            {cal.connected
              ? <>{fmtA(C.connected, { date: fmtDate(cal.connectedAt!, locale, { day: "numeric", month: "long" }) })} <bdi dir="ltr" className="inline-block max-w-full break-all">{cal.account}</bdi></>
              : <>{C.notConnected} <bdi dir="ltr" className="inline-block max-w-full break-all">{cal.account}</bdi></>}
          </p>
          {cal.error && <p className="text-sm text-red-700">{C.lost}</p>}
          {cal.connected && !cal.error && cal.failing > 0 && <p className="text-sm text-amber-700">{fmtA(C.failing, { n: cal.failing })}</p>}
          {!cal.configured && <p className="text-xs text-ink-2">{C.setup}</p>}
        </div>
        {cal.configured && (cal.connected && !cal.error ? (
          <form action={disconnectCalendarAction}>
            <input type="hidden" name="locale" value={locale} />
            <SubmitButton className="btn btn-ghost btn-sm max-lg:h-11" confirm={C.disconnectConfirm}>{C.disconnect}</SubmitButton>
          </form>
        ) : (
          <a href={`/api/admin/calendar/start?locale=${locale}`} className="btn btn-outline btn-sm max-lg:h-11" data-testid="calendar-connect">{C.connect}</a>
        ))}
      </section>
      {topics.length > 0 && (
        <div className="card mb-4 p-4" data-testid="topic-votes">
          <p className="text-sm font-bold text-navy-ink">{N.topicsAdmin}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {topics.map((x) => <li key={x.topic} className="badge badge-gray">{N.topics[x.topic]} <bdi dir="ltr">{x.votes}</bdi></li>)}
          </ul>
        </div>
      )}
      <Tabs items={[{ href: b, label: t.events.upcoming, active: when === "upcoming" }, { href: `${b}?when=past`, label: t.events.past, active: when === "past" }]} />
      {events.length ? (
        <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
          {events.map((e) => (
            <div key={e.id} className="min-w-0">
              <div className="relative">
                <EventCard e={e} locale={locale} t={t} href={`${b}/${e.id}`} heading="h2" />
                {e.status !== "published" && (
                  <span className="absolute end-3 top-3"><StatusBadge status={e.status} label={t.admin.statuses[e.status]} /></span>
                )}
              </div>
              <p className="mt-1.5 flex flex-wrap gap-x-4 px-2 text-xs text-ink-2">
                <span>{fmtA(A.events.taken, { n: e.capacity ? `${e.registered_count} / ${e.capacity}` : e.registered_count })}</span>
                {e.waitlist_count ? <span>{fmtA(A.events.waiting, { n: e.waitlist_count })}</span> : null}
              </p>
            </div>
          ))}
        </div>
      ) : <EmptyState title={t.events.noEvents} />}
      {when === "upcoming" && <p className="mt-4 text-xs text-ink-2">{A.events.drafts}</p>}
    </>
  );
}
