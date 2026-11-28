import { Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState, PageTitle, ResultStatus, SearchBox, SectionTabs } from "@/components/shell/page";
import { Notice } from "@/components/ui";
import { Dialog, SubmitButton } from "@/components/ui/client";
import { CompanyLogo, PartnerBadge, companyName } from "@/components/v2";
import { count } from "@/i18n/count";
import { careersDict, fmt, memberDict, opportunitiesDict } from "@/i18n/member";
import guidance from "@/i18n/messages/guidance.json";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { addCompany } from "@/server/actions/jobs";
import { memberTitle } from "@/lib/member-titles";

// Companies (A2 Opportunities, M2 story), ported from H/06-source-code/src/app/[locale]/app/companies/page.tsx.
// Members add a missing company, optionally with a careers page link that turns on the job import (M4 decision 6).
// The add form sits in the page title and, when nothing matches, in the empty state too, as in the reference; the name
// starts as the search text. Only the title's form reopens after an error; each has its own hint id.

export const generateMetadata = memberTitle((l) => shellDict[l].companies);

export default async function Companies({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const M = memberDict[locale];
  const O = opportunitiesDict[locale];
  const C = M.companies;
  const K = careersDict[locale].companies;
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const q = await searchParams;
  const query = (sp(q.q) ?? "").trim().slice(0, 100);
  const list = await repo.listCompanies({ viewerId: v.id, q: query || undefined });
  const sorted = [...list].sort((a, z) => Number(z.id === v.company_id) - Number(a.id === v.company_id) || Number(z.following) - Number(a.following) || z.members - a.members || z.jobs - a.jobs);
  // Without a search the list shows the companies that have something in them: members, open jobs, the member's own
  // company or one they follow (product review 11 Nov 2026: rows of "0 members, 0 jobs" made the community look empty).
  // A search, or "show all", lists every company.
  const G = guidance[locale];
  const all = !!query || sp(q.all) === "1";
  const active = sorted.filter((c) => c.members > 0 || c.jobs > 0 || c.following || c.id === v.company_id);
  const shown = all ? sorted : active;
  const b = `/${locale}/app`;
  const add = (at: "title" | "empty") => (
    <Dialog title={C.add} openInitially={at === "title" && !!sp(q.error)} triggerClass="btn btn-outline"
      trigger={<><Plus className="h-5 w-5" /><span className={at === "title" ? "max-sm:sr-only" : undefined}>{C.add}</span></>}>
      <p className="t-small mb-3">{C.addSub}</p>
      <form action={addCompany} className="space-y-3">
        <input type="hidden" name="locale" value={locale} />
        <label className="block"><span className="label">{C.name}</span><input name="name" required minLength={2} maxLength={120} className="input" dir="auto" defaultValue={query} /></label>
        <label className="block"><span className="label">{C.website}</span><input name="website" inputMode="url" maxLength={300} className="input" dir="ltr" placeholder="company.com" /></label>
        <label className="block"><span className="label">{C.sector}</span><input name="sector" maxLength={80} className="input" dir="auto" /></label>
        <label className="block"><span className="label">{C.careers}</span>
          <input name="careers_url" type="url" inputMode="url" autoCapitalize="none" spellCheck={false} maxLength={600} pattern="https://.+" className="input" dir="ltr" placeholder="https://" aria-describedby={`careers-hint-${at}`} />
          <span id={`careers-hint-${at}`} className="mt-1 block text-[14px] text-ink-2">{K.careersHint}</span></label>
        <label className="flex min-h-11 items-center gap-2 text-[14px]"><input type="checkbox" name="mine" className="h-5 w-5 accent-navy" />{C.mine}</label>
        <SubmitButton className="btn btn-primary btn-lg w-full">{C.save}</SubmitButton>
      </form>
    </Dialog>
  );
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={S.companies} action={add("title")} />
      <SectionTabs items={[{ href: `${b}/jobs`, label: S.jobs, active: false }, { href: `${b}/companies`, label: S.companies, active: true }]} />
      {sp(q.error) === "add" && <Notice tone="red">{O.companies.addError}</Notice>}
      {sp(q.error) === "careers" && <Notice tone="red">{K.careersError}</Notice>}
      {sp(q.error) === "rate" && <Notice tone="red">{K.rate}</Notice>}
      {sp(q.error) === "blocked" && <Notice tone="red">{G.rec.blocked}</Notice>}
      <SearchBox defaultValue={query} placeholder={C.search} hidden={sp(q.all) === "1" && !query ? { all: "1" } : undefined} clear={G.find.clearSearch} />
      <p className="t-small mb-3 px-1">{C.sub}</p>
      <ResultStatus empty={shown.length === 0 ? C.empty : undefined} />
      {shown.length === 0 ? <EmptyState title={C.empty} text={query ? G.empty.companies : undefined}
        action={!query && sorted.length > 0
          ? <Link href={`${b}/companies?all=1`} className="btn btn-secondary">{fmt(G.companies.showAll, { n: sorted.length })}</Link>
          : <div data-testid="empty-add" className="text-start">{add("empty")}</div>} /> : (
        <>
        <div className="list" data-testid="company-list">
          {shown.map((c) => (
            <div key={c.id} className="row relative max-[479px]:flex-wrap" data-company={c.slug}>
              <Link href={`${b}/companies/${c.slug}`} className="absolute inset-0" aria-label={companyName(c, locale)} />
              <CompanyLogo c={c} size={46} />
              <span className="min-w-0 flex-1">
                {/* dir="auto": an English name in the Arabic or Hebrew list is cut at its end, not at its first letters (audit 22 Nov 2026, B1) */}
                <span className="row-title block" dir="auto">{companyName(c, locale)}</span>
                <span className="row-sub block">{c.id === v.company_id ? `${C.yourCompany} · ` : ""}{count(locale, "member", c.members)} · {count(locale, "job", c.jobs)}</span>
              </span>
              {/* Following is one tap on the company's own page; a row is one thing to tap (site review, 13 Nov 2026).
                  On a narrow phone the badges sit under the name, in line with it (46 px logo + 12 px gap), so the name
                  and the counts keep the row's width (B1). */}
              {(c.is_partner || c.following) && (
                <span className="flex shrink-0 items-center gap-2 max-[479px]:-mt-1 max-[479px]:basis-full max-[479px]:ps-[58px]" data-testid="company-badges">
                  {c.is_partner && <PartnerBadge label={C.partner} />}
                  {c.following && <span className="badge badge-mint shrink-0" data-testid="following-badge">{C.following}</span>}
                </span>
              )}
            </div>
          ))}
        </div>
        {!query && sorted.length > active.length && (
          <p className="mt-4 text-center">
            <Link href={all ? `${b}/companies` : `${b}/companies?all=1`} className="btn btn-ghost" data-testid="companies-toggle">{all ? G.companies.showActive : fmt(G.companies.showAll, { n: sorted.length })}</Link>
          </p>
        )}
        </>
      )}
    </div>
  );
}
