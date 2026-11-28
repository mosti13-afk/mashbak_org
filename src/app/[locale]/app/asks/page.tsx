import { Plus } from "lucide-react";
import Link from "next/link";
import { CommunityTabs } from "@/components/shell/CommunityTabs";
import { EmptyState, FilterChips, PageTitle } from "@/components/shell/page";
import { AskRow } from "@/components/v2";
import { engagementDict, memberDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { memberTitle } from "@/lib/member-titles";

// Help requests (A8, M6; docs/plans/M4.md decision 1, task A1.1), ported from
// H/06-source-code/src/app/[locale]/app/asks/page.tsx. Since 15 Nov 2026 (PLAN D69, Mostafa: members did not
// understand "بدّي / بقدر") the page holds requests for help only: open requests of active or deleted authors, newest
// first. My posts shows the viewer's own, closed included, and offers posted before the change.
const FILTERS = ["mine"] as const;


export const generateMetadata = memberTitle((l) => shellDict[l].asks);

export default async function Asks({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const M = memberDict[locale];
  const A = M.asks;
  const E = engagementDict[locale].asks;
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const fq = sp((await searchParams).f);
  const f = FILTERS.find((x) => x === fq) ?? "all";
  const list = await repo.listAsks({ viewerId: v.id, kind: f === "mine" ? undefined : "ask", mine: f === "mine", includeClosed: f === "mine" });
  const b = `/${locale}/app`;
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={S.asks} action={
        <Link href={`${b}/asks/new`} className="btn btn-primary max-sm:px-3.5">
          <Plus className="h-5 w-5" aria-hidden />{A.newAsk}
        </Link>
      } />
      <CommunityTabs base={b} S={S} active="asks" />
      <p className="t-small mb-3 px-1">{A.sub}</p>
      <FilterChips items={[
        { href: `${b}/asks`, label: M.jobs.all, on: f === "all" },
        { href: `${b}/asks?f=mine`, label: A.mine, on: f === "mine" },
      ]} />
      {list.length ? (
        <div className="list" data-testid="ask-list">{list.map((a) => <AskRow key={a.id} a={a} locale={locale} M={M} noName={E.noName} />)}</div>
      ) : <EmptyState title={A.empty} action={<Link href={`${b}/asks/new`} className="btn btn-primary">{A.newAsk}</Link>} />}
    </div>
  );
}
