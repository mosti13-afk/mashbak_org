import guidance from "@/i18n/messages/guidance.json";
import { Plus } from "lucide-react";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { Flash } from "@/components/admin/Flash";
import { L10nFields } from "@/components/admin/L10nFields";
import { UrlField } from "@/components/admin/UrlField";
import { Avatar, Check, Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import type { Dict, Locale } from "@/i18n";
import { adminDict, type AdminDict } from "@/i18n/admin";
import { adminTitle } from "@/lib/admin-meta";
import { tr } from "@/i18n/config";
import { repo } from "@/lib/data";
import { pageLocale, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import type { MemberReview } from "@/lib/types";
import { deleteReview, saveReview } from "@/server/actions/admin";

// Admin testimonials (D7), ported from H/06-source-code/src/app/[locale]/admin/reviews/page.tsx.
function ReviewForm({ r, locale, t, A, next }: { r?: MemberReview; locale: Locale; t: Dict; A: AdminDict; next: number }) {
  const F = t.admin.f;
  const G = guidance[locale].stories;
  return (
    <form action={saveReview} className="space-y-4 border-t border-line p-4 sm:p-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={r?.id ?? ""} />
      <L10nFields name="name" labels={[F.nameAr, F.nameEn, F.nameHe]} value={r?.name} required maxLength={120} />
      <L10nFields name="role" labels={[F.roleAr, F.roleEn, F.roleHe]} value={r?.role_title} required maxLength={120} />
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr_120px] [&>*]:min-w-0">
        <Field label={F.org}><input name="organization" defaultValue={r?.organization ?? ""} maxLength={120} className="input" dir="auto" /></Field>
        <UrlField name="photo_url" label={F.photo} value={r?.photo_url} />
        <Field label={t.common.order}><input name="sort_order" type="number" inputMode="numeric" defaultValue={r?.sort_order ?? next} className="input" dir="ltr" /></Field>
      </div>
      <p className="mt-1 text-[12px] text-ink-2">{A.content.urlHint}</p>
      {/* a short line in the member's own words, shown in bold above the quote on the home page (11 Nov 2026) */}
      <L10nFields name="headline" labels={[G.headlineAr, G.headlineEn, G.headlineHe]} value={r?.headline} maxLength={90} />
      <p className="mt-1 text-[12px] text-ink-2">{G.headlineHint}</p>
      <L10nFields name="quote" labels={[F.quoteAr, F.quoteEn, F.quoteHe]} value={r?.quote} textarea rows={6} required maxLength={1000} />
      <Check name="is_active" label={t.common.active} defaultChecked={r?.is_active ?? true} />
      <SubmitButton className="btn btn-primary">{t.common.save}</SubmitButton>
    </form>
  );
}

export const generateMetadata = adminTitle((t) => t.admin.nav.reviews);

export default async function AdminReviews({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const reviews = await repo.listReviews({ all: true });
  const next = (reviews.at(-1)?.sort_order ?? 0) + 1;
  return (
    <>
      <PageHeader title={t.admin.nav.reviews} />
      <Flash q={q} A={A} />
      <div className="space-y-3">
        {reviews.map((r) => (
          <details key={r.id} className="card group overflow-hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-4 p-4">
              <Avatar src={r.photo_url} name={tr(r.name, locale)} size={48} />
              <div className="min-w-0 flex-1">
                <p className="break-words font-bold">{tr(r.name, locale)} {!r.is_active && <span className="badge badge-gray ms-1">{t.common.inactive}</span>}</p>
                <p className="truncate text-sm text-ink-2">{tr(r.quote, locale)}</p>
              </div>
              <span className="text-sm font-bold text-ink-2" dir="ltr">#{r.sort_order}</span>
            </summary>
            <ReviewForm r={r} locale={locale} t={t} A={A} next={next} />
            <div className="px-4 pb-4 text-end sm:px-5">
              <DeleteButton action={deleteReview} fields={{ locale, id: r.id }} label={t.common.delete} title={A.ui.deleteTitle} body={A.ui.deleteBody} cancel={t.common.cancel} />
            </div>
          </details>
        ))}
        <details className="card overflow-hidden border-dashed" open={!reviews.length}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 p-4 font-bold text-navy"><Plus className="h-4 w-4" aria-hidden />{A.content.newReview}</summary>
          <ReviewForm locale={locale} t={t} A={A} next={next} />
        </details>
      </div>
    </>
  );
}
