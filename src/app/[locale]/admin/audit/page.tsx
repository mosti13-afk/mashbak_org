import Link from "next/link";
import { StackTable } from "@/components/admin/StackTable";
import { EmptyState } from "@/components/shell/page";
import { PageHeader } from "@/components/ui";
import { adminDict } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { adminTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { fmtDate, fmtRelative, fmtTime } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import type { AuditAction } from "@/lib/types";

// Admin audit log (D12, docs/plans/M2.md decision 10 and 16). No handoff screen: it reuses the delivery-log table layout.
// detail holds ids, keys and changed field names only, so it is shown as compact key=value pairs.
const PAGE = 50;

function summary(detail: Record<string, unknown>): string {
  return Object.entries(detail ?? {})
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(",") : typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)}`)
    .join(" ")
    .slice(0, 300);
}

export const generateMetadata = adminTitle((_t, _o, locale) => adminDict[locale].nav.audit);

export default async function AdminAudit({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const L = A.audit;
  // ADM-11 (16 Nov 2026): the actions the code writes beyond the first 22 get their names too, so they can be filtered
  const labels = { ...L.actions, ...opsDict[locale].auditActions } as Record<AuditAction, string>;
  const actions = Object.keys(labels) as AuditAction[];
  const action = actions.find((a) => a === sp(q.action));
  const beforeN = Number(sp(q.before));
  const before = Number.isInteger(beforeN) && beforeN > 0 ? beforeN : undefined;
  const rows = await repo.listAudit({ limit: PAGE, before, action });
  const b = `/${locale}/admin/audit`;
  const base: Record<string, string> = action ? { action } : {};
  const older = rows.length === PAGE ? `${b}?${new URLSearchParams({ ...base, before: String(rows.at(-1)!.id) })}` : null;
  return (
    <>
      <PageHeader title={A.nav.audit} sub={L.intro} />
      <form className="card mb-4 flex flex-wrap items-end gap-2 p-3" aria-label={A.ui.filter}>
        <label className="min-w-0 flex-1 sm:max-w-xs"><span className="label">{L.action}</span>
          <select name="action" defaultValue={action ?? ""} className="select">
            <option value="">{L.allActions}</option>
            {actions.map((a) => <option key={a} value={a}>{labels[a]}</option>)}
          </select>
        </label>
        <button className="btn btn-outline h-12">{A.ui.filter}</button>
      </form>
      <StackTable
        cols={[L.when, L.admin, L.action, L.detail]}
        empty={<EmptyState title={L.empty} />}
        rows={rows.map((r) => ({
          key: r.id,
          cells: [
            <time key="w" dateTime={r.created_at} title={`${fmtDate(r.created_at, locale)} ${fmtTime(r.created_at, locale)}`} className="whitespace-nowrap text-ink-2">{fmtRelative(r.created_at, locale)}</time>,
            <span key="a" className="font-semibold" dir="auto">{r.actor_name ?? A.ui.system}</span>,
            <span key="c"><span className="block font-bold">{labels[r.action] ?? r.action}</span><code className="text-[12px] text-ink-2" dir="ltr">{r.action}</code></span>,
            <code key="d" className="block break-all text-[12px] text-ink-2" dir="ltr">{summary(r.detail)}</code>,
          ],
        }))}
      />
      {(older || before) && (
        <nav className="mt-4 flex flex-wrap gap-2">
          {before && <Link href={action ? `${b}?action=${action}` : b} className="btn btn-outline btn-sm max-lg:h-11">{A.ui.newest}</Link>}
          {older && <Link href={older} className="btn btn-outline btn-sm max-lg:h-11">{A.ui.older}</Link>}
        </nav>
      )}
    </>
  );
}
