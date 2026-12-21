import clsx from "clsx";
import { ExternalLink, Mail, Phone, Search } from "lucide-react";
import Link from "next/link";
import { BackLink, EmptyState } from "@/components/shell/page";
import { Notice, PageHeader, StatusBadge, Tabs } from "@/components/ui";
import { Dialog } from "@/components/ui/client";
import { adminDict, fmtA } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { count } from "@/i18n/count";
import { adminTitle } from "@/lib/admin-meta";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { labelFor } from "@/lib/dropdowns";
import { fieldsOf } from "@/lib/fields";
import { fmtDate, fmtDateTime, fmtRelative } from "@/lib/format";
import { isAhead } from "@/lib/newcomer";
import { rejectionNoticeSent } from "@/server/notify/hooks";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { ageOn, jerusalemToday } from "@/lib/schemas/application";
import { requireAdmin } from "@/lib/session";
import type { ApplicationStatus } from "@/lib/types";
import { reviewApplication } from "@/server/actions/apply";

// Ported from H/06-source-code/src/app/[locale]/admin/applications/page.tsx (D2, D1). The inline L block moved to
// app-dictionary.json admin.applications. Below lg the list and the detail are separate views (?id= shows the detail
// with a back link); from lg they sit side by side as in the reference.

const STATUSES = ["pending", "approved", "rejected"] as const;

export const generateMetadata = adminTitle((t) => t.admin.nav.applications);

export default async function Applications({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const OP = opsDict[locale].applications;
  const raw = sp(q.status);
  const status: ApplicationStatus | "all" = raw === "all" || STATUSES.includes(raw as ApplicationStatus) ? (raw as ApplicationStatus | "all") : "pending";
  const [all, dd] = await Promise.all([repo.listApplications(), repo.listDropdowns({ all: true }).catch(() => [])]);
  const L = t.admin.applications;
  const yn = (v: boolean | null | undefined) => (v === true ? siteDict[locale].application.yes : v === false ? siteDict[locale].application.no : "-");
  const today = jerusalemToday();
  // Search (28 Nov 2026: hundreds of applications on a launch day, and one long list was the only way to find a person):
  // name, email, company, title, or the digits of the phone, within the open tab. Kept through a decision and the tabs.
  const query = (sp(q.q) ?? "").trim().slice(0, 80);
  const needle = query.toLowerCase();
  const digits = query.replace(/\D/g, "");
  const matches = (a: (typeof all)[number]) => !needle
    || [a.full_name, a.email, a.company, a.headline].some((v) => (v ?? "").toLowerCase().includes(needle))
    || (digits.length >= 4 && (a.phone ?? "").replace(/\D/g, "").includes(digits.replace(/^0/, "")));
  const inTab = status === "all" ? all : all.filter((a) => a.status === status);
  const list = inTab.filter(matches);
  const id = sp(q.id);
  const picked = id ? all.find((a) => a.id === id) : undefined;
  const selected = picked ?? list[0];
  // PLAN D110: the time the rejection notice is due, whether that is still ahead, and whether it really went out
  const noticeAt = selected?.status === "rejected" ? selected.reject_notify_at ?? null : null;
  const noticeAhead = !!noticeAt && isAhead(noticeAt);
  const noticeSent = !!noticeAt && !noticeAhead && (await rejectionNoticeSent(selected.id).catch(() => false));
  const b = `/${locale}/admin/applications`;
  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries(o).filter((e): e is [string, string] => !!e[1])).toString();
    return p ? `${b}?${p}` : b;
  };
  const listHref = qs({ status: status === "pending" ? undefined : status, q: query || undefined });
  const S = t.admin.statuses;
  const countOf = (s: ApplicationStatus) => all.filter((a) => a.status === s).length;
  const field = (label: string, value: React.ReactNode) => (
    <div className="min-w-0 rounded-xl bg-sky px-3 py-2.5"><dt className="text-[12px] text-ink-2">{label}</dt><dd className="break-words text-[16px] font-bold">{value}</dd></div>
  );
  return (
    <>
      <PageHeader title={t.admin.nav.applications} actions={
        /* PLAN D123: the auto-accept list for people invited personally */
        <Link href={`${b}/auto-accept`} className="btn btn-outline" data-testid="auto-accept-link">{OP.autoAccept.open}</Link>
      } />
      {/* R17: moving an application back to pending while the same person has another pending one */}
      {sp(q.error) === "dup" && <Notice tone="red">{adminDict[locale].ui.errDupPending}</Notice>}
      {sp(q.done) === "approved" && <div data-testid="review-done"><Notice>{L.doneApproved}</Notice></div>}
      {sp(q.done) === "rejected" && <div data-testid="review-done"><Notice>{L.doneRejected}</Notice></div>}
      <Tabs items={[
        { href: qs({ q: query || undefined }), label: S.pending, active: status === "pending", count: countOf("pending") },
        { href: qs({ status: "approved", q: query || undefined }), label: S.approved, active: status === "approved", count: countOf("approved") },
        { href: qs({ status: "rejected", q: query || undefined }), label: S.rejected, active: status === "rejected", count: countOf("rejected") },
        { href: qs({ status: "all", q: query || undefined }), label: t.common.all, active: status === "all" },
      ]} />
      {(inTab.length > 5 || query) && (
        <form className={clsx("card mb-5 grid gap-2 p-2 sm:grid-cols-[1fr_auto]", picked && "hidden lg:grid")} role="search" data-testid="applications-search">
          {status !== "pending" && <input type="hidden" name="status" value={status} />}
          <label className="relative min-w-0">
            <span className="sr-only">{t.common.search}</span>
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" aria-hidden />
            <input name="q" type="search" defaultValue={query} placeholder={adminDict[locale].members.searchPh} className="input border-0 ps-10 focus:ring-0" />
          </label>
          <button className="btn btn-outline">{t.common.search}</button>
        </form>
      )}
      {list.length === 0 && !picked ? <EmptyState title={t.common.none} /> : (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <ul className={clsx("card h-fit divide-y divide-line overflow-hidden", picked && "hidden lg:block")} data-testid="applications-list">
            {list.map((a) => (
              <li key={a.id}>
                <Link href={qs({ status, q: query || undefined, id: a.id })} aria-current={selected?.id === a.id ? "true" : undefined}
                  className={clsx("block p-4 transition hover:bg-sky", selected?.id === a.id && "lg:bg-mint-soft/60")}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="bidi min-w-0 truncate font-bold" dir="auto">{a.full_name}</p>
                    <span className="shrink-0 text-xs text-mist">{fmtRelative(a.created_at, locale)}</span>
                  </div>
                  <p className="truncate text-sm text-ink-2" dir="auto">{a.headline}{a.company ? ` · ${a.company}` : ""}</p>
                </Link>
              </li>
            ))}
          </ul>
          {selected && (
            <article className={clsx("card min-w-0 p-5 sm:p-6", !picked && "hidden lg:block")} data-testid="application-detail">
              {/* D116 (UI-05): the review form holds the whole card, so its bar of buttons can stay at the bottom of the
                  screen on a phone while the application is read (a sticky element cannot leave its parent) */}
              <form action={reviewApplication} data-testid="review-form">
              {picked && <div className="lg:hidden"><BackLink href={listHref} label={t.common.back} /></div>}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="t-h2 bidi break-words" dir="auto">{selected.full_name}</h2>
                  <p className="break-words text-ink-2" dir="auto">{selected.headline}{selected.company ? ` · ${selected.company}` : ""}</p>
                </div>
                <StatusBadge status={selected.status} label={S[selected.status]} />
              </div>
              {/* D116 (UI-05): what the decision rests on first (experience, field, managing people, city), two tiles a row
                  on a phone too; contact details after them */}
              <dl className="mt-5 grid grid-cols-2 gap-2 text-sm" data-testid="application-fields">
                {field(t.common.years, <span dir="ltr">{selected.years_experience}</span>)}
                {field(t.common.sector, <span dir="auto">{fieldsOf(selected).map((k) => labelFor(dd, "WORK_SECTOR", k, locale)).filter(Boolean).join(locale === "ar" ? "، " : ", ") || "-"}</span>)}
                {field(L.manager, yn(selected.is_manager))}
                {field(t.common.city, <span dir="auto">{labelFor(dd, "CITY", selected.city, locale) || "-"}</span>)}
                {field(L.degree, labelFor(dd, "ACADEMIC_TITLE", selected.academic_title, locale) || "-")}
                {/* ADM-22, UI-03: the age in words («36 سنة»), the raw birth date only on hover; it was glued to the age */}
                {field(L.age, selected.date_of_birth ? <span title={selected.date_of_birth}>{count(locale, "year", ageOn(selected.date_of_birth, today))}</span> : "-")}
                {field(L.gender, selected.gender ? L[selected.gender] : "-")}
                {/* asked only on older applications (the form dropped both questions in Nov 2026) */}
                {selected.mentoring_participated != null && field(L.mentoring, yn(selected.mentoring_participated))}
                {selected.came_for === "conference" && <div className="col-span-2" data-testid="came-for-conference"><dt className="sr-only">{t.apply.cameForLabel}</dt><dd className="text-[14px] font-bold text-green-deep">{t.apply.cameFor}</dd></div>}
                {selected.referral_source && field(t.apply.source, labelFor(dd, "REFERRAL_SOURCE", selected.referral_source, locale) || "-")}
                {selected.linkedin_url && <div className="col-span-2"><dt className="sr-only">{t.common.linkedin}</dt><dd><a href={selected.linkedin_url} target="_blank" rel="noreferrer noopener" className="inline-flex h-11 items-center gap-1 font-bold text-navy"><ExternalLink aria-hidden className="h-4 w-4" />LinkedIn</a></dd></div>}
                <div className="col-span-2 flex min-w-0 items-center gap-2"><dt className="sr-only">{t.common.email}</dt><dd className="flex min-w-0 items-center gap-2"><Mail aria-hidden className="h-4 w-4 shrink-0 text-mist" /><a href={`mailto:${selected.email}`} className="break-all font-semibold hover:underline" dir="ltr">{selected.email}</a></dd></div>
                <div className="col-span-2 flex min-w-0 items-center gap-2"><dt className="sr-only">{t.common.phone}</dt><dd className="flex items-center gap-2"><Phone aria-hidden className="h-4 w-4 shrink-0 text-mist" /><a href={`tel:${selected.phone}`} className="font-semibold" dir="ltr">{selected.phone}</a></dd></div>
              </dl>
              {selected.motivation && (
                <div className="mt-5 rounded-xl bg-sky p-4">
                  <p className="mb-1 text-xs font-bold text-mist">{t.apply.motivation}</p>
                  <p className="whitespace-pre-line break-words leading-relaxed" dir="auto">{selected.motivation}</p>
                </div>
              )}
              <p className="mt-3 text-xs text-mist">{fmtDate(selected.created_at, locale)}{selected.age_confirmed ? " · 18+" : ""}{selected.flagged ? ` · ${L.flagged}` : ""}</p>
              {/* PLAN D110: when the rejection notice goes out, or that it went (only once it really did) */}
              {noticeAt && (noticeAhead || noticeSent) && (
                <p className="mt-2 text-[14px] leading-6 text-ink-2" data-testid="reject-notice">
                  {fmtA(noticeAhead ? OP.rejectNoticeDue : OP.rejectNoticeSent, { when: fmtDateTime(noticeAt, locale) })}
                </p>
              )}
              <div className="mt-5 space-y-3 border-t border-line pt-5">
                {/* The form's first submit button, disabled: Enter in a field submits nothing, so accepting and rejecting
                    happen only through their own dialogs (review of D97) */}
                <button type="submit" disabled hidden aria-hidden="true" tabIndex={-1} />
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={selected.id} />
                <input type="hidden" name="redirect" value={listHref} />
                <label className="block"><span className="label">{t.admin.note}</span><textarea name="note" rows={2} maxLength={2000} defaultValue={selected.review_note ?? ""} className="textarea min-h-0" dir="auto" /></label>
                <p className="text-[12px] leading-5 text-ink-2">{L.notifyHint}</p>
                <label className="flex min-h-11 items-center gap-2 text-[14px] text-ink-2"><input type="checkbox" name="silent" value="1" className="h-5 w-5 accent-navy" />{L.silent}</label>
              </div>
                {/* D116 (UI-05): on a phone accept and reject stay at the bottom of the screen while the application is read
                    (a direct child of the form, which holds the whole card: a sticky element cannot leave its parent) */}
                <div className="mt-3 flex gap-2 max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:-mx-5 max-lg:border-t max-lg:border-line max-lg:bg-white max-lg:px-5 sm:max-lg:-mx-6 sm:max-lg:px-6 max-lg:py-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:[&>*]:flex-1 sm:flex-wrap" data-testid="review-actions">
                  {/* Accepting sends the welcome at once and cannot be recalled either, so it asks first too (PLAN D97;
                      audit 22 Nov 2026, AD2: one click made a member and sent the welcome). Inside this form, like the
                      rejection dialog, so the note and the "don't notify" choice above go with it. */}
                  {selected.status === "approved"
                    ? <button name="status" value="approved" className="btn btn-primary">{t.admin.approve}</button>
                    : (
                      <Dialog trigger={t.admin.approve} triggerClass="btn btn-primary" title={fmtA(OP.approveTitle, { name: selected.full_name })}>
                        <p className="text-[14px] font-bold leading-6 text-ink">{OP.approveBody}</p>
                        <p className="mb-4 text-[12px] leading-5 text-ink-2">{OP.rejectSilentBody}</p>
                        <div className="mt-5 flex flex-wrap justify-end gap-2">
                          <button name="status" value="approved" className="btn btn-primary" data-testid="approve-send">{OP.approveSend}</button>
                        </div>
                      </Dialog>
                    )}
                  {/* ADM-06: rejecting opens a dialog with the reason. The notice goes out the next working morning (PLAN D110). The
                      dialog sits inside this form, so its reason field and its button submit with the note above. */}
                  <Dialog trigger={t.admin.reject} triggerClass="btn btn-outline" title={fmtA(OP.rejectTitle, { name: selected.full_name })}>
                    {/* An application already rejected: what is planned for it, not a new promise (review of D110) */}
                    <p className="text-[14px] font-bold leading-6 text-ink">{selected.status !== "rejected" ? OP.rejectBody : noticeAhead && noticeAt ? fmtA(OP.rejectNoticeDue, { when: fmtDateTime(noticeAt, locale) }) : OP.rejectNoNotice}</p>
                    <p className="mb-4 text-[12px] leading-5 text-ink-2">{OP.rejectSilentBody}</p>
                    <label className="block"><span className="label">{L.reason}</span><textarea name="reject_reason" rows={3} maxLength={1000} defaultValue={selected.reject_reason ?? ""} className="textarea min-h-0" dir="auto" /></label>
                    <div className="mt-5 flex flex-wrap justify-end gap-2">
                      <button name="status" value="rejected" className="btn btn-danger" data-testid="reject-send">{OP.rejectSend}</button>
                    </div>
                  </Dialog>
                  {selected.status !== "pending" && <button name="status" value="pending" className="btn btn-ghost">{S.pending}</button>}
                </div>
              </form>
            </article>
          )}
        </div>
      )}
    </>
  );
}
