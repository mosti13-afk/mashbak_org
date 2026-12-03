import guidance from "@/i18n/messages/guidance.json";
import { seeksMentor } from "@/lib/insights";
import { fieldLabel } from "@/lib/member-labels";
import { ChevronDown, Download, Search } from "lucide-react";
import Link from "next/link";
import { Pager } from "@/components/admin/Pager";
import { StackTable } from "@/components/admin/StackTable";
import { Avatar, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { ConfirmButton, DeleteButton } from "@/components/admin/DeleteButton";
import { EmptyState } from "@/components/shell/page";
import { Dialog, SubmitButton } from "@/components/ui/client";
import { adminDict, fmtA } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { adminTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { displayName, fmtDate } from "@/lib/format";
import { pageLocale, pageSlice, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import { adminUpdateMember } from "@/server/actions/admin";
import { adminDeleteMember } from "@/server/actions/admin-ops";

const DAY = 86_400_000;
/** Days left of the 30-day deletion promise (Q31); negative when overdue. */
const daysLeft = (requested: string, now: number) => 30 - Math.floor((now - Date.parse(requested)) / DAY);

const STATUSES = ["active", "pending", "suspended"] as const;
const ROLES = ["admin", "member"] as const;

// Admin members (D3), ported from H/06-source-code/src/app/[locale]/admin/members/page.tsx. M2 adds status and role filters;
// the viewer's own row has no role or status buttons (decision 16). Suspending asks for confirmation. M3 (Q31, decision 12):
// a "Deletion requested" filter, a badge with the days left of 30, and "Delete account" behind a dialog naming the member.
export const generateMetadata = adminTitle((t) => t.admin.nav.members);

export default async function AdminMembers({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const me = await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const OP = opsDict[locale];
  const query = (sp(q.q) ?? "").trim().slice(0, 100);
  const needle = query.toLowerCase();
  const deletion = sp(q.status) === "deletion";
  const status = STATUSES.find((s) => s === sp(q.status)) ?? "";
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const now = Date.now();
  const role = ROLES.find((r) => r === sp(q.role)) ?? "";
  const [all, dropdowns] = await Promise.all([repo.listAllMembers(), repo.listDropdowns().catch(() => [])]);
  const list = all.filter((m) =>
    (!needle || [m.full_name_ar, m.full_name_en, m.email, m.company, m.headline].some((s) => s?.toLowerCase().includes(needle))) &&
    (!status || m.status === status) && (!role || m.role === role) && (!deletion || !!m.deletion_requested_at));
  const S = t.admin.statuses;
  const MN = guidance[locale].next.mentor;
  const ME = guidance[locale].next.mentee;
  // newest request first; members who only chose the goal come after
  const seekers = all.filter((m) => m.status === "active" && seeksMentor(m))
    .sort((a, z) => (z.mentee_requested_at ?? "").localeCompare(a.mentee_requested_at ?? ""));
  const SEEKERS_SHOWN = 8;
  const seeker = (m: (typeof all)[number]) => (
    <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5">
      <Avatar src={m.avatar_url} name={displayName(m, locale)} size={36} gender={m.gender} />
      <span className="min-w-0 flex-1">
        <Link href={`/${locale}/app/members/${m.id}`} className="-my-2.5 block truncate py-2.5 font-bold hover:underline" dir="auto">{displayName(m, locale)}</Link>
        <span className="block truncate text-xs text-ink-2" dir="auto">{[m.headline, m.company, fieldLabel(dropdowns, m, locale), m.years_experience != null ? `${m.years_experience}y` : null].filter(Boolean).join(" · ")}</span>
      </span>
    </li>
  );
  const requests = all.filter((m) => m.status === "active" && m.mentor_requested_at && !m.open_to_mentoring && m.id !== me.id)
    .sort((a, z) => (a.mentor_requested_at ?? "").localeCompare(z.mentor_requested_at ?? ""));
  const b = `/${locale}/admin/members`;
  // 30 a page (site review, 13 Nov 2026): the list is built for 500 members and more
  const pg = pageSlice(list, sp(q.page));
  const filters = { ...(query ? { q: query } : {}), ...(status ? { status } : deletion ? { status: "deletion" } : {}), ...(role ? { role } : {}) };
  const url = (page: number) => {
    const qs = new URLSearchParams({ ...filters, ...(page > 1 ? { page: String(page) } : {}) }).toString();
    return qs ? `${b}?${qs}` : b;
  };
  const backUrl = url(pg.page);
  const hidden = (id: string) => (
    <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={backUrl} /></>
  );
  return (
    <>
      <PageHeader title={t.admin.nav.members} sub={`${all.filter((m) => m.status === "active").length} ${t.admin.stats.members}`} />
      {sp(q.updated) && <Notice>{A.members.updated}</Notice>}
      {sp(q.deleted) && <Notice>{A.deletion.deleted}</Notice>}
      {sp(q.error) === "self" ? <Notice tone="red">{A.members.self}</Notice> : sp(q.error) && <Notice tone="red">{A.ui.error}</Notice>}
      <form className="card mb-5 grid gap-2 p-2 sm:grid-cols-[1fr_auto_auto_auto]" role="search">
        <label className="relative min-w-0">
          <span className="sr-only">{t.common.search}</span>
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" aria-hidden />
          <input name="q" type="search" defaultValue={query} placeholder={A.members.searchPh} className="input border-0 ps-10 focus:ring-0" />
        </label>
        <label className="min-w-0">
          <span className="sr-only">{t.common.status}</span>
          <select name="status" defaultValue={deletion ? "deletion" : status} className="select">
            <option value="">{A.members.anyStatus}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{S[s]}</option>)}
            <option value="deletion">{A.deletion.filter}</option>
          </select>
        </label>
        <label className="min-w-0">
          <span className="sr-only">{t.admin.role}</span>
          <select name="role" defaultValue={role} className="select">
            <option value="">{A.members.anyRole}</option>
            {ROLES.map((r) => <option key={r} value={r}>{A.members[r]}</option>)}
          </select>
        </label>
        <button className="btn btn-outline h-12">{t.common.search}</button>
      </form>
      {/* D116 (UI-33): the search comes first; the two mentor lists are folded under their titles with a count (the
          requests to approve open by themselves while there are any) */}
      {/* Mentor requests (Mostafa, 13 Nov 2026): the mentor label shows only after an admin approves */}
      <details id="mentor-requests" open={requests.length > 0} className="card group mb-3 scroll-mt-20 p-4" data-testid="mentor-requests">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
          <h2 className="min-w-0 flex-1 font-bold text-navy-ink">{MN.adminTitle} <span className="text-ink-2" dir="ltr">({requests.length})</span></h2>
          <ChevronDown className="h-5 w-5 shrink-0 text-ink-2 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <p className="mt-0.5 text-[14px] leading-6 text-ink-2">{MN.adminSub}</p>
        {requests.length ? (
          <ul className="mt-3 divide-y divide-line">
            {requests.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <Avatar src={m.avatar_url} name={displayName(m, locale)} size={36} gender={m.gender} />
                <span className="min-w-0 flex-1">
                  <Link href={`/${locale}/app/members/${m.id}`} className="-my-2.5 block truncate py-2.5 font-bold hover:underline" dir="auto">{displayName(m, locale)}</Link>
                  <span className="block truncate text-xs text-ink-2" dir="auto">{[m.headline, m.company, fieldLabel(dropdowns, m, locale), m.years_experience != null ? `${m.years_experience}y` : null].filter(Boolean).join(" · ")}</span>
                </span>
                <form action={adminUpdateMember}>{hidden(m.id)}<input type="hidden" name="mentor" value="approve" /><SubmitButton className="btn btn-secondary btn-sm max-lg:h-11">{MN.approve}</SubmitButton></form>
                <form action={adminUpdateMember}>{hidden(m.id)}<input type="hidden" name="mentor" value="decline" /><SubmitButton className="btn btn-outline btn-sm max-lg:h-11">{MN.decline}</SubmitButton></form>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-ink-2">{MN.none}</p>}
      </details>
      {/* Looking for a mentor (PLAN D108, Mostafa 2 Dec 2026): who asked, so the team knows; nothing to approve */}
      <details id="mentee-requests" className="card group mb-5 scroll-mt-20 p-4" data-testid="mentee-requests">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
          <h2 className="min-w-0 flex-1 font-bold text-navy-ink">{ME.adminTitle} <span className="text-ink-2" dir="ltr">({seekers.length})</span></h2>
          <ChevronDown className="h-5 w-5 shrink-0 text-ink-2 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <p className="mt-0.5 text-[14px] leading-6 text-ink-2">{ME.adminSub}</p>
        {seekers.length ? (
          <>
            <ul className="mt-3 divide-y divide-line">{seekers.slice(0, SEEKERS_SHOWN).map(seeker)}</ul>
            {seekers.length > SEEKERS_SHOWN && (
              <details className="mt-1" data-testid="mentee-more">
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-[14px] font-bold text-navy">{ME.more.replace("{n}", String(seekers.length))}</summary>
                <ul className="divide-y divide-line border-t border-line">{seekers.slice(SEEKERS_SHOWN).map(seeker)}</ul>
              </details>
            )}
          </>
        ) : <p className="mt-2 text-sm text-ink-2">{ME.none}</p>}
      </details>

      <StackTable
        cols={[t.common.name, t.common.headline, t.admin.role, t.common.status, t.common.date, t.common.actions]}
        empty={<EmptyState title={A.members.empty} />}
        rows={pg.rows.map((m) => {
          const name = displayName(m, locale);
          const self = m.id === me.id;
          const who = (
            <>
              <Avatar src={m.avatar_url} name={name} size={36} gender={m.gender} />
              <span className="min-w-0"><span className="block truncate font-bold group-hover:underline" dir="auto">{name}</span><span className="block truncate text-xs text-ink-2" dir="ltr">{m.email}</span></span>
            </>
          );
          return {
            key: m.id,
            cells: [
              // The name opens the member's profile. Only active members have one (member_profiles): the others stay plain.
              m.status === "active"
                ? <Link key="n" href={`/${locale}/app/members/${m.id}`} className="group flex min-w-0 items-center gap-3 max-lg:min-h-11">{who}</Link>
                : <div key="n" className="flex min-w-0 items-center gap-3">{who}</div>,
              <span key="h" className="text-ink-2" dir="auto">{m.headline}{m.company ? ` · ${m.company}` : ""}</span>,
              m.role === "admin" ? <span key="r" className="badge badge-navy">{t.common.admin}</span> : <span key="r" className="text-ink-2">-</span>,
              <span key="s" className="flex flex-wrap gap-1.5">
                <StatusBadge status={m.status} label={S[m.status]} />
                {m.deletion_requested_at ? (() => {
                  const left = daysLeft(m.deletion_requested_at, now);
                  return <span className="badge badge-red">{left >= 0 ? fmtA(A.deletion.daysLeft, { n: left }) : A.deletion.overdue}</span>;
                })() : null}
              </span>,
              <span key="d" className="whitespace-nowrap text-ink-2">{fmtDate(m.created_at, locale, { day: "numeric", month: "short", year: "numeric" })}</span>,
              self ? null : (
                <div key="a" className="flex flex-wrap gap-1.5">
                  {/* PLAN D90: the member's page (names, email, phone, channels, groups, events, messages) */}
                  <Link href={`${b}/${m.id}`} className="btn btn-secondary btn-sm max-lg:h-11" data-testid="member-manage">{OP.members.page.manage}</Link>
                  {m.status === "active" ? (
                    <Dialog trigger={t.admin.suspend} triggerClass="btn btn-outline btn-sm max-lg:h-11" title={`${t.admin.suspend}: ${name}`}>
                      <div className="flex flex-wrap justify-end gap-2">
                        <form action={adminUpdateMember}>
                          {hidden(m.id)}
                          <input type="hidden" name="status" value="suspended" />
                          <SubmitButton className="btn btn-danger">{t.admin.suspend}</SubmitButton>
                        </form>
                        <form method="dialog"><button className="btn btn-outline">{t.common.cancel}</button></form>
                      </div>
                    </Dialog>
                  ) : (
                    <form action={adminUpdateMember}>
                      {hidden(m.id)}
                      <SubmitButton className="btn btn-outline btn-sm max-lg:h-11">{t.admin.activate}</SubmitButton>
                      <input type="hidden" name="status" value="active" />
                    </form>
                  )}
                  {/* ADM-05: admin access opens every member's data and sending to all, so both ways ask first */}
                  <ConfirmButton action={adminUpdateMember} fields={{ locale, id: m.id, back: backUrl, role: m.role === "admin" ? "member" : "admin" }}
                    label={m.role === "admin" ? t.admin.makeMember : t.admin.makeAdmin}
                    title={fmtA(m.role === "admin" ? OP.members.removeAdminTitle : OP.members.makeAdminTitle, { name })}
                    body={m.role === "admin" ? OP.members.removeAdminBody : OP.members.makeAdminBody} cancel={t.common.cancel} />

                  {m.open_to_mentoring && (
                    <form action={adminUpdateMember}>
                      {hidden(m.id)}
                      <input type="hidden" name="mentor" value="remove" />
                      <SubmitButton className="btn btn-ghost btn-sm max-lg:h-11">{MN.remove}</SubmitButton>
                    </form>
                  )}
                  {m.deletion_requested_at ? (
                    <DeleteButton action={adminDeleteMember} fields={{ locale, id: m.id, back: backUrl }} label={A.deletion.delete}
                      title={fmtA(A.deletion.title, { name })} body={A.deletion.body} cancel={t.common.cancel} />
                  ) : null}
                </div>
              ),
            ],
          };
        })}
      />
      <Pager locale={locale} p={pg} href={url} />
      <p className="mt-4">
        <a href={`${b}/csv${new URLSearchParams(filters).toString() ? `?${new URLSearchParams(filters).toString()}` : ""}`} download className="btn btn-outline btn-sm max-lg:h-11" data-testid="members-csv">
          <Download className="h-4 w-4" aria-hidden />{A.events.csv}
        </a>
      </p>
      <p className="mt-4 text-xs text-ink-2"><Link href={b} className="tap-44 -mx-2.5 inline-block px-2.5 underline">{t.common.all}</Link> · <span dir="ltr">{list.length}/{all.length}</span></p>
    </>
  );
}
