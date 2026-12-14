import { Mail, Phone } from "lucide-react";
import { BackLink } from "@/components/shell/page";
import { Notice, PageHeader } from "@/components/ui";
import { adminDict, fmtA } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { adminTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import { addPreapproved, removePreapproved } from "@/server/actions/preapproved";

// Auto-accept list (PLAN D123, Mostafa 14 Dec 2026): the emails and phones of people invited personally; an application
// from one of them is accepted at once. Admins only (the page, the actions and the table's RLS).

export const generateMetadata = adminTitle((_t, o) => o.applications.autoAccept.title);

const count = (v: string | undefined) => (v && /^\d{1,4}$/.test(v) ? Number(v) : null);

export default async function AutoAccept({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = opsDict[locale].applications.autoAccept;
  const list = await repo.listPreapproved();
  const added = count(sp(q.added));
  const invalid = count(sp(q.invalid));
  const acceptedNow = count(sp(q.accepted));
  return (
    <>
      <BackLink href={`/${locale}/admin/applications`} label={t.admin.nav.applications} />
      <PageHeader title={A.title} sub={A.hint} />
      {sp(q.error) && <Notice tone="red">{adminDict[locale].ui.error}</Notice>}
      {added !== null && <div data-testid="auto-accept-added"><Notice>{fmtA(A.added, { n: added })}</Notice></div>}
      {!!acceptedNow && <div data-testid="auto-accept-accepted"><Notice>{fmtA(A.acceptedNow, { n: acceptedNow })}</Notice></div>}
      {!!invalid && <div data-testid="auto-accept-invalid"><Notice tone="red">{fmtA(A.invalid, { n: invalid })}</Notice></div>}
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <form action={addPreapproved} className="card h-fit space-y-4 p-5 sm:p-6" data-testid="auto-accept-form">
          <input type="hidden" name="locale" value={locale} />
          <label className="block">
            <span className="label">{A.label}</span>
            <textarea name="list" rows={8} required maxLength={40000} className="textarea" dir="ltr" />
          </label>
          <label className="block">
            <span className="label">{A.note}</span>
            <input name="note" maxLength={200} placeholder={A.notePh} className="input" dir="auto" />
          </label>
          <button className="btn btn-primary w-full sm:w-auto">{A.add}</button>
        </form>
        <section className="card min-w-0 p-5 sm:p-6" data-testid="auto-accept-list">
          <h2 className="text-[16px] font-bold text-navy-ink">{fmtA(A.count, { n: list.length })}</h2>
          {list.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">{A.empty}</p> : (
            <ul className="mt-3 divide-y divide-line">
              {list.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-2">
                  {e.kind === "email"
                    ? <Mail aria-label={A.email} className="h-4 w-4 shrink-0 text-mist" />
                    : <Phone aria-label={A.phone} className="h-4 w-4 shrink-0 text-mist" />}
                  <div className="min-w-0 flex-1">
                    <p className="break-all font-semibold" dir="ltr">{e.value}</p>
                    <p className="text-[12px] leading-5 text-ink-2">
                      {e.note ? <span dir="auto">{e.note} · </span> : null}
                      {e.used_at ? A.used : fmtA(A.expires, { when: fmtDate(e.expires_at, locale) })}
                    </p>
                  </div>
                  <form action={removePreapproved}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={e.id} />
                    <button className="btn btn-ghost min-h-11">{A.remove}</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
