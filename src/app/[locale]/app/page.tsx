import { Circle, CircleCheck, Inbox } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { snoozeProfileChecklist } from "@/app/actions";
import { Chevron, EmptyState, SectionHeader } from "@/components/shell/page";
import { Avatar } from "@/components/ui";
import { EventRow, JobRow, PersonRow } from "@/components/v2";
import { fit } from "@/lib/match";
import { CHECKLIST_COOKIE, isChecklistSnoozed, profileChecklist } from "@/lib/profile-checklist";
import { fmt, memberDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { displayName, fmtRelative } from "@/lib/format";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { requireMember } from "@/lib/session";

function dayHash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

export default async function Home({ params }: LocaleParams) {
  const { locale, t } = await pageLocale(params);
  const M = memberDict[locale];
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const b = `/${locale}/app`;
  const followed = await repo.followedCompanyIds(v.id);
  const [jobsFollow, jobsAll, refs, cons, members, events] = await Promise.all([
    followed.length ? repo.listJobs({ viewerId: v.id, companyIds: followed, limit: 8 }) : Promise.resolve([]),
    repo.listJobs({ viewerId: v.id, limit: 30 }),
    repo.listMyReferrals(v.id),
    repo.listConnections(v.id),
    repo.listMembers({ viewerId: v.id, chats: true }),
    repo.listEvents({ when: "upcoming", viewerId: v.id }),
  ]);
  // opportunities: followed companies first, otherwise jobs where a member can help
  const pool = [...new Map([...jobsFollow, ...jobsAll].filter((j) => j.is_open !== false).map((j) => [j.id, j])).values()];
  const ranked = pool.map((j) => ({ j, ...fit(j, v, followed, locale) })).sort((a, z) => z.score - a.score);
  const jobs = ranked.slice(0, 3);
  const waiting = [
    ...refs.filter((r) => r.direction === "incoming" && r.status === "pending").map((r) => ({ id: r.id, who: r.requester, kind: M.requests.referral, what: `${r.job.title} · ${r.job.company}`, at: r.created_at })),
    ...cons.filter((c) => c.direction === "incoming" && c.status === "pending").map((c) => ({ id: c.id, who: c.other, kind: M.requests.chat, what: c.message, at: c.created_at })),
  ];
  const day = new Date().toISOString().slice(0, 10);
  const people = members.filter((m) => !m.connection)
    .map((m) => ({ m, k: dayHash(`${v.id}|${day}|${m.id}`) * (m.sector && m.sector === v.sector ? 1.6 : 1) * (m.help_offers?.length ? 1.3 : 1) }))
    .sort((a, z) => z.k - a.k).slice(0, 3).map((x) => x.m);
  const stats = await repo.memberStats(people.map((p) => p.id));
  const next = events[0];
  const first = displayName(v, locale).split(" ")[0];
  const checklist = profileChecklist(v);
  const showChecklist = !checklist.complete && !isChecklistSnoozed((await cookies()).get(CHECKLIST_COOKIE)?.value, v.id);

  return (
    <div>
      <header className="mb-6">
        <h1 className="t-h1">{fmt(M.home.hello, { name: first })}</h1>
        <p className="mt-1 text-[15px] text-ink-2">{M.home.sub}</p>
      </header>

      {showChecklist && (
        <section aria-labelledby="checklist-title" className="mb-6 rounded-[20px] bg-white p-4 ring-1 ring-line sm:p-5">
          <div className="flex items-start gap-3">
            <span className="min-w-0 flex-1">
              <h2 id="checklist-title" className="text-[17px] font-bold leading-6 text-ink">{M.home.checklist.title}</h2>
              <p className="mt-1 text-[14px] leading-6 text-ink-2">{M.home.checklist.sub}</p>
            </span>
            <span className="shrink-0 rounded-full bg-mint-soft px-2.5 py-1 text-[13px] font-bold text-navy">{fmt(M.home.checklist.progress, { n: checklist.doneCount, total: checklist.total })}</span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-haze" aria-hidden>
            <div className="h-full rounded-full bg-navy" style={{ width: `${(checklist.doneCount / checklist.total) * 100}%` }} />
          </div>
          <ul className="mt-3 divide-y divide-line">
            {checklist.steps.map((s) => (
              <li key={s.key}>
                {s.done ? (
                  <span className="flex items-center gap-3 py-3 text-[15px] text-mist">
                    <CircleCheck className="h-5 w-5 shrink-0 text-green-deep" strokeWidth={2} />
                    <span className="min-w-0 flex-1 line-through">{M.home.checklist[s.key]}</span>
                    <span className="sr-only">{M.home.checklist.done}</span>
                  </span>
                ) : (
                  <Link href={`${b}/profile#${s.anchor}`} className="flex items-center gap-3 py-3 text-[15px] font-medium text-ink hover:text-navy">
                    <Circle className="h-5 w-5 shrink-0 text-mist" strokeWidth={2} />
                    <span className="min-w-0 flex-1">{M.home.checklist[s.key]}</span>
                    <Chevron />
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <form action={snoozeProfileChecklist} className="mt-1 flex justify-end">
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="rounded-full px-3 py-1.5 text-[13px] font-medium text-ink-2 hover:bg-haze">{M.home.checklist.later}</button>
          </form>
        </section>
      )}

      <div className="grid gap-x-8 lg:grid-cols-[1.35fr_1fr] [&>*]:min-w-0">
        <div>
          {waiting.length > 0 && (
            <>
              <SectionHeader title={S.needsYou} href={`${b}/activity`} more={M.home.seeAll} />
              <div className="list mb-2">
                {waiting.slice(0, 3).map((x) => (
                  <Link key={x.id} href={`${b}/activity`} className="row">
                    <Avatar src={x.who.avatar_url} name={displayName(x.who, locale)} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[12px] text-green-deep"><Inbox className="h-3.5 w-3.5" />{x.kind} · {fmtRelative(x.at, locale)}</span>
                      <span className="row-title block">{displayName(x.who, locale)}</span>
                      <span className="row-sub block" dir="auto">{x.what}</span>
                    </span>
                    <Chevron />
                  </Link>
                ))}
              </div>
            </>
          )}

          <SectionHeader title={jobsFollow.length ? M.home.jobsFollow : M.jobs.title} href={`${b}/jobs`} more={M.home.seeAll} />
          {jobs.length ? <div className="list">{jobs.map(({ j, reason }) => <JobRow key={j.id} j={j} locale={locale} M={M} reason={reason} />)}</div>
            : <EmptyState title={M.jobs.empty} />}
        </div>

        <div>
          {next && (
            <>
              <SectionHeader title={M.home.events} href={`${b}/events`} more={M.home.seeAll} />
              <div className="list">
                <EventRow e={next} locale={locale} href={`${b}/events/${next.id}`} labels={{ registered: t.events.registered, online: t.events.online, waitlist: t.events.waitlisted }} />
              </div>
            </>
          )}
          {people.length > 0 && (
            <>
              <SectionHeader title={M.home.meet} href={`${b}/members`} more={M.home.seeAll} />
              <div className="list">{people.map((m) => <PersonRow key={m.id} m={m} locale={locale} M={M} stats={stats[m.id]} />)}</div>
              <p className="t-small mt-2 px-1">{M.home.meetSub}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
