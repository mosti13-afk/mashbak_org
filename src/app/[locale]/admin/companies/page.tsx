import { Plus, RefreshCw, Search } from "lucide-react";
import guidance from "@/i18n/messages/guidance.json";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { Pager } from "@/components/admin/Pager";
import { CompanyLogo } from "@/components/v2";
import { EmptyState } from "@/components/shell/page";
import { adminTitle } from "@/lib/admin-meta";
import { Check, Field, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { adminDict, fmtA, type AdminDict } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { careersDict, type CareersDict } from "@/i18n/member";
import { repo } from "@/lib/data";
import { fmtDate, fmtTime } from "@/lib/format";
import { ADMIN_PAGE, pageLocale, pageSlice, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import type { Company } from "@/lib/types";
import { deleteCompany, saveCompany } from "@/server/actions/admin-ops";
import { syncCompanyNow } from "@/server/actions/careers";

type L = AdminDict["companies"];

function Form({ c, locale, L, slugLabel }: { c?: Company; locale: Locale; L: L; slugLabel: string }) {
  return (
    <form action={saveCompany} className="space-y-3 border-t border-line p-4 sm:p-5">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={c?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
        <Field label={L.name}><input name="name" required minLength={2} maxLength={120} defaultValue={c?.name ?? ""} className="input" dir="auto" /></Field>
        <Field label={L.nameAr}><input name="name_ar" maxLength={120} defaultValue={c?.name_ar ?? ""} className="input" dir="rtl" lang="ar" /></Field>
        <Field label={L.nameHe}><input name="name_he" maxLength={120} defaultValue={c?.name_he ?? ""} className="input" dir="rtl" lang="he" /></Field>
      </div>
      <Field label={L.careers}>
        <input name="careers_url" type="url" inputMode="url" autoCapitalize="none" spellCheck={false} maxLength={600} pattern="https://.+" defaultValue={c?.careers_url ?? ""} className="input" dir="ltr" placeholder="https://company.wd3.myworkdayjobs.com/Careers" />
      </Field>
      {/* Career pages import jobs in Israel only (Mostafa, 12 Nov 2026): the "all locations" choice is gone. */}
      <input type="hidden" name="location_filter" value="israel" />
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <Field label={L.website}><input name="website" inputMode="url" autoCapitalize="none" defaultValue={c?.website ?? ""} className="input" dir="ltr" /></Field>
        <Field label={L.sector}><input name="sector" maxLength={80} defaultValue={c?.sector ?? ""} className="input" dir="auto" /></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
        <Field label={L.aliases}><input name="aliases" defaultValue={(c?.aliases ?? []).join(", ")} className="input" dir="auto" /></Field>
        <Field label={L.logo}><input name="logo_url" inputMode="url" autoCapitalize="none" defaultValue={c?.logo_url ?? ""} className="input" dir="ltr" /></Field>
        <Field label={slugLabel} hint={L.slugHint}>
          <input name="slug" maxLength={60} pattern="[a-z0-9\-]{2,60}" autoCapitalize="none" defaultValue={c?.slug ?? ""} className="input" dir="ltr" />
        </Field>
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-1">
        <Check name="sync_enabled" label={L.sync} defaultChecked={c?.sync_enabled ?? true} />
        {/* D65: the badge members see on the company and on its jobs */}
        <Check name="is_partner" label={L.partner} defaultChecked={c?.is_partner ?? false} />
      </div>
      <SubmitButton className="btn btn-primary btn-sm max-lg:h-11 max-sm:w-full">{L.save}</SubmitButton>
    </form>
  );
}

const PLATFORM: Record<string, string> = {
  workday: "Workday", greenhouse: "Greenhouse", lever: "Lever", smartrecruiters: "SmartRecruiters", ashby: "Ashby", comeet: "Comeet", jsonld: "JSON-LD",
};

/** Last sync line: time, status (ok with the platform, or the error) and imported count (docs/plans/M4.md decision 6). */
function SyncLine({ c, locale, L, K }: { c: Company; locale: Locale; L: L; K: CareersDict["admin"] }) {
  if (!c.careers_url) return null;
  if (!c.last_synced_at) return <span className="block text-xs text-ink-2">{c.sync_enabled ? L.never : K.off}</span>;
  const st = c.last_sync_status ?? "";
  const err = st.startsWith("error");
  const platform = st.match(/^ok \((\w+)\)/)?.[1];
  const when = `${fmtDate(c.last_synced_at, locale, { day: "numeric", month: "short" })} ${fmtTime(c.last_synced_at, locale)}`;
  return (
    <span className="block min-w-0 text-xs text-ink-2" data-testid="sync-line">
      <span>{fmtA(K.lastSync, { date: "" })}<span dir="ltr">{when}</span></span>
      {" · "}
      {err ? <span className="font-semibold text-[#8f1e18]" title={st}>{K.error}</span>
        : <span>{fmtA(K.ok, { platform: PLATFORM[platform ?? ""] ?? platform ?? "" })} · {fmtA(K.imported, { n: c.last_sync_count ?? 0 })}</span>}
      {!c.sync_enabled && <> · {K.off}</>}
      {err && <span className="mt-0.5 block truncate text-[#8f1e18] max-lg:hidden" title={st} dir="auto">{st.replace(/^error:\s*/, "")}</span>}
    </span>
  );
}

// Admin companies (D2, D6), ported from H/06-source-code/src/app/[locale]/admin/companies/page.tsx (inline C table moved to
// admin.json companies.*). Add, edit and delete; the last sync line per company and "Sync now" (M4 decision 6) with the
// reference result notice from ?synced=&n=&new=[&err=].
export const generateMetadata = adminTitle((t) => t.admin.nav.companies);

export default async function AdminCompanies({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const v = await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const L = A.companies;
  const K = careersDict[locale].admin;
  const synced = sp(q.synced);
  const all = await repo.listCompanies({ viewerId: v.id });
  const query = (sp(q.q) ?? "").trim().slice(0, 100);
  const needle = query.toLowerCase();
  const list = needle ? all.filter((c) => [c.name, c.name_ar, c.name_he, c.slug].some((s) => s?.toLowerCase().includes(needle))) : all;
  // 30 a page (site review, 13 Nov 2026): every row carries its edit form. `at` is a company's slug: after a save or
  // a sync the list opens on the page that holds that company (the #slug part never reaches the server).
  const at = list.findIndex((c) => c.slug === sp(q.at));
  const pg = pageSlice(list, at >= 0 ? String(Math.floor(at / ADMIN_PAGE) + 1) : sp(q.page));
  const b = `/${locale}/admin/companies`;
  const url = (page: number) => {
    const qs = new URLSearchParams({ ...(query ? { q: query } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString();
    return qs ? `${b}?${qs}` : b;
  };
  return (
    <>
      <PageHeader title={t.admin.nav.companies} />
      {/* D116 (UI-35): one line, the rest (the job sites and the daily sync) under "how sync works" */}
      {(() => {
        const [lead, ...rest] = L.intro.split(/(?<=\.)\s+/);
        return (
          <div className="mb-4 text-sm leading-6 text-ink-2" data-testid="companies-intro">
            <p>{lead}</p>
            {rest.length > 0 && (
              <details>
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-navy">{L.howItWorks}</summary>
                <p>{rest.join(" ")}</p>
              </details>
            )}
          </div>
        );
      })()}
      {synced !== undefined && (sp(q.err) !== undefined
        ? <Notice tone="red"><span className="break-words">{fmtA(L.failed, { e: sp(q.err) ?? "" })}</span></Notice>
        : <Notice>{fmtA(L.synced, { c: synced, n: sp(q.n) ?? "0", new: sp(q.new) ?? "0" })}</Notice>)}
      {sp(q.saved) && <Notice>{L.saved}</Notice>}
      {sp(q.deleted) && <Notice>{A.ui.deleted}</Notice>}
      {sp(q.error) && <Notice tone="red">{sp(q.error) === "blocked" ? guidance[locale].rec.blocked : A.ui.error}</Notice>}
      <form className="card mb-4 grid gap-2 p-2 sm:grid-cols-[1fr_auto]" role="search">
        <label className="relative min-w-0">
          <span className="sr-only">{t.common.search}</span>
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" aria-hidden />
          <input name="q" type="search" defaultValue={query} placeholder={L.name} className="input border-0 ps-10 focus:ring-0" />
        </label>
        <button className="btn btn-outline h-12">{t.common.search}</button>
      </form>
      <div className="space-y-2">
        <details className="card overflow-hidden border-dashed" open={!all.length}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 p-4 font-bold text-navy"><Plus className="h-4 w-4" aria-hidden />{L.add}</summary>
          <Form locale={locale} L={L} slugLabel={t.admin.f.slug} />
        </details>
        {!list.length && <EmptyState title={L.empty} />}
        {pg.rows.map((c) => (
          // "Sync now" shows on the closed row (handoff admin/07-companies) from outside <details>: a button inside
          // <summary> is a nested interactive control (axe nested-interactive). The form lies over the row and the
          // summary keeps that space free: its inline end from sm up, the logo line on phones.
          <div key={c.id} className="relative">
            <details id={c.slug} className="card overflow-hidden">
              <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-3 p-4 ${c.careers_url ? "max-sm:flex-wrap sm:pe-48" : ""}`}>
                <CompanyLogo c={c} size={40} />
                <span className={`min-w-0 flex-1 ${c.careers_url ? "max-sm:basis-full" : ""}`}>
                  <span className="block break-words font-bold" dir="auto">{c.name} {c.name_ar && <span className="font-normal text-ink-2">· {c.name_ar}</span>}</span>
                  <span className="block text-xs text-ink-2"><span dir="ltr">{c.members}</span> {L.members} · <span dir="ltr">{c.jobs}</span> {L.jobs}</span>
                  <SyncLine c={c} locale={locale} L={L} K={K} />
                </span>
              </summary>
              {c.careers_url && c.last_sync_status?.startsWith("error") && (
                <details className="border-t border-line px-4 py-3 text-xs text-[#8f1e18] sm:px-5 lg:hidden">
                  <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{K.details}</summary>
                  <p className="break-words" dir="auto">{c.last_sync_status}</p>
                </details>
              )}
              <Form c={c} locale={locale} L={L} slugLabel={t.admin.f.slug} />
              <div className="flex justify-end px-4 pb-4 sm:px-5 sm:pb-5">
                <DeleteButton action={deleteCompany} fields={{ locale, id: c.id }} label={t.common.delete} title={L.deleteTitle}
                  body={c.jobs ? `${L.deleteBody} ${fmtA(L.deleteJobs, { n: c.jobs })}` : L.deleteBody} cancel={t.common.cancel} />
              </div>
            </details>
            {c.careers_url && (
              <form action={syncCompanyNow} className="absolute end-4 top-4 sm:top-6">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={c.id} />
                <SubmitButton className="btn btn-outline btn-sm max-lg:h-11" pendingText={K.syncing}><RefreshCw className="h-4 w-4" aria-hidden />{L.syncNow}</SubmitButton>
              </form>
            )}
          </div>
        ))}
      </div>
      <Pager locale={locale} p={pg} href={url} />
    </>
  );
}
