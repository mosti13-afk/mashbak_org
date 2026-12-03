import { Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, Filters, PageTitle, ResultStatus, SearchBox, SectionTabs } from "@/components/shell/page";
import { count } from "@/i18n/count";
import { JobRow } from "@/components/v2";
import guidance from "@/i18n/messages/guidance.json";
import { fmt, memberDict, opportunitiesDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { dayHash } from "@/lib/insiders";
import { jerusalemToday } from "@/lib/schemas/application";
import { JOBS_MORE, JOBS_STEP, listWindow, orderBlocks, pageLocale, sp, type SearchParams } from "@/lib/page";
import { JOB_FIELDS, isJobField, jobFieldTerms, type JobField } from "@/lib/job-fields";
import { nearMatch, recommendJobs, type Why } from "@/lib/recommend";
import { JobsAskLine } from "@/components/app/JobsAskLine";
import { REGIONS, isRegion, regionPlaces, type Region } from "@/lib/regions";
import { jobPool, jobViewer } from "@/server/job-pool";
import { requireMember } from "@/lib/session";
import { setJobSearch } from "@/server/actions/profile";
import { memberTitle } from "@/lib/member-titles";
import { JOB_SEARCH } from "@/lib/job-search";

// Jobs (A2 Opportunities, A4), ported from H/06-source-code/src/app/[locale]/app/jobs/page.tsx. Open jobs only (the
// poster's own closed jobs under "My posts"). Filters: all, followed companies, management, where a member can help,
// from members (member and link jobs), from career sites (the careers import, M4), my posts. 20 show; "Show more" adds
// 20 at a time (13 Nov 2026: 300 at once were 47 phone screens). Two parts on the plain view (14 Nov 2026): the jobs
// that fit the member's field, role and interests, then the other jobs in a mixed order (one of each company in turn).
// With a search or the newest-first filters, jobs with insiders lead inside each block of 20, so rows already shown
// keep their place.

export const generateMetadata = memberTitle((l) => shellDict[l].jobs);

export default async function Jobs({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const M = memberDict[locale];
  const O = opportunitiesDict[locale];
  const S = shellDict[locale];
  const b = `/${locale}/app`;
  const q = await searchParams;
  if (sp(q.tab) === "companies") redirect(`${b}/companies`);
  const v = await requireMember(locale);
  const f = sp(q.f) ?? "all";
  const query = (sp(q.q) ?? "").trim().slice(0, 100);
  // Three more filters that combine with the search and with `f` (15 Nov 2026): the field of the job (words in its
  // title, lib/job-fields.ts), the region of its city, and jobs at Co-Impact partner companies only.
  const field = isJobField(sp(q.fld)) ? (sp(q.fld) as JobField) : null;
  const region: Region | null = isRegion(sp(q.r)) ? (sp(q.r) as Region) : null;
  const partners = sp(q.p) === "1";
  const narrowed = !!field || !!region || partners;
  const followed = f === "following" ? await repo.followedCompanyIds(v.id) : undefined;
  const w = listWindow(sp(q.more), JOBS_STEP, JOBS_MORE);
  // Mixed order (Mostafa, 14 Nov 2026: one company's import filled the first screens, every day the same): without a
  // search, the list takes one job of each company in turn, in an order that changes every day for each member. A
  // search, the followed companies, the jobs from members and the member's own posts stay newest first.
  const day = jerusalemToday();
  const mixed = !query && ["all", "help", "mgr", "careers"].includes(f);
  const rows = await repo.listJobs({
    viewerId: v.id, q: query || undefined, managerialOnly: f === "mgr" || undefined, companyIds: followed,
    includeClosed: f === "mine" || undefined, mine: f === "mine" || undefined,
    source: f === "members" ? "member" : f === "careers" ? "careers" : undefined,
    withInsiders: f === "help" || undefined, // filtered in SQL: jobs older than the newest 300 count too
    titleTerms: field ? jobFieldTerms(field) : undefined, places: region ? regionPlaces(region) : undefined, partnersOnly: partners || undefined,
    limit: w.fetch, mix: mixed ? `${v.id}|${day}` : undefined,
  });
  const jobs = rows.slice(0, w.size);
  const sorted = f === "mine" || mixed ? jobs : orderBlocks(jobs, (block) => [...block].sort((a, z) => Number((z.insiders_count ?? 0) > 0) - Number((a.insiders_count ?? 0) > 0) || z.created_at.localeCompare(a.created_at)), JOBS_STEP);
  // Recommended for you (12 Nov 2026): on the plain first view, two jobs that fit the member's
  // profile lead the page, each with its reason (lib/recommend.ts). They stay in the list below as well.
  const R = guidance[locale].rec;
  const plain = f === "all" && !query && !w.more && !narrowed;
  const followedIds = plain ? await repo.followedCompanyIds(v.id) : [];
  // Two, the same two as on the home page (Mostafa, 15 Nov 2026: "two recommended jobs also in the job portal";
  // before: up to six), and jobs that fit about equally take turns from day to day
  const jv = plain ? await jobViewer(v) : v;
  const pool = plain ? await jobPool(jv, followedIds) : [];
  const rotate = (j: { id: string }) => dayHash(`${v.id}|${day}|j|${j.id}`);
  const forYou = plain ? recommendJobs(pool, jv, followedIds, { limit: 1, matchedOnly: true, strictCap: true, rotate }) : [];
  // No job fits the member's field, role or interests (Mostafa, 15 Nov 2026: "I don't see any recommended jobs, just
  // jobs in general"): the page still leads with the two open jobs closest to the profile (the member's city or part
  // of the country, a field next to the member's, a partner company, colleagues inside), under a title that does not
  // claim a fit, and says how to get better matches.
  // D78: one job, the same as on the home page, close by the member's work only (not the city, the partner badge or
  // colleagues alone), and a line that opens Mashbakni with the question written
  const closest = plain && !forYou.length ? recommendJobs(pool, jv, followedIds, { limit: 1, strictCap: true, rotate }).filter((x) => nearMatch(x.why)) : [];
  const jobsAsk = `${b}/mashbakni?q=${encodeURIComponent(R.jobsAsk)}`;
  const sep = locale === "ar" ? "، " : ", ";
  const say = (why: Why[]) => why.map((x) => fmt((R.why as Record<string, string>)[x.key] ?? (O.fit as Record<string, string>)[x.key] ?? "", { x: x.x ?? "" })).filter(Boolean).join(sep) || undefined;
  type Pick = { f?: string; fld?: string; r?: string; p?: string; more?: number };
  const href = (o: Pick = {}) => {
    const x = { f, fld: field ?? "", r: region ?? "", p: partners ? "1" : "", ...o };
    const s = new URLSearchParams({
      ...(query ? { q: query } : {}), ...(x.f && x.f !== "all" ? { f: x.f } : {}), ...(x.fld ? { fld: x.fld } : {}), ...(x.r ? { r: x.r } : {}),
      ...(x.p ? { p: x.p } : {}), ...(o.more ? { more: String(o.more) } : {}),
    }).toString();
    return `${b}/jobs${s ? `?${s}` : ""}`;
  };
  const F = guidance[locale].find;
  const searching = !!query;
  const N = guidance[locale].next;
  const kept = { ...(f !== "all" ? { f } : {}), ...(field ? { fld: field } : {}), ...(region ? { r: region } : {}), ...(partners ? { p: "1" } : {}) };
  const more4 = ["mgr", "members", "careers", "mine"];
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={S.jobs} action={<Link href={`${b}/jobs/new`} className="btn btn-primary max-sm:px-3.5"><Plus className="h-5 w-5" aria-hidden />{M.jobs.share}</Link>} />
      <SectionTabs items={[{ href: `${b}/jobs`, label: S.jobs, active: true }, { href: `${b}/companies`, label: S.companies, active: false }]} />
      <SearchBox defaultValue={query} placeholder={M.jobs.search} hidden={kept} clear={F.clearSearch} />
      {/* One row: the yes-or-no choices as chips, field and region as lists; the other four open under "Filter" (site
          review, 13 Nov 2026). The group stays open while one of its filters is on, so the active filter is in view. */}
      <Filters
        chips={[
          { href: href({ f: "all", fld: "", r: "", p: "" }), label: M.jobs.all, on: f === "all" && !narrowed },
          { href: href({ f: f === "following" ? "all" : "following" }), label: M.jobs.following, on: f === "following" },
          { href: href({ f: f === "help" ? "all" : "help" }), label: O.jobs.withInsiders, on: f === "help" },
          { href: href({ p: partners ? "" : "1" }), label: F.partners, on: partners, testid: "filter-partners" },
        ]}
        selects={[
          { label: F.field, value: field ?? "", testid: "filter-field", options: [{ value: "", label: F.allFields, href: href({ fld: "" }) }, ...JOB_FIELDS.map((k) => ({ value: k, label: F.jobFields[k], href: href({ fld: k }) }))] },
          { label: F.region, value: region ?? "", testid: "filter-region", options: [{ value: "", label: F.allRegions, href: href({ r: "" }) }, ...REGIONS.map((r) => ({ value: r, label: N.regions[r], href: href({ r }) }))] },
        ]}
        clear={f !== "all" || narrowed ? { href: href({ f: "all", fld: "", r: "", p: "" }), label: F.clear } : null}
        // D101: on a phone the two lists and the four other choices open with one button, so the first job is on the
        // first screen (before: at 720 of 844 px); from sm they are all in view. Open while one of them is on.
        // D116 (UI-11): folded at every width, with the number of filters that are on
        fold={{ label: M.jobs.moreFilters, open: !!field || !!region || more4.includes(f), everywhere: true, count: Number(!!field) + Number(!!region) + Number(more4.includes(f)) }}
        extra={(
          <div className="no-scrollbar fade-end -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" data-testid="more-filters">
            {([["mgr", M.jobs.managerial], ["members", M.jobs.members], ["careers", M.jobs.careers], ["mine", M.jobs.mine]] as const).map(([k, label]) => (
              <Link key={k} href={href({ f: f === k ? "all" : k })} scroll={false} aria-current={f === k ? "page" : undefined} className="chip shrink-0">{label}</Link>
            ))}
          </div>
        )}
      />
      <ResultStatus count={(query || narrowed || f !== "all") && sorted.length > 0 && !w.hasMore(rows.length) ? count(locale, "job", sorted.length) : undefined}
        empty={sorted.length ? undefined : searching ? M.jobs.noMatch : f === "following" ? M.home.noFollow : M.jobs.empty} />
      {forYou.length > 0 && (
        <section className="mb-5" data-testid="jobs-for-you">
          <h2 className="list-label mt-0">{R.forYou}</h2>
          <p className="t-small -mt-1 mb-2 px-1">{R.forYouSub}</p>
          <div className="list">{forYou.map(({ j, why }) => <JobRow key={j.id} j={j} locale={locale} M={M} reason={say(why)} />)}</div>
          <JobsAskLine href={jobsAsk} text={R.jobsMore} button={R.jobsAskButton} />
        </section>
      )}
      {closest.length > 0 && (
        <section className="mb-5" data-testid="jobs-closest">
          {/* The same title as for jobs that fit ("Recommended for you", PLAN D70); the line under it says they are the
              closest open jobs, not an exact match */}
          <h2 className="list-label mt-0">{R.forYou}</h2>
          <p className="t-small -mt-1 mb-2 px-1">{F.closestSub}</p>
          <div className="list">{closest.map(({ j, why }) => <JobRow key={j.id} j={j} locale={locale} M={M} reason={say(why)} />)}</div>
          <JobsAskLine href={jobsAsk} text={R.jobsMore} button={R.jobsAskButton} />
          <div className="mt-2 flex flex-wrap gap-x-5 px-1">
            <Link href={`${b}/companies`} className="flex min-h-11 items-center text-[14px] font-bold text-navy hover:underline">{N.follow}</Link>
            <Link href={`${b}/profile/edit/looking`} className="flex min-h-11 items-center text-[14px] font-bold text-navy hover:underline" data-testid="update-interests">{F.updateInterests}</Link>
          </div>
        </section>
      )}
      {plain && !forYou.length && !closest.length && (
        <section className="mb-5" data-testid="jobs-none-close">
          <h2 className="list-label mt-0">{R.forYou}</h2>
          <JobsAskLine href={jobsAsk} text={R.jobsNone} button={R.jobsAskButton} />
          <div className="mt-1 flex flex-wrap gap-x-5 px-1">
            <Link href={`${b}/profile/edit/looking`} className="flex min-h-11 items-center text-[14px] font-bold text-navy hover:underline" data-testid="update-interests">{F.updateInterests}</Link>
          </div>
        </section>
      )}
      {/* Yes or no, asked here until it is answered (Mostafa, 15 Nov 2026). Private; "no" moves jobs down on the home
          page and keeps them out of the weekly email. The answer can be changed in the profile. D101: under the
          recommended job, not above the search (it pushed the first job off a phone's first screen). */}
      {!v.job_search && plain && (
        <form action={setJobSearch} className="mb-5 rounded-[20px] border border-line bg-white p-4" data-testid="jobs-question">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="back" value="jobs" />
          <p className="text-[16px] font-bold leading-6 text-ink">{N.jobSearch.q}</p>
          <p className="mt-0.5 text-[14px] leading-6 text-ink-2">{N.jobSearch.hint}</p>
          {/* One answer per row on a phone: the middle answer is long, and three in a row cut it (review 2 Dec 2026, F1) */}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {JOB_SEARCH.map((k, i) => (
              <button key={k} name="job_search" value={k} className={`btn ${k === "yes" ? "btn-secondary" : "btn-outline"} w-full sm:w-auto sm:min-w-24`}>{N.jobSearch.options[i]}</button>
            ))}
          </div>
        </form>
      )}
      {mixed && f === "all" && !narrowed && sorted.length > 0 && (
        <div data-testid="jobs-mix-head">
          <h2 className="list-label mt-0">{M.jobs.mixTitle}</h2>
          <p className="t-small -mt-1 mb-2 px-1">{M.jobs.mixSub}</p>
        </div>
      )}
      {sorted.length ? <div className="list" data-testid="job-list">{sorted.map((j) => <JobRow key={j.id} j={j} locale={locale} M={M} />)}</div>
        // A search that matched nothing says so and offers the way back (audit 22 Nov 2026, B4: «مهندس» answered "No
        // jobs here right now"): the button drops the search word and keeps the chosen filters. Without a search word
        // the sentences stay as they were.
        : searching ? <EmptyState title={M.jobs.noMatch} action={<Link href={`${b}/jobs${kept.f || kept.fld || kept.r || kept.p ? `?${new URLSearchParams(kept).toString()}` : ""}`} data-testid="jobs-clear-search" className="btn btn-secondary">{F.clearSearch}</Link>} />
        : <EmptyState title={f === "following" ? M.home.noFollow : M.jobs.empty} action={<Link href={`${b}/companies`} className="btn btn-secondary">{S.companies}</Link>} />}
      {w.hasMore(rows.length) && (
        <div className="mt-4 flex justify-center"><Link href={href({ more: w.more + 1 })} scroll={false} data-testid="show-more" className="btn btn-outline">{M.jobs.more}</Link></div>
      )}
    </div>
  );
}
