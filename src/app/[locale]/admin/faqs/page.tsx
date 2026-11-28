import { Plus } from "lucide-react";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { Flash } from "@/components/admin/Flash";
import { L10nFields } from "@/components/admin/L10nFields";
import { Check, Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import type { Dict, Locale } from "@/i18n";
import { adminDict } from "@/i18n/admin";
import { adminTitle } from "@/lib/admin-meta";
import { tr } from "@/i18n/config";
import { repo } from "@/lib/data";
import { pageLocale, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import type { Faq } from "@/lib/types";
import { deleteFaq, saveFaq } from "@/server/actions/admin";

// Admin FAQs (D7), ported from H/06-source-code/src/app/[locale]/admin/faqs/page.tsx.
function FaqForm({ f, locale, t, next }: { f?: Faq; locale: Locale; t: Dict; next: number }) {
  const F = t.admin.f;
  return (
    <form action={saveFaq} className="space-y-4 border-t border-line p-4 sm:p-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={f?.id ?? ""} />
      <L10nFields name="question" labels={[F.qAr, F.qEn, F.qHe]} value={f?.question} required maxLength={300} />
      <L10nFields name="answer" labels={[F.aAr, F.aEn, F.aHe]} value={f?.answer} textarea rows={4} required maxLength={3000} />
      <div className="flex flex-wrap items-end gap-6">
        <Field label={t.common.order} className="w-28"><input name="sort_order" type="number" inputMode="numeric" defaultValue={f?.sort_order ?? next} className="input" dir="ltr" /></Field>
        <div className="pb-3"><Check name="is_active" label={t.common.active} defaultChecked={f?.is_active ?? true} /></div>
      </div>
      <SubmitButton className="btn btn-primary">{t.common.save}</SubmitButton>
    </form>
  );
}

export const generateMetadata = adminTitle((t) => t.admin.nav.faqs);

export default async function AdminFaqs({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const faqs = await repo.listFaqs({ all: true });
  const next = (faqs.at(-1)?.sort_order ?? 0) + 1;
  return (
    <>
      <PageHeader title={t.admin.nav.faqs} />
      <Flash q={q} A={A} />
      <div className="space-y-3">
        {faqs.map((f) => (
          <details key={f.id} className="card overflow-hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 p-4">
              <span className="text-sm font-bold text-ink-2" dir="ltr">#{f.sort_order}</span>
              <span className="min-w-0 flex-1 break-words font-bold">{tr(f.question, locale)}</span>
              {!f.is_active && <span className="badge badge-gray">{t.common.inactive}</span>}
            </summary>
            <FaqForm f={f} locale={locale} t={t} next={next} />
            <div className="px-4 pb-4 text-end sm:px-5">
              <DeleteButton action={deleteFaq} fields={{ locale, id: f.id }} label={t.common.delete} title={A.ui.deleteTitle} body={A.ui.deleteBody} cancel={t.common.cancel} />
            </div>
          </details>
        ))}
        <details className="card overflow-hidden border-dashed" open={!faqs.length}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 p-4 font-bold text-navy"><Plus className="h-4 w-4" aria-hidden />{A.content.newFaq}</summary>
          <FaqForm locale={locale} t={t} next={next} />
        </details>
      </div>
    </>
  );
}
