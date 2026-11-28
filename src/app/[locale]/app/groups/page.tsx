import { Users } from "lucide-react";
import Link from "next/link";
import { CommunityTabs } from "@/components/shell/CommunityTabs";
import { Chevron, EmptyState, PageTitle } from "@/components/shell/page";
import { tr } from "@/i18n/config";
import { fmt } from "@/i18n/member";
import guidance from "@/i18n/messages/guidance.json";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { memberTitle } from "@/lib/member-titles";

// Groups inside the community (UX review 13 Nov 2026, item 27): the programs an admin marked as groups, each with its
// members, events and posts. The accountants' forum and the high-tech club start.
// The member count shows from five members (13 Nov 2026: "Members: 0" told visitors the room was empty). The group
// itself stays listed, so that its first members can find it.
const MIN_GROUP = 5;


export const generateMetadata = memberTitle((l) => guidance[l].next.groups.tab);

export default async function Groups({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const N = guidance[locale].next.groups;
  const groups = await repo.listGroups(v.id).catch(() => []);
  const b = `/${locale}/app`;
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={guidance[locale].next.groups.tab} />
      <CommunityTabs base={b} S={S} active="groups" />
      <p className="t-small -mt-2 mb-4 px-1">{N.sub}</p>
      {groups.length ? (
        <div className="list" data-testid="group-list">
          {groups.map((g) => (
            <Link key={g.id} href={`${b}/groups/${g.slug}`} className="row items-start py-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: g.color }} aria-hidden><Users className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="row-title block" dir="auto">{tr(g.title, locale)}</span>
                <span className="row-sub line-clamp-2 block" dir="auto">{tr(g.summary, locale)}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  {g.members >= MIN_GROUP && <span className="badge badge-gray"><bdi>{fmt(N.members, { n: g.members })}</bdi></span>}
                  {g.group_closed !== false && <span className="badge badge-navy">{N.closed}</span>}
                  {g.joined && <span className="badge badge-mint">{N.joined}</span>}
                </span>
              </span>
              <Chevron />
            </Link>
          ))}
        </div>
      ) : <EmptyState title={N.empty} />}
    </div>
  );
}
