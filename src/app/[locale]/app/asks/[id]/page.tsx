import type { Metadata } from "next";
import { cache } from "react";
import { localeOf } from "@/lib/member-titles";
import { notFound } from "next/navigation";
import { AskThread } from "@/components/app/AskThread";
import { BackLink } from "@/components/shell/page";
import { Notice } from "@/components/ui";
import { engagementDict, memberDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";

// Ask or offer detail with private replies (M6; docs/plans/M4.md decision 1, task A1.3), ported from
// H/06-source-code/src/app/[locale]/app/asks/[id]/page.tsx. Posts of suspended or pending authors come back null (404).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ERRORS = ["duplicate", "closed", "own", "rate", "invalid"] as const;
const errorKey = { duplicate: "duplicate", closed: "closed", own: "own", rate: "replyRate", invalid: "replyInvalid" } as const;

/** One read of the post per request, shared by the title and the page (A11Y-02: the title is the post's title) */
const loadAsk = cache((id: string, viewerId: string) => (UUID.test(id) ? repo.getAsk(id, viewerId) : Promise.resolve(null)));
export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const locale = await localeOf(params);
  const v = await requireMember(locale);
  const data = await loadAsk((await params).id, v.id);
  return data ? { title: data.ask.title } : notFound();
}

export default async function AskPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const A = memberDict[locale].asks;
  const E = engagementDict[locale].asks;
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const data = await loadAsk(id, v.id);
  if (!data) notFound();
  const q = await searchParams;
  const error = ERRORS.find((e) => e === sp(q.error));
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/${locale}/app/asks`} label={S.asks} />
      {sp(q.posted) && <Notice>{E.posted}</Notice>}
      {sp(q.replied) && <Notice>{A.replied}</Notice>}
      {error && <Notice tone="red">{E.error[errorKey[error]]}</Notice>}
      <AskThread ask={data.ask} replies={data.replies} viewerId={v.id} locale={locale} A={A} E={E} />
    </div>
  );
}
