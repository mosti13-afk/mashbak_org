import { count } from "@/i18n/count";
import { AlertTriangle, BarChart3, ChevronLeft, GraduationCap, Inbox, Mail, MessageCircle, UserX, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/shell/page";
import { Notice, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { adminDict, fmtA } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { tr } from "@/i18n/config";
import { needsYou, type AttentionKey } from "@/lib/admin-attention";
import { adminTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { adminAttention } from "@/lib/data/pg/admin-attention";
import { fmtDayMonth, fmtRelative, fmtTileDay, fmtTime } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import type { Locale } from "@/i18n";
import type { MemberHealth } from "@/lib/data/repo";
import type { AnalyticsSummary } from "@/lib/types";
import { seedDefaults } from "@/server/actions/admin";
import guidance from "@/i18n/messages/guidance.json";
import onboarding from "@/i18n/messages/onboarding.json";
import type { AiTopic } from "@/lib/ai-topic";
import { communityInsights, type CommunityInsights } from "@/lib/insights";
import { topicCounts } from "@/server/ai/topics";
import { listLabel } from "@/lib/member-labels";

// Admin overview (D0, D1 page), ported from H/06-source-code/src/app/[locale]/admin/page.tsx. M2 adds the cookieless
// analytics card (decision 5). The tiles, "New event" and the event cards lead to the admin pages: the list includes
// drafts and cancelled events, which have no public page.
export const generateMetadata = adminTitle((t) => t.admin.nav.overview);

export default async function AdminHome({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const [s, apps, events, programs, faqs, reviews, stats, health, attention] = await Promise.all([
    repo.adminStats(), repo.listApplications(), repo.listEvents({ when: "upcoming", includeDrafts: true }),
    repo.listPrograms({ all: true }), repo.listFaqs({ all: true }), repo.listReviews({ all: true }), repo.analyticsSummary(30),
    repo.memberHealth().catch(() => null), adminAttention(),
  ]);
  // Community insights (PLAN D107): totals from the profiles of active members; lib/insights.ts
  const [everyone, dropdowns, ai] = await Promise.all([repo.listAllMembers().catch(() => []), repo.listDropdowns().catch(() => []), repo.aiUsageSummary().catch(() => null)]);
  // What members ask Mashbakni about (PLAN D113): a count per topic, no text and no member
  const topics = await topicCounts(30).catch(() => []);
  const insights = communityInsights(everyone);
  const cmsEmpty = !programs.length && !faqs.length && !reviews.length;
  const b = `/${locale}/admin`;
  const O = opsDict[locale].attention;
  // "Needs you" (ADM-04, 16 Nov 2026): what waits on the team today, in this order, each hidden at zero
  const where: Record<AttentionKey, { href: string; I: typeof Users }> = {
    pending: { href: `${b}/applications`, I: Inbox },
    unreadWa: { href: `${b}/notifications?tab=inbox`, I: MessageCircle },
    deletion: { href: `${b}/members?status=deletion`, I: UserX },
    mentors: { href: `${b}/members#mentor-requests`, I: GraduationCap },
    contact: { href: `${b}/messages`, I: Mail },
  };
  const todo = needsYou(attention);
  return (
    <>
      <PageHeader title={t.admin.nav.overview} />
      {sp(q.seeded) && <Notice>{A.ui.saved}</Notice>}
      {/* ADM-03: failed sends, the first line, only when there are any */}
      {attention.failed7d > 0 && (
        <Link href={`${b}/notifications?tab=log&status=failed`} data-testid="failed-sends"
          className="mb-5 flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[#f3c4bf] bg-[#fdeceb] px-4 py-2.5 text-[14px] font-bold text-[#8f1e18] hover:border-[#8f1e18]">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />{fmtA(O.failed, { n: attention.failed7d })}</span>
          <span className="flex items-center gap-1 underline-offset-2 hover:underline">{O.failedCta}<ChevronLeft className="h-4 w-4 ltr:rotate-180" aria-hidden /></span>
        </Link>
      )}
      {cmsEmpty && (
        <form action={seedDefaults} className="card mb-6 flex flex-wrap items-center justify-between gap-4 border-mint bg-mint-soft/60 p-5">
          <input type="hidden" name="locale" value={locale} />
          <div className="max-w-xl"><p className="font-bold text-navy-ink">{t.admin.seedTitle}</p><p className="text-sm text-ink-2">{t.admin.seedBody}</p></div>
          <SubmitButton className="btn btn-primary">{t.admin.seedCta}</SubmitButton>
        </form>
      )}
      <section aria-labelledby="needs-title" data-testid="needs-you">
        <h2 id="needs-title" className="t-h2 mb-3">{O.title}</h2>
        {todo.length ? (
          <ul className="list">
            {todo.map(({ key, n, urgent }) => {
              const { href, I } = where[key];
              return (
                <li key={key}>
                  <Link href={href} className="row" data-testid={`needs-${key}`}>
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${urgent ? "bg-[#fdeceb] text-[#8f1e18]" : "bg-mint-soft text-navy"}`}><I className="h-5 w-5" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="row-title block whitespace-normal">{O[key]}</span>
                      {urgent && <span className="block text-[14px] font-bold text-[#8f1e18]">{O.deletionLate}</span>}
                    </span>
                    <span className={`text-[20px] font-bold ${urgent ? "text-[#8f1e18]" : "text-navy-ink"}`} dir="ltr">{n}</span>
                    <ChevronLeft className="h-5 w-5 shrink-0 text-mist ltr:rotate-180" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <p className="t-small rounded-[20px] border border-dashed border-line bg-white px-4 py-3 text-ink-2" data-testid="needs-clear">{O.clear}</p>}
      </section>
      <div className="mt-8 grid gap-8 xl:grid-cols-2 [&>*]:min-w-0">
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="t-h2">{t.admin.stats.events}</h2>
            <Link href={`${b}/events/new`} className="btn btn-outline btn-sm max-lg:h-11">{t.admin.newEvent}</Link>
          </div>
          {events.length ? (
            // ADM-04: each upcoming event with its seats taken out of the capacity
            <ul className="list" data-testid="overview-events">
              {events.slice(0, 4).map((e) => {
                const d = fmtDayMonth(e.starts_at, locale);
                return (
                  <li key={e.id}>
                    <Link href={`${b}/events/${e.id}`} className="row">
                      <span className="flex w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-navy py-1.5 text-white">
                        <span className="text-[20px] font-bold leading-none">{d.day}</span>
                        <span className="mt-0.5 text-[12px] font-bold text-mint">{d.month}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="row-title block bidi" dir="auto">{tr(e.title, locale)}</span>
                        <span className="row-sub block">{fmtTileDay(e.starts_at, locale)} · <span dir="ltr">{fmtTime(e.starts_at, locale)}</span></span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-[14px] font-bold text-navy-ink" dir="ltr">{e.capacity ? `${e.registered_count} / ${e.capacity}` : e.registered_count}</span>
                        {e.status !== "published" && <StatusBadge status={e.status} label={t.admin.statuses[e.status]} />}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title={t.common.none} />}
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="t-h2">{t.admin.recentApps}</h2>
            <Link href={`${b}/applications`} className="flex min-h-11 items-center text-[14px] font-bold text-navy hover:underline">{t.common.viewAll}</Link>
          </div>
          {apps.length ? (
            <ul className="list">
              {apps.slice(0, 5).map((a) => (
                <li key={a.id}>
                  <Link href={`${b}/applications?id=${a.id}`} className="row">
                    <div className="min-w-0 flex-1">
                      <p className="row-title bidi" dir="auto">{a.full_name}</p>
                      <p className="row-sub bidi" dir="auto">{a.headline}{a.company ? ` · ${a.company}` : ""} · {count(locale, "year", a.years_experience ?? 0)}</p>
                    </div>
                    <span className="hidden shrink-0 text-[12px] text-ink-2 sm:inline">{fmtRelative(a.created_at, locale)}</span>
                    <StatusBadge status={a.status} label={t.admin.statuses[a.status]} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState title={t.common.none} />}
        </section>
      </div>
      {health && <Health h={health} A={A} locale={locale} usage={[
        // ADM-04: kept here, out of the top of the page
        { l: t.admin.stats.members, v: s.members, href: `${b}/members` },
        { l: t.admin.stats.jobs, v: s.jobs, href: `${b}/jobs` },
        { l: t.admin.stats.connections, v: s.connections },
        { l: t.admin.stats.referrals, v: s.referrals },
      ]} usageTitle={O.usage} />}
      <Insights i={insights} A={A} locale={locale} fieldName={(k) => listLabel(dropdowns, "WORK_SECTOR", k, locale)} ai={ai ? { members: ai.members, calls: ai.calls } : null} topics={topics} />
      <Analytics s={stats} A={A} />
    </>
  );
}

/** How members use the app, last 30 days (member experience review, 13 Nov 2026): numbers as "7 of 12". Emails
 *  opened and tapped are totals only (PLAN D59); no screen shows them per member. */
function Health({ h, A, locale, usage, usageTitle }: { h: MemberHealth; A: (typeof adminDict)["ar"]; locale: Locale; usage: { l: string; v: number; href?: string }[]; usageTitle: string }) {
  const O = A.overview.health;
  const of = (a: number, b: number) => (b > 0 ? O.of.replace("{a}", String(a)).replace("{b}", String(b)) : O.none);
  const tiles = [
    { l: O.activation, v: of(h.activated, h.joined), hint: O.activationHint },
    { l: O.weekly, v: of(h.seen7, h.active) },
    { l: O.answered, v: of(h.answered3, h.requests) },
    { l: O.posts, v: of(h.replied2, h.asks) },
    { l: O.emails, v: of(h.opened, h.emails), hint: h.emails > 0 ? O.emailsHint.replace("{n}", String(h.clicked)) : undefined, id: "email-signal" },
  ];
  return (
    <section className="mt-8" aria-labelledby="health-title" data-testid="member-health">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="health-title" className="t-h2 flex items-center gap-2"><Users className="h-5 w-5 text-green" aria-hidden />{O.title}</h2>
        <p className="text-[12px] leading-5 text-ink-2">{O.sub}</p>
      </div>
      <dl className="card mb-3 grid grid-cols-2 gap-x-4 gap-y-3 p-5 sm:grid-cols-4" aria-label={usageTitle} data-testid="usage-counts">
        {usage.map((u) => (
          <div key={u.l} className="min-w-0">
            <dt className="text-[14px] leading-6 text-ink-2">{u.href ? <Link href={u.href} className="hover:underline">{u.l}</Link> : u.l}</dt>
            <dd className="text-[20px] font-bold text-navy-ink"><bdi dir="ltr">{u.v}</bdi></dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        {tiles.map((x) => (
          <div key={x.l} className="card p-5" data-testid={x.id}>
            <p className="text-[14px] font-bold leading-6 text-ink-2">{x.l}</p>
            <p className="mt-1 text-[20px] font-bold text-navy-ink"><bdi>{x.v}</bdi></p>
            {x.hint && <p className="mt-1 text-[12px] leading-5 text-ink-2">{x.hint}</p>}
          </div>
        ))}
        <div className="card p-5">
          <p className="text-[14px] font-bold leading-6 text-ink-2">{O.event}</p>
          {h.event ? (
            <>
              <p className="mt-1 line-clamp-2 text-[14px] font-bold text-navy-ink" dir="auto">{h.event.title[locale] || h.event.title.ar || ""}</p>
              <dl className="mt-2 space-y-1 text-[14px]">
                <Row k={O.registered} v={<span dir="ltr">{h.event.registered}</span>} />
                <Row k={O.attended} v={<span dir="ltr">{h.event.attended}</span>} />
                <Row k={O.survey} v={h.event.average != null ? <span dir="ltr">{h.event.average.toFixed(1)} ({h.event.answers})</span> : O.none} />
              </dl>
            </>
          ) : <p className="mt-1 text-[14px] text-ink-2">{O.none}</p>}
        </div>
      </div>
    </section>
  );
}

/** Who is in the community and what they wrote on their profiles (PLAN D107): totals only, never a name. */
function Insights({ i, A, locale, fieldName, ai, topics }: { i: CommunityInsights; A: (typeof adminDict)["ar"]; locale: Locale; fieldName: (key: string) => string; ai: { members: number; calls: number } | null; topics: { topic: AiTopic; n: number }[] }) {
  const O = A.overview.insights;
  const OB = onboarding[locale];
  const G = guidance[locale];
  const opt = (q: "goals" | "challenges" | "help", k: number) => (k >= 0 ? OB[q].options[k] ?? O.ownWords : O.ownWords);
  const top = <K,>(rows: { key: K; n: number }[], name: (k: K) => string, max = 6) => rows.slice(0, max).map((r) => ({ k: name(r.key), v: r.n }));
  const js = G.next.jobSearch.options;
  const cards = [
    { id: "insight-fields", title: O.fields, rows: top(i.fields, fieldName) },
    { id: "insight-goals", title: O.goals, rows: top(i.goals, (k) => opt("goals", k)) },
    { id: "insight-challenges", title: O.challenges, rows: top(i.challenges, (k) => opt("challenges", k)) },
    { id: "insight-help", title: O.help, rows: top(i.help, (k) => opt("help", k)) },
    { id: "insight-jobs", title: O.jobs, rows: [{ k: js[0], v: i.jobSearch.yes }, { k: js[1], v: i.jobSearch.maybe }, { k: js[2], v: i.jobSearch.no }, { k: O.unanswered, v: i.jobSearch.unanswered }] },
    { id: "insight-regions", title: O.regions, rows: top(i.regions, (k) => (k === "other" ? O.otherPlace : G.next.regions[k])) },
    { id: "insight-profile", title: O.profile, rows: [{ k: O.profileAvg, v: `${i.profile.average}%` }, { k: O.profileDone, v: i.profile.complete }] },
    { id: "insight-mentors", title: O.mentors, rows: [{ k: O.mentorsOn, v: i.mentors.approved }, { k: O.mentorsAsk, v: i.mentors.requested }, { k: O.mentorsSeek, v: i.mentors.seeking }] },
    ...(ai ? [{ id: "insight-ai", title: O.ai, rows: [{ k: O.aiMembers, v: ai.members }, { k: O.aiCalls, v: ai.calls }] }] : []),
    ...(ai || topics.length ? [{ id: "insight-topics", title: O.topics, rows: topics.map((t) => ({ k: O.topicNames[t.topic], v: t.n })) }] : []),
  ];
  return (
    <section className="mt-8" aria-labelledby="insights-title" data-testid="community-insights">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="insights-title" className="t-h2 flex items-center gap-2"><BarChart3 className="h-5 w-5 text-green" aria-hidden />{O.title}</h2>
        <p className="text-[12px] leading-5 text-ink-2">{O.sub}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        {cards.map((c) => (
          <div key={c.id} className="card p-5" data-testid={c.id}>
            <p className="mb-2 text-[14px] font-bold leading-6 text-ink-2">{c.title}</p>
            {c.rows.length ? (
              <dl className="space-y-1.5 text-[14px]">
                {c.rows.map((r) => <Row key={r.k} k={<span dir="auto">{r.k}</span>} v={<span dir="ltr">{r.v}</span>} />)}
              </dl>
            ) : <p className="text-[14px] text-ink-2">{O.none}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

const pct = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "0%");

function Analytics({ s, A }: { s: AnalyticsSummary; A: (typeof adminDict)["ar"] }) {
  const O = A.overview;
  const devices = s.devices.mobile + s.devices.desktop;
  // The application form has two steps since 10 Nov 2026, so the funnel has no step 3
  const funnel = [
    { l: O.started, n: s.funnel.started },
    { l: O.step2, n: s.funnel.step2 },
    { l: O.submitted, n: s.funnel.submitted },
  ];
  return (
    <section className="mt-8" aria-labelledby="analytics-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="analytics-title" className="t-h2 flex items-center gap-2"><BarChart3 className="h-5 w-5 text-green" aria-hidden />{O.analytics}</h2>
        <p className="text-[12px] leading-5 text-ink-2">{O.cookieless}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
        <div className="card p-5">
          <p className="text-[14px] font-bold leading-6 text-ink-2">{O.views}</p>
          <p className="mt-1 text-[28px] font-bold leading-none text-navy-ink" dir="ltr">{s.views}</p>
          <p className="mt-4 text-[14px] font-bold leading-6 text-ink-2">{O.devices}</p>
          <dl className="mt-1 space-y-1 text-[14px]">
            <Row k={O.mobile} v={<span className="inline-flex items-baseline gap-1"><span dir="ltr">{s.devices.mobile}</span><span className="text-ink-2" dir="ltr">({pct(s.devices.mobile, devices)})</span></span>} />
            <Row k={O.desktop} v={<span className="inline-flex items-baseline gap-1"><span dir="ltr">{s.devices.desktop}</span><span className="text-ink-2" dir="ltr">({pct(s.devices.desktop, devices)})</span></span>} />
          </dl>
        </div>
        <List title={O.topPages} empty={O.noData} rows={s.topPaths.slice(0, 5).map((p) => ({ k: p.path, v: p.views }))} />
        <div className="card p-5">
          <p className="mb-2 text-[14px] font-bold leading-6 text-ink-2">{O.funnel}</p>
          <dl className="space-y-1.5 text-[14px]">
            {funnel.map((f, i) => (
              // UI-03: the gap sits on the parent, never as a margin on a dir="ltr" child (it landed on the wrong side)
              <Row key={f.l} k={f.l} v={<span className="inline-flex items-baseline gap-1"><span dir="ltr">{f.n}</span>{i > 0 && <span className="text-ink-2" dir="ltr">({pct(f.n, s.funnel.started)})</span>}</span>} />
            ))}
          </dl>
        </div>
        <List title={O.referrers} empty={O.noData} rows={s.referrers.slice(0, 5).map((r) => ({ k: r.host, v: r.views }))} />
      </div>
    </section>
  );
}

function Row({ k, v }: { k: ReactNode; v: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-3"><dt className="min-w-0 text-ink-2">{k}</dt><dd className="shrink-0 font-bold text-navy-ink">{v}</dd></div>;
}

function List({ title, rows, empty }: { title: string; rows: { k: string; v: number }[]; empty: string }) {
  return (
    <div className="card p-5">
      <p className="mb-2 text-[14px] font-bold leading-6 text-ink-2">{title}</p>
      {rows.length ? (
        <ol className="space-y-1.5 text-[14px]">
          {rows.map((r) => (
            <li key={r.k} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-mono text-[12px] text-ink" dir="ltr" title={r.k}>{r.k}</span>
              <span className="shrink-0 font-bold text-navy-ink" dir="ltr">{r.v}</span>
            </li>
          ))}
        </ol>
      ) : <p className="text-[14px] text-ink-2">{empty}</p>}
    </div>
  );
}
