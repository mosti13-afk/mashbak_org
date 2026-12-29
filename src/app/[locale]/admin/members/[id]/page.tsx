import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StackTable } from "@/components/admin/StackTable";
import { BackLink, EmptyState } from "@/components/shell/page";
import { Avatar, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { KeptForm } from "@/components/ui/KeptForm";
import { adminDict } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { isLocale, tr } from "@/i18n/config";
import { fmt } from "@/i18n/member";
import { adminPageTitle } from "@/lib/admin-meta";
import { displayName, fmtDate, fmtRelative } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import { adminEditMember } from "@/server/actions/admin-member";
import { memberDetail } from "@/server/admin/member-detail";
import { templateLabel } from "@/server/notify/templates";

type Params = { params: Promise<{ locale: string; id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statusTone: Record<string, string> = { sent: "badge-mint", failed: "badge-red", simulated: "badge-amber", pending: "badge-navy", skipped: "badge-gray" };

/** The member's name as the page title (A11Y-02). */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale: raw, id } = await params;
  const locale = isLocale(raw) ? raw : "ar";
  const me = await requireAdmin(locale);
  const m = UUID.test(id) ? await memberDetail(me.id, id).catch(() => null) : null;
  return { title: adminPageTitle(locale, m ? displayName(m, locale) : opsDict[locale].members.page.back) };
}

// One member for the team (PLAN D90, review 16 Nov 2026 ADM-09; Mostafa 17 Nov: "build it next"): correct the names,
// email and phone (a wrong number made WhatsApp fail with no way to fix it), and see the member's channels, groups,
// events and latest messages in one place. Role, status and deletion stay on the members list.
export default async function AdminMember({ params, searchParams }: Params & { searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const me = await requireAdmin(locale);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const m = await memberDetail(me.id, id);
  if (!m) notFound();
  const q = await searchParams;
  const P = opsDict[locale].members.page;
  const L = adminDict[locale].notifications;
  const name = displayName(m, locale);
  const error = sp(q.error);
  const field = (label: string, input: React.ReactNode, hint?: string) => (
    <label className="block">
      <span className="label">{label}</span>
      {input}
      {hint && <span className="mt-1 block text-[12px] leading-5 text-ink-2">{hint}</span>}
    </label>
  );
  const regLabel = (s: string) => (P as Record<string, string>)[s] ?? s;
  const yesNo = (on: boolean) => <span className={`badge ${on ? "badge-mint" : "badge-gray"}`}>{on ? P.on : P.off}</span>;

  return (
    <>
      <BackLink href={`/${locale}/admin/members`} label={P.back} />
      <PageHeader title={name} sub={[m.headline, m.company].filter(Boolean).join(" · ") || undefined} />
      {sp(q.saved) && <Notice>{P.saved}</Notice>}
      {error === "email" ? <Notice tone="red">{P.emailTaken}</Notice> : error === "phone" ? <Notice tone="red">{P.badPhone}</Notice> : error === "phone_taken" ? <Notice tone="red">{P.phoneTaken}</Notice> : error ? <Notice tone="red">{adminDict[locale].ui.error}</Notice> : null}

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
        <section className="card p-4" data-testid="member-edit">
          <div className="mb-4 flex items-center gap-3">
            <Avatar src={m.avatar_url} name={name} size={48} gender={m.gender} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={m.status} label={(t.admin.statuses as Record<string, string>)[m.status] ?? m.status} />
                {m.role === "admin" && <span className="badge badge-navy">{t.common.admin}</span>}
              </p>
              <p className="mt-1 text-[12px] leading-5 text-ink-2">{P.joined}: {fmtDate(m.created_at, locale, { day: "numeric", month: "short", year: "numeric" })}</p>
            </div>
          </div>
          <h2 className="mb-3 font-bold text-navy-ink">{P.details}</h2>
          <KeptForm keep={`admin-member-${m.id}`} restore={!!error} action={adminEditMember} className="space-y-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={m.id} />
            {field(P.nameAr, <input name="full_name_ar" defaultValue={m.full_name_ar} maxLength={120} className="input" dir="rtl" />)}
            {field(P.nameEn, <input name="full_name_en" defaultValue={m.full_name_en} maxLength={120} className="input" dir="ltr" />)}
            {field(P.email, <input name="email" type="email" required defaultValue={m.email} maxLength={254} className="input" dir="ltr" autoComplete="off" />, P.emailHint)}
            {field(P.phone, <input name="phone" type="tel" defaultValue={m.phone ?? ""} maxLength={40} className="input" dir="ltr" autoComplete="off" />, P.phoneHint)}
            <SubmitButton className="btn btn-primary max-lg:h-12 max-lg:w-full">{P.save}</SubmitButton>
          </KeptForm>
          {m.status === "active" && (
            <p className="mt-4"><Link href={`/${locale}/app/members/${m.id}`} className="inline-flex min-h-11 items-center text-[14px] font-bold text-navy hover:underline">{P.openProfile}</Link></p>
          )}
        </section>

        <div className="flex flex-col gap-5 [&>*]:min-w-0">
          <section className="card p-4" data-testid="member-channels">
            <h2 className="mb-3 font-bold text-navy-ink">{P.channels}</h2>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-[14px]">
              <dt>{L.channels.email}</dt><dd>{yesNo(m.notify_email !== false)}</dd>
              {/* PLAN D115: an account first opened by phone has an email nobody proved yet */}
              <dt>{P.emailCheck}</dt>
              <dd><span className={`badge ${m.email_verified ? "badge-mint" : "badge-amber"}`} data-testid="email-verified">{m.email_verified ? P.emailVerified : P.emailUnverified}</span></dd>
              <dt>{P.whatsapp}</dt><dd>{yesNo(!!m.phone && m.notify_whatsapp !== false)}</dd>
              <dt>{P.sms}</dt><dd>{yesNo(!!m.notify_sms)}</dd>
              <dt>{P.phone}</dt>
              <dd>{m.phone ? <span className={`badge ${m.phone_verified_at ? "badge-mint" : "badge-amber"}`}>{m.phone_verified_at ? P.verified : P.unverified}</span> : <span className="text-ink-2">-</span>}</dd>
            </dl>
          </section>

          {/* PLAN D118: the CV and the member's one-time consent to pass it to a partner company, checked before a transfer */}
          <section className="card p-4" data-testid="member-cv">
            <h2 className="mb-3 font-bold text-navy-ink">{P.cv}</h2>
            <dl className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 text-[14px]">
              <dt>{P.cvFile}</dt>
              <dd className="text-end">{m.has_cv
                ? <a href={`/api/cv/member/${m.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-bold text-navy hover:underline">{P.cvOpen}</a>
                : <span className="text-ink-2">{P.cvNone}</span>}</dd>
              <dt>{P.cvShare}</dt>
              <dd className="text-end">
                <span className={`badge ${m.cv_share ? "badge-mint" : m.cv_share === false ? "badge-gray" : "badge-amber"}`} data-testid="cv-share">
                  {m.cv_share ? P.cvShareYes : m.cv_share === false ? P.cvShareNo : P.cvShareNone}
                </span>
                {m.cv_share_at && <span className="mt-1 block text-[12px] text-ink-2">{fmt(P.cvShareSince, { date: fmtDate(m.cv_share_at, locale, { day: "numeric", month: "short", year: "numeric" }) })}</span>}
              </dd>
            </dl>
          </section>

          <section className="card p-4" data-testid="member-groups">
            <h2 className="mb-2 font-bold text-navy-ink">{P.groups}</h2>
            {m.groups.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {m.groups.map((g) => <li key={g.id}><Link href={`/${locale}/admin/programs/${g.id}`} className="badge badge-navy inline-flex min-h-8 items-center hover:underline">{tr(g.title, locale)}</Link></li>)}
              </ul>
            ) : <p className="text-[14px] text-ink-2">{P.noGroups}</p>}
          </section>

          <section className="card p-4" data-testid="member-events">
            <h2 className="mb-2 font-bold text-navy-ink">{P.events}</h2>
            {m.events.length ? (
              <ul className="divide-y divide-line">
                {m.events.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-bold" dir="auto">{tr(e.title, locale)}</span>
                      <span className="block text-[12px] text-ink-2">{fmtDate(e.starts_at, locale, { day: "numeric", month: "short", year: "numeric" })}</span>
                    </span>
                    <span className={`badge shrink-0 ${e.status === "attended" ? "badge-mint" : e.status === "cancelled" ? "badge-gray" : "badge-navy"}`}>{regLabel(e.status)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[14px] text-ink-2">{P.noEvents}</p>}
          </section>
        </div>
      </div>

      <section className="mt-5" data-testid="member-messages">
        <h2 className="mb-3 font-bold text-navy-ink">{P.messages}</h2>
        <StackTable
          cols={[L.when, L.channel, L.template, L.status, L.error]}
          empty={<EmptyState title={P.noMessages} />}
          rows={m.messages.map((r) => ({
            key: r.id,
            cells: [
              <time key="w" dateTime={r.created_at} className="whitespace-nowrap text-ink-2">{fmtRelative(r.created_at, locale)}</time>,
              <span key="c">{(L.channels as Record<string, string>)[r.channel] ?? r.channel}</span>,
              <span key="t" className="break-words" dir="auto" title={r.template ?? undefined}>{templateLabel(r.template, locale)}</span>,
              <span key="s" className={`badge ${statusTone[r.status] ?? "badge-gray"}`}>{(L.statuses as Record<string, string>)[r.status] ?? r.status}</span>,
              r.error ? <span key="e" className="break-words text-xs text-ink-2" dir="ltr">{r.error.slice(0, 200)}</span> : null,
            ],
          }))}
        />
      </section>
    </>
  );
}
