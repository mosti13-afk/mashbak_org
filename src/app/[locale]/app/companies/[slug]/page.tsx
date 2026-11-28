import type { Metadata } from "next";
import { cache } from "react";
import { localeOf } from "@/lib/member-titles";
import { langOf } from "@/lib/text-lang";
import { Coffee, ExternalLink, RefreshCw } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink, EmptyState, SectionHeader } from "@/components/shell/page";
import { Avatar } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { CompanyLogo, JobRow, PartnerBadge, companyName, helpedCount } from "@/components/v2";
import { count } from "@/i18n/count";
import { fmt, memberDict } from "@/i18n/member";
import guidance from "@/i18n/messages/guidance.json";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { displayName } from "@/lib/format";
import { companyPeople } from "@/lib/insiders";
import { pageLocale } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { followCompany } from "@/server/actions/jobs";

// Company page (A3, M2 story), ported from H/06-source-code/src/app/[locale]/app/companies/[slug]/page.tsx.
// Members at the company: those open to referrals in fair daily rotation (spec 7.4, context = company id), each with a
// signal; those who turned referrals off after them, with no signal (companyPeople). Every row has the helped count and
// a "20-min chat" link to the member page. With a careers page and sync on, a line says its jobs update automatically (M4).
/** One read of the company per request, shared by the title and the page (A11Y-02: the title is the company's name) */
const loadCompany = cache((slug: string) => repo.getCompany(slug));
export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const locale = await localeOf(params);
  await requireMember(locale);
  let slug: string;
  try { slug = decodeURIComponent((await params).slug).slice(0, 120); } catch { return {}; }
  const c = await loadCompany(slug);
  return c ? { title: c.name } : notFound();
}

export default async function CompanyPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale } = await pageLocale(params);
  const M = memberDict[locale];
  const C = M.companies;
  const S = shellDict[locale];
  const G = guidance[locale];
  const v = await requireMember(locale);
  const { slug } = await params;
  // R26: a malformed escape (`%E0%A4%A`) is a 404, not a URIError
  let decoded: string;
  try {
    decoded = decodeURIComponent(slug).slice(0, 120);
  } catch {
    notFound();
  }
  const c = await loadCompany(decoded);
  if (!c) notFound();
  const [jobs, members, insiders, followed] = await Promise.all([
    repo.listJobs({ viewerId: v.id, companyId: c.id }), repo.listMembers({ viewerId: v.id, companyId: c.id }),
    repo.companyInsiders(c.id), repo.followedCompanyIds(v.id),
  ]);
  const people = companyPeople(members, insiders, { viewerId: v.id, context: c.id });
  const stats = people.length ? await repo.memberStats(people.map((x) => x.member.id)) : {};
  const following = followed.includes(c.id);
  const name = companyName(c, locale);
  const b = `/${locale}/app`;
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={`${b}/companies`} label={S.companies} />
      <header className="flex items-center gap-4">
        <CompanyLogo c={c} size={72} className="rounded-[20px]" />
        <div className="min-w-0 flex-1">
          <h1 className="t-h1 break-words" lang={langOf(name)}>{name}</h1>
          <p className="t-small">{[c.sector, count(locale, "member", people.length), count(locale, "job", jobs.length)].filter(Boolean).join(" · ")}</p>
          {c.is_partner && <p className="mt-1.5"><PartnerBadge label={M.companies.partner} /></p>}
        </div>
      </header>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <form action={followCompany}>
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="company_id" value={c.id} />
          <input type="hidden" name="on" value={following ? "0" : "1"} /><input type="hidden" name="back" value={`${b}/companies/${c.slug}`} />
          <SubmitButton className={following ? "btn btn-secondary" : "btn btn-primary"}>{following ? C.following : C.follow}</SubmitButton>
        </form>
        {c.careers_url && <a href={c.careers_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><ExternalLink className="h-4 w-4" />{C.careersPage}</a>}
        {!c.careers_url && c.website && <a href={c.website} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><ExternalLink className="h-4 w-4" />{C.visit}</a>}
      </div>
      {c.careers_url && c.sync_enabled && <p className="mt-3 flex items-center gap-1.5 text-[14px] text-green-deep" data-testid="careers-synced"><RefreshCw className="h-4 w-4 shrink-0" aria-hidden />{C.synced}</p>}

      <SectionHeader title={fmt(C.insiders, { company: name })} />
      {people.length ? (
        <>
          <div className="list" data-testid="insiders">
            {people.map(({ member: p, signal }) => {
              const pname = displayName(p, locale);
              const h = helpedCount(stats[p.id]);
              const line = [signal && M.job.signals[signal], h ? fmt(M.job.helped, { n: h }) : null].filter(Boolean).join(" · ");
              return (
                <div key={p.id} className="row relative" data-insider-id={p.id}>
                  <Link href={`${b}/members/${p.id}`} className="absolute inset-0" aria-label={pname} />
                  <Avatar src={p.avatar_url} name={pname} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="row-title block">{pname}</span>
                    {p.headline && <span className="row-sub block" dir="auto">{p.headline}</span>}
                    {line && <span className="block truncate text-[12px] text-green-deep" data-testid={signal ? "signal" : undefined}>{line}</span>}
                  </span>
                  {p.open_to_chats !== false && (
                    <Link href={`${b}/members/${p.id}`} className="btn btn-sm btn-secondary relative z-10 h-11 shrink-0"><Coffee className="h-4 w-4" /><span className="max-sm:sr-only">{M.job.chat}</span></Link>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : <EmptyState title={C.noMembers} text={G.empty.companyMembers} action={<Link href={`${b}/asks/new`} className="btn btn-secondary">{G.empty.askCommunity}</Link>} />}

      <SectionHeader title={C.openJobs} />
      {jobs.length ? <div className="list">{jobs.map((j) => <JobRow key={j.id} j={j} locale={locale} M={M} />)}</div> : <EmptyState title={C.noJobs} />}
    </div>
  );
}
