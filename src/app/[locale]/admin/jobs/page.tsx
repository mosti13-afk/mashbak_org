import { Search } from "lucide-react";
import Link from "next/link";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { Flash } from "@/components/admin/Flash";
import { Pager } from "@/components/admin/Pager";
import { StackTable } from "@/components/admin/StackTable";
import { EmptyState } from "@/components/shell/page";
import { PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { adminDict } from "@/i18n/admin";
import { adminTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { fmtRelative } from "@/lib/format";
import { pageLocale, pageSlice, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import { adminDeleteJob, adminToggleJob } from "@/server/actions/admin-ops";

const SOURCES = ["member", "link", "careers"] as const;
const STATES = ["open", "closed"] as const;

// Admin jobs (D5, Q27), ported from H/06-source-code/src/app/[locale]/admin/jobs/page.tsx: member jobs publish
// immediately and admins moderate afterwards (close, reopen, delete behind a dialog). M3 adds source and state filters
// and the company column; rows become cards below lg (StackTable).
export const generateMetadata = adminTitle((t) => t.admin.nav.jobs);

export default async function AdminJobs({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const J = t.app.jobs;
  const source = SOURCES.find((s) => s === sp(q.source)) ?? "";
  const state = STATES.find((s) => s === sp(q.state)) ?? "";
  const query = (sp(q.q) ?? "").trim().slice(0, 100);
  const needle = query.toLowerCase();
  const all = await repo.listAllJobs();
  const jobs = all.filter((j) => (!source || (j.source ?? "member") === source) && (!state || (state === "open") === j.is_open) &&
    (!needle || [j.title, j.company].some((s) => s?.toLowerCase().includes(needle))));
  // 30 a page (site review, 13 Nov 2026): the whole list was 127 phone screens
  const pg = pageSlice(jobs, sp(q.page));
  const b = `/${locale}/admin/jobs`;
  const filters = { ...(query ? { q: query } : {}), ...(source ? { source } : {}), ...(state ? { state } : {}) };
  const url = (page: number) => {
    const qs = new URLSearchParams({ ...filters, ...(page > 1 ? { page: String(page) } : {}) }).toString();
    return qs ? `${b}?${qs}` : b;
  };
  const backUrl = url(pg.page);
  return (
    <>
      <PageHeader title={t.admin.nav.jobs} sub={J.newSub} />
      <Flash q={q} A={A} />
      <form className="card mb-5 grid gap-2 p-2 sm:grid-cols-[2fr_1fr_1fr_auto]" role="search">
        <label className="relative min-w-0">
          <span className="sr-only">{t.common.search}</span>
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" aria-hidden />
          <input name="q" type="search" defaultValue={query} placeholder={A.jobs.searchPh} className="input border-0 ps-10 focus:ring-0" />
        </label>
        <label className="min-w-0">
          <span className="sr-only">{A.jobs.source}</span>
          <select name="source" defaultValue={source} className="select">
            <option value="">{A.jobs.anySource}</option>
            {SOURCES.map((s) => <option key={s} value={s}>{A.jobs.sources[s]}</option>)}
          </select>
        </label>
        <label className="min-w-0">
          <span className="sr-only">{t.common.status}</span>
          <select name="state" defaultValue={state} className="select">
            <option value="">{A.jobs.anyState}</option>
            <option value="open">{A.jobs.open}</option>
            <option value="closed">{J.closed}</option>
          </select>
        </label>
        <button className="btn btn-outline h-12">{A.ui.filter}</button>
      </form>
      <StackTable
        cols={[J.fTitle, A.jobs.source, J.postedBy, J.requests, t.common.status, t.common.actions]}
        empty={<EmptyState title={A.jobs.empty} />}
        rows={pg.rows.map((j) => ({
          key: j.id,
          muted: !j.is_open,
          cells: [
            <span key="t" className="block min-w-0">
              <Link href={`/${locale}/app/jobs/${j.id}`} className="bidi block break-words font-bold hover:underline" dir="auto">{j.title}</Link>
              <span className="block break-words text-xs text-ink-2"><span dir="auto">{j.company}</span> · {fmtRelative(j.created_at, locale)}</span>
            </span>,
            <span key="s" className="text-ink-2">{A.jobs.sources[j.source ?? "member"]}</span>,
            <span key="p" className="text-ink-2" dir="auto">{j.poster_name || A.jobs.noPoster}</span>,
            <span key="r" className="font-bold" dir="ltr">{j.referral_count}</span>,
            j.is_open ? <span key="o" className="badge badge-mint">{A.jobs.open}</span> : <span key="o" className="badge badge-gray">{J.closed}</span>,
            <div key="a" className="flex flex-wrap gap-1.5">
              <form action={adminToggleJob}>
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={j.id} />
                <input type="hidden" name="open" value={j.is_open ? "0" : "1"} /><input type="hidden" name="back" value={backUrl} />
                <SubmitButton className="btn btn-outline btn-sm max-lg:h-11">{j.is_open ? J.closeRole : J.reopen}</SubmitButton>
              </form>
              <DeleteButton compact action={adminDeleteJob} fields={{ locale, id: j.id, back: backUrl }} label={t.common.delete}
                title={A.jobs.deleteTitle} body={A.jobs.deleteBody} cancel={t.common.cancel} />
            </div>,
          ],
        }))}
      />
      <Pager locale={locale} p={pg} href={url} />
      <p className="mt-3 text-xs text-ink-2"><Link href={b} className="underline">{t.common.all}</Link> · <span dir="ltr">{jobs.length}/{all.length}</span></p>
    </>
  );
}
