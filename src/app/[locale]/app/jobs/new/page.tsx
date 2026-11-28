import { ShareJobForm } from "@/components/app/ShareJobForm";
import guidance from "@/i18n/messages/guidance.json";
import { BackLink, PageTitle } from "@/components/shell/page";
import { Notice } from "@/components/ui";
import { careersDict, memberDict, opportunitiesDict } from "@/i18n/member";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { memberTitle } from "@/lib/member-titles";

// Share a job (A4, A5, Q27 A: published immediately), ported from H/06-source-code/src/app/[locale]/app/jobs/new/page.tsx:
// paste a job link and "Fetch details" prefills the fields (docs/plans/M4.md decision 7), or write them by hand.

export const generateMetadata = memberTitle((l) => memberDict[l].share.title);

export default async function NewJob({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const M = memberDict[locale];
  const O = opportunitiesDict[locale];
  const v = await requireMember(locale);
  const S = M.share;
  const K = careersDict[locale].share;
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/${locale}/app/jobs`} label={M.jobs.title} />
      <PageTitle title={S.title} sub={S.sub} />
      {sp((await searchParams).error) ? <Notice tone="red">{sp((await searchParams).error) === "blocked" ? guidance[locale].rec.blocked : O.jobs.shareError}</Notice> : null}
      <ShareJobForm locale={locale} types={t.app.jobs.types} modes={t.app.jobs.modes} defaultCompany={v.company ?? ""} error={!!sp((await searchParams).error)}
        copy={{ link: S.link, fetch: S.fetch, fetching: S.fetching, fetched: S.fetched, failed: S.failed, badUrl: K.url, rate: K.rate, manual: S.manual, jobTitle: S.jobTitle, company: S.company, location: S.location, type: S.type, mode: S.mode, managerial: S.managerial,
          description: S.description, requirements: S.requirements, apply: S.apply, publish: S.publish, note: S.note }} />
    </div>
  );
}
