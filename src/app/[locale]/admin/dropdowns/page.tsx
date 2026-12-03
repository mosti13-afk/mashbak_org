import { Check as CheckIcon, Plus, X } from "lucide-react";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { Flash } from "@/components/admin/Flash";
import { Pager } from "@/components/admin/Pager";
import { L10nFields } from "@/components/admin/L10nFields";
import { EmptyState } from "@/components/shell/page";
import { Check, Field, PageHeader, Tabs } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { adminDict } from "@/i18n/admin";
import { adminTitle } from "@/lib/admin-meta";
import type { Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { pageLocale, pageSlice, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import type { DropdownOption } from "@/lib/types";
import { approveDropdown, removeDropdown, saveDropdown } from "@/server/actions/admin";

// Admin dropdown lists (D10), ported from H/06-source-code/src/app/[locale]/admin/dropdowns/page.tsx. The admin view lists inactive
// and pending options too (listDropdowns({ all: true }), no built-in fallback). REFERRAL_SOURCE is new (Q29).
const TYPES = [
  "CITY", "WORK_SECTOR", "ORGANIZATION", "INDUSTRY", "ACADEMIC_TITLE", "YEARS_OF_EXPERIENCE", "CAREER_GOAL", "CURRENT_INTERESTS",
  "TOP_CAREER_CHALLENGE", "INTERESTED_OPPORTUNITIES_ACTIVITIES", "INTERESTED_IN_MENTORING", "REFERRAL_SOURCE",
] as const;

const labelOf = (d: DropdownOption, locale: Locale) => d.label?.[locale] || d.label?.ar || d.key;

export const generateMetadata = adminTitle((t) => t.admin.nav.dropdowns);

export default async function AdminDropdowns({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const L = A.dropdowns;
  const typeName = (ty: string) => (L.types as Record<string, string>)[ty] ?? ty;
  const all = await repo.listDropdowns({ all: true });
  const types = [...new Set<string>([...TYPES, ...all.map((d) => d.type)])];
  const type = types.find((ty) => ty === sp(q.type)) ?? types[0];
  const b = `/${locale}/admin/dropdowns`;
  const pending = all.filter((d) => d.status === "pending");
  // D116 (UI-34): the options in use first, the switched-off ones after them
  const items = all.filter((d) => d.type === type && d.status === "approved").sort((a, z) => Number(z.is_active) - Number(a.is_active) || a.sort_order - z.sort_order);
  // 30 a page (site review, 13 Nov 2026): a list such as cities or skills runs to hundreds of rows, each with its form
  const pg = pageSlice(items, sp(q.page));
  const hidden = (ty = type) => <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="type" value={ty} /></>;

  return (
    <>
      <PageHeader title={t.admin.nav.dropdowns} />
      <Flash q={q} A={A} />
      {pending.length > 0 && (
        <section className="card mb-5 p-4 sm:p-5" aria-labelledby="pending-title">
          <h2 id="pending-title" className="flex items-center gap-2 font-bold">{L.pending}<span className="badge badge-amber" dir="ltr">{pending.length}</span></h2>
          <p className="mb-3 text-xs text-ink-2">{L.pendingHint}</p>
          <ul className="divide-y divide-line">
            {pending.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2 py-2" data-testid="pending-option">
                <span className="badge badge-gray">{typeName(d.type)}</span>
                <span className="min-w-0 flex-1 break-words font-semibold" dir="auto">{d.key}</span>
                {(["1", "0"] as const).map((a) => (
                  <form key={a} action={approveDropdown}>
                    {hidden(d.type)}
                    <input type="hidden" name="id" value={d.id} /><input type="hidden" name="key" value={d.key} /><input type="hidden" name="approve" value={a} />
                    <SubmitButton className={a === "1" ? "btn btn-secondary btn-sm max-lg:h-11" : "btn btn-outline btn-sm max-lg:h-11"}>
                      {a === "1" ? <CheckIcon className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}{a === "1" ? L.approve : L.reject}
                    </SubmitButton>
                  </form>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Tabs items={types.map((ty) => ({ href: `${b}?type=${encodeURIComponent(ty)}`, label: typeName(ty), active: ty === type, count: all.filter((d) => d.type === ty && d.status === "approved").length }))} />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px] [&>*]:min-w-0">
        <div>
        {items.length ? (
          <ul className="card divide-y divide-line overflow-hidden">
            {pg.rows.map((d) => (
              <li key={d.id}>
                <details>
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-3">
                    <span className="w-8 shrink-0 text-xs text-ink-2" dir="ltr">#{d.sort_order}</span>
                    <span className="min-w-0 flex-1 break-words font-semibold" dir="auto">{labelOf(d, locale)}</span>
                    {!d.is_active && <span className="badge badge-gray">{L.inactive}</span>}
                  </summary>
                  <form action={saveDropdown} className="space-y-3 border-t border-line bg-sky/50 p-4">
                    {hidden()}<input type="hidden" name="id" value={d.id} />
                    <div className="grid gap-3 sm:grid-cols-[1fr_100px] [&>*]:min-w-0">
                      <Field label={L.value}><input name="key" required maxLength={120} defaultValue={d.key} className="input" dir="auto" /></Field>
                      <Field label={L.order}><input name="sort_order" type="number" inputMode="numeric" defaultValue={d.sort_order} className="input" dir="ltr" /></Field>
                    </div>
                    <L10nFields name="label" labels={["AR", "EN", "HE"]} value={{ ar: d.label?.ar ?? "", en: d.label?.en ?? "", he: d.label?.he ?? "" }} maxLength={120} />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Check name="is_active" label={L.active} defaultChecked={d.is_active} />
                      <SubmitButton className="btn btn-primary btn-sm max-lg:h-11">{L.save}</SubmitButton>
                    </div>
                  </form>
                  <div className="bg-sky/50 px-4 pb-3 text-end">
                    <DeleteButton action={removeDropdown} fields={{ locale, type, id: d.id }} label={t.common.delete} title={A.ui.deleteTitle} body={A.ui.deleteBody} cancel={t.common.cancel} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : <EmptyState title={L.empty} />}
          <Pager locale={locale} p={pg} href={(page) => `${b}?type=${encodeURIComponent(type)}${page > 1 ? `&page=${page}` : ""}`} />
        </div>

        <form action={saveDropdown} className="card h-fit space-y-3 p-5">
          {hidden()}
          <h2 className="flex items-center gap-2 font-bold"><Plus className="h-4 w-4" aria-hidden />{L.add}</h2>
          <label className="block">
            <span className="sr-only">{L.add}</span>
            <textarea name="keys" rows={6} required className="textarea" dir="auto" />
          </label>
          <p className="text-xs text-ink-2">{L.addHint}</p>
          <Field label={L.order}><input name="sort_order" type="number" inputMode="numeric" defaultValue={(items.at(-1)?.sort_order ?? 0) + 1} className="input" dir="ltr" /></Field>
          <SubmitButton className="btn btn-primary w-full">{L.save}</SubmitButton>
        </form>
      </div>
    </>
  );
}
