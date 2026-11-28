import guidance from "@/i18n/messages/guidance.json";
import { Plus } from "lucide-react";
import Link from "next/link";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { Flash } from "@/components/admin/Flash";
import { L10nFields } from "@/components/admin/L10nFields";
import { UrlField } from "@/components/admin/UrlField";
import { ProgramIcon } from "@/components/cards";
import { Check, Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import type { Dict, Locale } from "@/i18n";
import { adminDict, type AdminDict } from "@/i18n/admin";
import { adminTitle } from "@/lib/admin-meta";
import { tr } from "@/i18n/config";
import { repo } from "@/lib/data";
import { pageLocale, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import type { Program } from "@/lib/types";
import { deleteProgram, saveProgram } from "@/server/actions/admin";

const COLORS = ["#117286", "#4e8c74", "#6795a8", "#80a69e", "#a5b683", "#0a476d"];
const ICONS = ["rocket", "crown", "cpu", "sparkles", "network"];

// Admin programs (D7), ported from H/06-source-code/src/app/[locale]/admin/programs/page.tsx. Image fields are URL inputs with a
// preview (uploads come in M3); delete asks for confirmation.
function ProgramForm({ p, locale, t, A, next }: { p?: Program; locale: Locale; t: Dict; A: AdminDict; next: number }) {
  const F = t.admin.f;
  const P = t.programs;
  const C = A.content;
  return (
    <form action={saveProgram} className="space-y-4 border-t border-line p-4 sm:p-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={p?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
        <Field label={F.slug}><input name="slug" required defaultValue={p?.slug ?? ""} className="input" dir="ltr" pattern="[a-z0-9\-]{2,60}" autoCapitalize="none" autoCorrect="off" /></Field>
        <Field label={F.color}>
          <select name="color" defaultValue={p?.color ?? COLORS[0]} className="select" dir="ltr">
            {[...new Set([...(p?.color ? [p.color] : []), ...COLORS])].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label={C.icon}>
          <select name="icon" defaultValue={p?.icon ?? "network"} className="select" dir="ltr">{ICONS.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        </Field>
        <Field label={t.common.order}><input name="sort_order" type="number" inputMode="numeric" defaultValue={p?.sort_order ?? next} className="input" dir="ltr" /></Field>
      </div>
      <L10nFields name="title" labels={[F.titleAr, F.titleEn, F.titleHe]} value={p?.title} required maxLength={300} />
      <L10nFields name="summary" labels={[F.sumAr, F.sumEn, F.sumHe]} value={p?.summary} textarea rows={2} required maxLength={300} />
      <L10nFields name="body" labels={[F.descAr, F.descEn, F.descHe]} value={p?.body} textarea rows={4} required maxLength={5000} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
        <Field label={P.sessions}><input name="sessions_count" type="number" inputMode="numeric" min={0} max={200} defaultValue={p?.sessions_count ?? ""} className="input" dir="ltr" /></Field>
        <Field label={`${P.duration} (${C.months})`}><input name="duration_months" type="number" inputMode="numeric" min={0} max={200} defaultValue={p?.duration_months ?? ""} className="input" dir="ltr" /></Field>
        <UrlField name="image_url" label={C.imageUrl} value={p?.image_url} />
        <UrlField name="icon_url" label={C.iconUrl} value={p?.icon_url} />
      </div>
      <p className="mt-1 text-[12px] text-ink-2">{C.urlHint}</p>
      {[0, 1, 2, 3, 4].map((i) => (
        <L10nFields key={`a${i}`} name={`aud${i}`} labels={[`${P.forWho} ${i + 1} (AR)`, "EN", "HE"]} value={p?.target_audience?.[i]} maxLength={200} />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <L10nFields key={`b${i}`} name={`benefit${i}`} labels={[`${P.benefits} ${i + 1} (AR)`, "EN", "HE"]} value={p?.benefits[i]} maxLength={200} />
      ))}
      <Check name="is_active" label={t.common.active} defaultChecked={p?.is_active ?? true} />
      {/* UX review 13 Nov 2026, item 27: a program can be a group in the member area */}
      <Check name="is_group" label={guidance[locale].next.groups.admin} defaultChecked={p?.is_group ?? false} />
      {/* Closed by default (13 Nov 2026): an admin adds the members and only they see the group */}
      <Check name="group_closed" label={guidance[locale].next.groups.adminClosed} defaultChecked={p?.group_closed ?? true} />
      <SubmitButton className="btn btn-primary">{t.common.save}</SubmitButton>
    </form>
  );
}

export const generateMetadata = adminTitle((t) => t.admin.nav.programs);

export default async function AdminPrograms({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const programs = await repo.listPrograms({ all: true });
  const next = (programs.at(-1)?.sort_order ?? 0) + 1;
  return (
    <>
      <PageHeader title={t.admin.nav.programs} />
      <Flash q={q} A={A} />
      <div className="space-y-3">
        {programs.map((p) => (
          <div key={p.id} className="card overflow-hidden">
          <details id={`program-${p.slug}`}>
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: p.color }}><ProgramIcon name={p.icon} className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1 break-words font-bold">{tr(p.title, locale)}</span>
              {!p.is_active && <span className="badge badge-gray">{t.common.inactive}</span>}
              <span className="text-sm font-bold text-ink-2" dir="ltr">#{p.sort_order}</span>
            </summary>
            <ProgramForm p={p} locale={locale} t={t} A={A} next={next} />
            <div className="px-4 pb-4 text-end sm:px-5">
              <DeleteButton action={deleteProgram} fields={{ locale, id: p.id }} label={t.common.delete} title={A.ui.deleteTitle} body={A.ui.deleteBody} cancel={t.common.cancel} />
            </div>
          </details>
          {/* A group's members are managed on their own page (closed groups, 13 Nov 2026): the link sits under the row,
              visible without opening the form, and outside <summary> (a link inside it is a nested control) */}
          {p.is_group && (
            <p className="border-t border-line px-4 sm:px-5">
              <Link href={`/${locale}/admin/programs/${p.id}`} className="inline-flex min-h-11 items-center text-sm font-bold text-navy underline underline-offset-2" data-testid="group-manage">
                {guidance[locale].next.groups.manage}
              </Link>
            </p>
          )}
          </div>
        ))}
        <details className="card overflow-hidden border-dashed" open={!programs.length}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 p-4 font-bold text-navy"><Plus className="h-4 w-4" aria-hidden />{A.content.newProgram}</summary>
          <ProgramForm locale={locale} t={t} A={A} next={next} />
        </details>
      </div>
    </>
  );
}
