import type { Metadata } from "next";
import { cache } from "react";
import { localeOf } from "@/lib/member-titles";
import { HandHelping, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink, SectionHeader } from "@/components/shell/page";
import { SubmitButton } from "@/components/ui/client";
import { AskRow, EventRow, PersonRow } from "@/components/v2";
import { tr } from "@/i18n/config";
import { fmt, memberDict } from "@/i18n/member";
import engagement from "@/i18n/messages/member-engagement.json";
import guidance from "@/i18n/messages/guidance.json";
import { repo } from "@/lib/data";
import { listLabel } from "@/lib/member-labels";
import { groupTag } from "@/lib/groups";
import { pageLocale } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { setGroupMember } from "@/server/actions/community";

// One group (UX review 13 Nov 2026, item 27): who is in it, its events (events linked to the program) and its posts
// (posts with the group's tag). Joining an open group is one tap and can be undone; a closed group is shown only to
// its members (repo.listGroups), who are added by an admin.
/** One read of the groups per request, shared by the title and the page (A11Y-02: the title is the group's name) */
const loadGroups = cache((viewerId: string) => repo.listGroups(viewerId).catch(() => []));
export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const locale = await localeOf(params);
  const v = await requireMember(locale);
  const { slug } = await params;
  const g = (await loadGroups(v.id)).find((x) => x.slug === slug);
  return g ? { title: tr(g.title, locale) } : notFound();
}

export default async function Group({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, t } = await pageLocale(params);
  const { slug } = await params;
  const M = memberDict[locale];
  const v = await requireMember(locale);
  const N = guidance[locale].next.groups;
  const g = (await loadGroups(v.id)).find((x) => x.slug === slug);
  if (!g) notFound();
  const tag = groupTag(g);
  const [members, events, posts, dropdowns] = await Promise.all([
    repo.groupMembers(g.id).catch(() => []),
    repo.listEvents({ when: "upcoming", viewerId: v.id }).then((es) => es.filter((e) => e.program_id === g.id)).catch(() => []),
    repo.listAsks({ viewerId: v.id, tag, kind: "ask" }).catch(() => []),
    repo.listDropdowns().catch(() => []),
  ]);
  const b = `/${locale}/app`;
  const labels = { registered: t.events.registered, online: t.events.online, waitlist: t.events.waitlisted };
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={`${b}/groups`} label={N.tab} />
      <header className="mb-5">
        <h1 className="t-h1" dir="auto">{tr(g.title, locale)}</h1>
        <p className="mt-1 text-[16px] leading-7 text-ink-2" dir="auto">{tr(g.summary, locale)}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {/* A closed group (the default, 13 Nov 2026) has no join or leave button: the Mashbak team adds its members */}
          {g.group_closed === false ? (
            <form action={setGroupMember}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="program_id" value={g.id} />
              <input type="hidden" name="slug" value={g.slug} />
              <input type="hidden" name="on" value={g.joined ? "0" : "1"} />
              <SubmitButton className={g.joined ? "btn btn-outline" : "btn btn-primary"} >{g.joined ? N.leave : N.join}</SubmitButton>
            </form>
          ) : <span className="badge badge-navy" data-testid="group-closed" title={N.closedSub}><Lock className="h-3 w-3" aria-hidden />{N.closed}</span>}
          <span className="text-[14px] text-ink-2"><bdi>{fmt(N.members, { n: g.members })}</bdi>{g.joined ? ` · ${N.joined}` : ""}</span>
        </div>
      </header>

      {/* 32 px between the sections (UI-11: SectionHeader's first:mt-0 left 0 px), one quiet empty line for each */}
      <div className="space-y-8">
      <section data-testid="group-events">
        <SectionHeader title={N.events} href={`${b}/events`} more={M.home.seeAll} />
        {events.length
          ? <div className="list">{events.map((e) => <EventRow key={e.id} e={e} locale={locale} href={`${b}/events/${e.id}`} labels={labels} />)}</div>
          : <p className="t-small rounded-[20px] border border-dashed border-line bg-white px-4 py-3">{N.noEvents}</p>}
      </section>

      <section data-testid="group-posts">
        <SectionHeader title={N.posts} href={`${b}/asks`} more={M.home.seeAll} />
        <Link href={`${b}/asks/new?kind=ask&tags=${encodeURIComponent(tag)}`} className="mb-3 flex min-h-12 items-center justify-center gap-2 rounded-[20px] bg-sand px-3 text-[16px] font-bold text-sand-ink ring-1 ring-amber-line">
          <HandHelping className="h-5 w-5 shrink-0" aria-hidden />{N.post}
        </Link>
        {posts.length
          ? <div className="list">{posts.slice(0, 10).map((a) => <AskRow key={a.id} a={a} locale={locale} M={M} noName={engagement[locale].asks.noName} />)}</div>
          : <p className="t-small rounded-[20px] border border-dashed border-line bg-white px-4 py-3">{N.noPosts}</p>}
      </section>

      <section data-testid="group-members">
        <SectionHeader title={N.groupMembers} href={`${b}/members`} more={M.home.seeAll} />
        {members.length
          ? <div className="list">{members.slice(0, 30).map((m) => <PersonRow key={m.id} m={m} locale={locale} M={M} field={listLabel(dropdowns, "WORK_SECTOR", m.sector, locale)} city={listLabel(dropdowns, "CITY", m.city, locale)} />)}</div>
          : <p className="t-small rounded-[20px] border border-dashed border-line bg-white px-4 py-3">{N.noMembers}</p>}
      </section>
      </div>
    </div>
  );
}
