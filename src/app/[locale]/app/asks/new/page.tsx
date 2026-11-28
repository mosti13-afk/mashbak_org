import { AskForm } from "@/components/app/AskForm";
import { BackLink, PageTitle } from "@/components/shell/page";
import { engagementDict, memberDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { memberTitle } from "@/lib/member-titles";

// New help request (M6; an offer can no longer be posted, PLAN D69; docs/plans/M4.md task A1.2), ported from H/06-source-code/src/app/[locale]/app/asks/new/page.tsx.
// ?kind=ask|offer and ?title= prefill the form ("Ask the community" on a job without insiders, decision 1). Errors come
// back through the form's action state (review A4), so the member's text stays.


export const generateMetadata = memberTitle((l) => memberDict[l].asks.newAsk);

export default async function NewAsk({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const A = memberDict[locale].asks;
  const E = engagementDict[locale].asks;
  const S = shellDict[locale];
  await requireMember(locale);
  const q = await searchParams;
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/${locale}/app/asks`} label={S.asks} />
      <PageTitle title={A.newAsk} />
      <AskForm locale={locale} A={A} E={E} kind="ask" title={(sp(q.title) ?? "").slice(0, 140)} tags={(sp(q.tags) ?? "").slice(0, 120)} />
    </div>
  );
}
