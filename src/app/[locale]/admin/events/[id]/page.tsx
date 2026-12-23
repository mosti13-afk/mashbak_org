import { Download, Pencil, QrCode } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { DoorScanner } from "@/components/app/DoorScanner";
import { EventForm } from "@/components/admin/EventForm";
import { TablesTab } from "@/components/admin/TablesTab";
import { StackTable } from "@/components/admin/StackTable";
import { BackLink, EmptyState, SearchBox } from "@/components/shell/page";
import { Avatar, Notice, PageHeader, StatusBadge, Tabs } from "@/components/ui";
import { Dialog, SubmitButton } from "@/components/ui/client";
import { adminDict, fmtA } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { tablesDict } from "@/i18n/event-tables";
import { isLocale, tr } from "@/i18n/config";
import type { Metadata } from "next";
import { adminPageTitle } from "@/lib/admin-meta";
import { matchesRegistration } from "@/lib/admin-search";
import { repo } from "@/lib/data";
import { memberPhones, UNDO_CHECKIN_MS } from "@/lib/data/pg/admin-attention";
import { doorTables } from "@/lib/data/pg/event-tables";
import { displayName, fmtDateTime, fmtTime } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { CheckinSchema } from "@/lib/schemas/admin-ops";
import { requireAdmin } from "@/lib/session";
import { num } from "@/lib/settings";
import { checkinTicket, deleteEvent, promoteWaitlist, setEventHelper, undoCheckinAction } from "@/server/actions/admin-ops";
import { autoFlowAction, sendEventStepAction } from "@/server/actions/event-wa";
import { attendanceStats } from "@/server/notify/event-wa";
import { EVENT_STEPS } from "@/server/notify/event-wa-rules";
import guidance from "@/i18n/messages/guidance.json";
import uiClient from "@/i18n/messages/ui-client.json";
import { eventError } from "../errors";

const TABS = ["registrations", "attendance", "tables", "checkin", "survey", "details"] as const;
type Tab = (typeof TABS)[number];

// Admin event (D4, CL-11), ported from H/06-source-code/src/app/[locale]/admin/events/[id]/page.tsx. Tabs: Registrations
// (attendees, CSV, promote from the waitlist), Check-in (decision 6: the ticket QR opens this tab with ?code=, a preview
// card and a POST "Check in" button; manual entry below), Details (EventForm, cover upload, delete behind a dialog).
/** The event's own name as the page title (A11Y-02); the Admin layout adds «الإدارة: … | مشبك». */
export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const { locale: raw, id } = await params;
  const locale = isLocale(raw) ? raw : "ar";
  const e = /^[0-9a-f-]{36}$/i.test(id) ? await repo.getEvent(id).catch(() => null) : null;
  return { title: adminPageTitle(locale, e ? tr(e.title, locale) : adminDict[locale].events.details) };
}

export default async function AdminEvent({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const q = await searchParams;
  const A = adminDict[locale];
  const E = A.events;
  const e = await repo.getEvent(id);
  if (!e) notFound();
  const code = sp(q.code);
  const result = sp(q.result);
  const asked = sp(q.tab);
  const tab: Tab = TABS.find((x) => x === asked) ?? (code || result ? "checkin" : "registrations");
  const att = await repo.listAttendees(id);
  const active = att.filter((a) => a.status !== "cancelled");
  const waiting = att.filter((a) => a.status === "waitlist").length;
  const checked = att.filter((a) => a.checked_in_at).length;
  const b = `/${locale}/admin/events/${id}`;
  const S = t.admin.statuses;
  const hidden = <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={id} /></>;
  const parsed = code ? CheckinSchema.safeParse({ event_id: id, code }) : null;
  const preview = tab === "checkin" && parsed?.success ? await repo.checkinPreview(id, parsed.data.code) : null;
  // The table numbers of the people checked in (D127)
  const seats = tab === "registrations" || tab === "checkin" ? await doorTables(id).catch(() => null) : null;
  const inCode = parsed?.success ? att.find((a) => a.checkin_code === parsed.data.code) : undefined;
  const tableOf = (reg: string) => { const n = seats?.get(reg); return n ? fmtA(tablesDict[locale].door.table, { n }) : tablesDict[locale].door.none; };
  const doneTable = seats && inCode ? <> · <span data-testid="checkin-table">{tableOf(inCode.id)}</span></> : null;
  const [programs, settings] = tab === "details" ? await Promise.all([repo.listPrograms({ all: true }), repo.getSettings()]) : [[], null];
  // The survey after the event (Mostafa, 13 Nov 2026): answers stay anonymous here, only the numbers and the texts
  const survey = tab === "survey" ? await repo.surveyResults(id) : null;
  const SV = guidance[locale].next.survey;
  // Attendance (Mostafa, 16 Nov 2026, PLAN D84): confirmations by WhatsApp button, the show rate, the messages per step
  const stats = tab === "attendance" ? await attendanceStats(id) : null;
  const AT = E.attendance;
  const pct = (x: number) => String(Math.round(x * 100));
  const sentWa = sp(q.wa);
  // Door helpers (13 Nov 2026): members who check tickets in for this event from their own phone
  const helpers = tab === "checkin" ? await repo.listEventHelpers(id) : [];
  const D = guidance[locale].next.door;
  const G = guidance[locale].next.groups;
  const helper = sp(q.helper);
  const err = eventError(sp(q.error), A);
  const promoted = sp(q.promoted);
  // CON-06 (16 Nov 2026): one date and time shape, 24-hour in every language («الخميس، 19 نوفمبر · 19:00»)
  const when = fmtDateTime(e.starts_at, locale);
  const OE = opsDict[locale].events;
  const undo = sp(q.undo);
  // ADM-10: the registrations search (name, email or phone) and the two-minute undo of a check-in
  const query = (sp(q.q) ?? "").trim().slice(0, 100);
  const phones = tab === "registrations" && /\d{3}/.test(query) ? await memberPhones(att.map((a) => a.member_id)) : new Map<string, string>();
  const shown = query ? att.filter((a) => matchesRegistration(query, { names: [a.member.full_name_ar, a.member.full_name_en], email: a.member.email, phone: phones.get(a.member_id) })) : att;
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const now = Date.now();
  return (
    <>
      <BackLink href={`/${locale}/admin/events`} label={t.admin.nav.events} />
      <PageHeader title={tr(e.title, locale)} sub={when}
        actions={<>
          {/* The edit form is the last tab; this button says so in words (Mostafa, 14 Nov 2026) */}
          {tab !== "details" && <Link href={`${b}?tab=details`} data-testid="event-edit" className="btn btn-primary btn-sm max-lg:h-11"><Pencil className="h-4 w-4" aria-hidden />{t.admin.editEvent}</Link>}
          <Link href={`/${locale}/app/events/${id}`} className="btn btn-outline btn-sm max-lg:h-11">{OE.eventPage}</Link>
        </>} />
      <p className="-mt-2 mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-2">
        <StatusBadge status={e.status} label={S[e.status]} />
        <span>{fmtA(E.taken, { n: e.capacity ? `${e.registered_count} / ${e.capacity}` : e.registered_count })}</span>
        <span>{fmtA(E.waiting, { n: waiting })}</span>
        <span className="inline-flex gap-1"><span dir="ltr">{checked}</span><span>{t.admin.checkedIn}</span></span>
      </p>
      {sp(q.saved) && <Notice>{A.ui.saved}</Notice>}
      {err && <Notice tone="red">{err}</Notice>}
      {promoted !== undefined && <Notice>{fmtA(E.promoted, { n: Number(promoted) || 0 })}</Notice>}
      {undo === "ok" && <Notice>{OE.undone}</Notice>}
      {undo === "late" && <Notice tone="amber">{OE.undoLate}</Notice>}
      {/* ADM-14: "Confirmations" and "At the door" instead of two tabs that both read "attendance" */}
      <Tabs items={[
        { href: `${b}?tab=registrations`, label: E.registrations, active: tab === "registrations", count: active.length },
        { href: `${b}?tab=attendance`, label: OE.confirmTab, active: tab === "attendance" },
        { href: `${b}?tab=tables`, label: tablesDict[locale].admin.tab, active: tab === "tables" },
        { href: `${b}?tab=checkin`, label: OE.doorTab, active: tab === "checkin" },
        { href: `${b}?tab=survey`, label: SV.adminTitle, active: tab === "survey" },
        { href: `${b}?tab=details`, label: E.details, active: tab === "details" },
      ]} />

      {tab === "tables" && (
        <TablesTab locale={locale} id={id} cancel={t.common.cancel} dropdowns={await repo.listDropdowns().catch(() => [])}
          q={{ seats: sp(q.seats), count: sp(q.count), seated: sp(q.seated), error: sp(q.t) === "error" }} />
      )}

      {tab === "attendance" && stats && (
        <div className="mx-auto max-w-4xl space-y-4" data-testid="attendance">
          {sentWa !== undefined && <Notice>{fmtA(AT.queued, { n: Number(sentWa) || 0 })}</Notice>}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" data-testid="attendance-counts">
            {([["registered", stats.registered], ["confirmed", stats.confirmed], ["noAnswer", stats.noAnswer], ["declined", stats.declined], ["waitlist", stats.waitlist], ["came", stats.came]] as const).map(([k, n]) => (
              <li key={k} className="card p-4" data-testid={`count-${k}`}>
                <span className="block text-[20px] font-bold text-navy" dir="ltr">{n}</span>
                <span className="block text-[14px] text-ink-2">{AT[k]}</span>
              </li>
            ))}
          </ul>
          <section className="card space-y-1.5 p-5 text-sm sm:p-6" data-testid="show-rate">
            {stats.showRate !== null && <p className="font-bold">{fmtA(AT.showRate, { n: pct(stats.showRate) })}</p>}
            {stats.pastShowRate !== null ? <p>{fmtA(AT.pastRate, { n: pct(stats.pastShowRate) })}</p> : <p className="text-ink-2">{AT.pastNone}</p>}
            {stats.overbook !== null && stats.overbook > 0 && !stats.ended && stats.capacity && (
              <p className="text-ink-2">{fmtA(AT.overbook, { cap: stats.capacity, n: stats.overbook })}</p>
            )}
          </section>
          <section className="card space-y-3 p-5 sm:p-6" data-testid="auto-flow">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="label">{AT.autoTitle}</h2>
              <span className={`text-sm font-bold ${stats.autoFlow ? "text-green-700" : "text-ink-2"}`}>{stats.autoFlow ? AT.autoOn : AT.autoOff}</span>
            </div>
            <p className="text-sm text-ink-2">{AT.autoSub}</p>
            {e.status === "published" && (
              <form action={autoFlowAction}>
                {hidden}<input type="hidden" name="on" value={stats.autoFlow ? "0" : "1"} />
                <SubmitButton className={`btn btn-sm max-lg:h-11 ${stats.autoFlow ? "btn-outline" : "btn-primary"}`}>{stats.autoFlow ? AT.autoStop : AT.autoStart}</SubmitButton>
              </form>
            )}
          </section>
          <section className="card p-5 sm:p-6" data-testid="event-messages">
            <h2 className="label">{AT.messagesTitle}</h2>
            <p className="mt-1 text-sm text-ink-2">{AT.messagesSub}</p>
            <p className="mt-1 text-xs text-ink-2">{AT.templatesNote}</p>
            {e.status !== "published" ? <p className="mt-3 text-sm text-ink-2">{AT.notPublished}</p> : (
              <ul className="mt-3 divide-y divide-line">
                {EVENT_STEPS.filter((s) => stats.open[s] || stats.sent[s].total > 0).map((s) => {
                  const st = stats.sent[s];
                  return (
                    <li key={s} className="flex flex-wrap items-end justify-between gap-3 py-3.5" data-testid={`step-${s}`}>
                      <span className="min-w-0 flex-1 basis-64">
                        <span className="block font-bold">{AT.steps[s].title}</span>
                        <span className="block text-sm text-ink-2">{AT.steps[s].hint}</span>
                        <span className="mt-1 block text-xs text-ink-2">
                          {fmtA(AT.willGet, { n: s === "seat_offer" ? Math.min(stats.pending[s], stats.waitlist) : stats.pending[s] })}
                          {st.total > 0 && <> · {fmtA(AT.sentStats, { n: st.total, d: st.delivered, r: st.read })}</>}
                        </span>
                      </span>
                      {/* ADM-13: a real WhatsApp to every listed member, so the send asks first with the count.
                          The dialog sits inside the form: the seat fields and its button submit together. */}
                      <form action={sendEventStepAction} className="flex flex-wrap items-end gap-2">
                        {hidden}<input type="hidden" name="step" value={s} />
                        {stats.open[s] && stats.pending[s] > 0 ? (
                          <Dialog trigger={AT.send} triggerClass="btn btn-outline btn-sm max-lg:h-11" title={fmtA(OE.sendTitle, { step: AT.steps[s].title })}>
                            {/* The seat fields sit in the dialog, so Enter in them cannot send without the confirmation
                                (code review of PR #40: a closed dialog's button is still the form's default button) */}
                            {s === "seat_offer" && (
                              <div className="mb-4 flex flex-wrap gap-3">
                                <label className="w-24"><span className="label text-[12px]">{AT.seats}</span>
                                  <input name="seats" type="number" min={1} max={200} defaultValue={1} className="input" dir="ltr" /></label>
                                <label className="w-32"><span className="label text-[12px]">{AT.hours}</span>
                                  <input name="hours" type="number" min={1} max={168} defaultValue={24} className="input" dir="ltr" /></label>
                              </div>
                            )}
                            <p className="mb-5 text-[14px] leading-6 text-ink-2">{fmtA(OE.sendBody, { n: s === "seat_offer" ? Math.min(stats.pending[s], stats.waitlist) : stats.pending[s] })}</p>
                            <div className="flex flex-wrap justify-end gap-2">
                              <SubmitButton className="btn btn-primary">{AT.send}</SubmitButton>
                            </div>
                          </Dialog>
                        ) : <button type="button" disabled className="btn btn-outline btn-sm opacity-50 max-lg:h-11">{AT.send}</button>}
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {(stats.feedback.great + stats.feedback.ok + stats.feedback.improve > 0 || stats.absence.emergency + stats.absence.timing + stats.absence.forgot > 0) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {([["feedbackTitle", AT.feedback, stats.feedback], ["absenceTitle", AT.absence, stats.absence]] as const).map(([k, labels, counts]) => (
                <section key={k} className="card p-5 sm:p-6" data-testid={k}>
                  <h2 className="label">{AT[k]}</h2>
                  <ul className="mt-2 space-y-1 text-sm">
                    {Object.entries(labels).map(([key, label]) => (
                      <li key={key} className="flex justify-between gap-3"><span>{label}</span><span className="font-bold" dir="ltr">{(counts as Record<string, number>)[key] ?? 0}</span></li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          {stats.repeatNoShows.length > 0 && (
            <section className="card p-5 sm:p-6" data-testid="repeat-no-shows">
              <h2 className="label">{AT.repeatTitle}</h2>
              <p className="mt-1 text-sm text-ink-2">{AT.repeatSub}</p>
              <ul className="mt-2 divide-y divide-line">
                {stats.repeatNoShows.map((m) => (
                  <li key={m.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 truncate font-bold" dir="auto">{(locale === "en" ? m.full_name_en || m.full_name_ar : m.full_name_ar || m.full_name_en) || ""}</span>
                    <span className="shrink-0 text-ink-2">{fmtA(AT.repeatMissed, { n: m.missed })}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {tab === "survey" && survey && (
        <div className="mx-auto max-w-3xl space-y-4" data-testid="survey-results">
          {survey.count === 0 ? <EmptyState title={SV.adminNone} /> : (
            <>
              <div className="card p-5 sm:p-6">
                <p className="font-bold">{fmtA(SV.adminSummary, { n: survey.count, avg: survey.average == null ? "" : survey.average.toFixed(1) })}</p>
                <div className="mt-4 space-y-1.5">
                  {[5, 4, 3, 2, 1].map((r) => {
                    const n = survey.byRating[r - 1] ?? 0;
                    return (
                      <div key={r} className="flex items-center gap-3 text-sm">
                        <span className="w-4 shrink-0 text-center font-bold" dir="ltr">{r}</span>
                        <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-line/60"><span className="block h-full rounded-full bg-navy" style={{ inlineSize: `${Math.round((n / survey.count) * 100)}%` }} /></span>
                        <span className="w-6 shrink-0 text-end text-ink-2" dir="ltr">{n}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              {([["comment", SV.adminUseful], ["improve", SV.adminImprove]] as const).map(([k, title]) => {
                const list = survey.answers.filter((a) => a[k]);
                return list.length > 0 && (
                  <div key={k} className="card p-5 sm:p-6">
                    <h2 className="label">{title}</h2>
                    <ul className="mt-2 divide-y divide-line">{list.map((a, i) => <li key={i} className="py-2.5 text-sm whitespace-pre-line break-words" dir="auto">{a[k]}</li>)}</ul>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {tab === "details" && (
        <div className="mx-auto max-w-4xl space-y-4">
          <EventForm e={e} locale={locale} t={t} A={A} programs={programs} defaultDeadline={settings ? num(settings, "CANCELLATION_DEADLINE_HOURS", 12) : 12} failed={!!err} />
          <div className="flex justify-end">
            <DeleteButton action={deleteEvent} fields={{ locale, id }} label={t.common.delete} title={E.deleteTitle} body={E.deleteBody} cancel={t.common.cancel} />
          </div>
        </div>
      )}

      {tab === "checkin" && (
        <div className="mx-auto max-w-lg space-y-4">
          {/* R27: the confirmation comes from the ticket as stored (checked in), never from the URL */}
          {result === "ok" && preview?.checked_in_at && <Notice>{t.admin.checkinOk}: <span dir="auto">{preview.name}</span>{doneTable}</Notice>}
          {result === "dup" && preview?.checked_in_at && <Notice tone="amber">{t.admin.checkinDup}: <span dir="auto">{preview.name}</span>{doneTable}</Notice>}
          {(result === "waitlist" || (preview && !result && preview.status === "waitlist")) && preview?.status === "waitlist" && (
            <Notice tone="amber">{E.checkinWaitlist}: <span dir="auto">{preview.name}</span></Notice>
          )}
          {(result === "bad" || (code && !result && !preview)) && <Notice tone="red">{t.admin.checkinBad}</Notice>}
          {preview && !result && preview.status !== "waitlist" && parsed?.success && (
            <form action={checkinTicket} className="card space-y-4 p-5 sm:p-6" data-testid="checkin-preview">
              <h2 className="label">{E.confirmCheckin}</h2>
              <div className="flex min-w-0 items-center justify-between gap-3">
                <span className="min-w-0 break-words text-[16px] font-bold" dir="auto">{preview.name}</span>
                <StatusBadge status={preview.status} label={S[preview.status]} />
              </div>
              {preview.checked_in_at && (
                <p className="text-[14px] text-ink-2">{E.checkedInAt}: <span dir="ltr">{fmtTime(preview.checked_in_at, locale)}</span></p>
              )}
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="event_id" value={id} />
              <input type="hidden" name="code" value={parsed.data.code} />
              <SubmitButton className="btn btn-primary btn-lg w-full">{t.admin.checkin}</SubmitButton>
            </form>
          )}
          {/* The same scanner as the door page: the camera stays open from ticket to ticket (PLAN D97) */}
          <DoorScanner locale={locale} eventId={id} checked={checked} total={att.filter((x) => x.status === "registered" || x.status === "attended").length} byName={{ href: `${b}?tab=registrations` }}
            labels={{
              scan: D.scan, hint: D.scanHint, starting: D.scanStarting, denied: D.scanDenied, looking: D.scanLooking, failed: D.scanFailed, another: D.scanAnother,
              byName: D.byName, close: uiClient[locale].close, confirm: t.admin.checkin, ok: t.admin.checkinOk, dup: t.admin.checkinDup, bad: t.admin.checkinBad,
              waitlist: D.waitlist, counted: t.admin.checkedIn, tables: tablesDict[locale].door,
            }} />
          <form action={checkinTicket} className="card space-y-4 p-5 text-center sm:p-6">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-navy text-white"><QrCode className="h-6 w-6" aria-hidden /></span>
            <p className="text-sm text-ink-2">{E.scanHint}</p>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="event_id" value={id} />
            <label className="block text-start">
              <span className="label">{E.manual}</span>
              <input name="code" required inputMode="text" autoComplete="off" autoCapitalize="none" spellCheck={false}
                defaultValue={preview ? "" : code ?? ""} placeholder={t.admin.checkinPh} className="input text-center font-mono" dir="ltr" />
            </label>
            <SubmitButton className="btn btn-outline btn-lg w-full">{t.admin.checkin}</SubmitButton>
            <p className="text-sm text-ink-2"><span dir="ltr">{checked} / {active.length}</span> {t.admin.checkedIn}</p>
          </form>
          <section className="card space-y-3 p-5 sm:p-6" data-testid="door-helpers">
            <h2 className="label">{D.helpersTitle}</h2>
            <p className="text-sm text-ink-2">{D.helpersSub}</p>
            {helper === "added" && <Notice>{G.added}</Notice>}
            {helper === "removed" && <Notice>{G.removed}</Notice>}
            {helper === "error" && <Notice tone="red">{G.notFound}</Notice>}
            <form action={setEventHelper} className="flex flex-wrap items-end gap-3" data-testid="helper-add">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="event_id" value={id} /><input type="hidden" name="on" value="1" />
              <label className="min-w-0 flex-1 basis-56">
                <span className="label">{G.addTitle}</span>
                <input name="email" type="email" required maxLength={254} className="input" dir="ltr" autoCapitalize="none" autoCorrect="off" />
              </label>
              <SubmitButton className="btn btn-outline max-lg:h-11">{G.add}</SubmitButton>
            </form>
            {helpers.length ? (
              <ul className="divide-y divide-line">
                {helpers.map((h) => (
                  <li key={h.id} className="flex min-h-14 items-center gap-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold" dir="auto">{(locale === "en" ? h.name_en || h.name_ar : h.name_ar || h.name_en) || ""}</span>
                      <span className="block truncate text-xs text-ink-2" dir="ltr">{h.email}</span>
                    </span>
                    <form action={setEventHelper}>
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="event_id" value={id} />
                      <input type="hidden" name="member_id" value={h.id} /><input type="hidden" name="on" value="0" />
                      <SubmitButton className="btn btn-ghost btn-sm max-lg:h-11">{G.remove}</SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-2">{D.helpersNone}</p>}
          </section>
        </div>
      )}

      {tab === "registrations" && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
            {waiting > 0 && (
              <form action={promoteWaitlist} className="flex flex-wrap items-center gap-2">
                {hidden}
                <span className="text-xs text-ink-2">{E.promoteHint}</span>
                <SubmitButton className="btn btn-outline btn-sm max-lg:h-11">{E.promote}</SubmitButton>
              </form>
            )}
            <a href={`${b}/csv`} download className="btn btn-outline btn-sm max-lg:h-11"><Download className="h-4 w-4" aria-hidden />{E.csv}</a>
          </div>
          {att.length > 0 && <SearchBox defaultValue={query} placeholder={OE.searchPh} hidden={{ tab: "registrations" }} clear={guidance[locale].find.clearSearch} />}
          <StackTable
            cols={[t.common.name, t.common.status, E.checkedInAt]}
            empty={<EmptyState title={query ? OE.noMatch : E.noRegistrations} />}
            rows={shown.map((a) => {
              const n = displayName(a.member, locale) ?? "";
              return {
                key: a.id,
                muted: a.status === "cancelled",
                cells: [
                  <span key="n" className="flex min-w-0 items-center gap-3">
                    <Avatar src={a.member.avatar_url} name={n} size={34} />
                    <span className="min-w-0"><span className="block truncate font-bold" dir="auto">{n}</span><span className="block truncate text-xs text-ink-2" dir="ltr">{a.member.email}</span></span>
                  </span>,
                  <span key="s" className="flex flex-col items-start gap-1">
                    <StatusBadge status={a.status} label={S[a.status]} />
                    {a.rsvp && <span className={`text-xs font-bold ${a.rsvp === "confirmed" ? "text-green-700" : "text-ink-2"}`} data-testid="rsvp">{E.attendance.rsvp[a.rsvp]}</span>}
                  </span>,
                  a.status === "registered" && !a.checked_in_at ? (
                    // A member who came without the ticket: the admin marks them by name (Mostafa, 13 Nov 2026)
                    <form key="c" action={checkinTicket} data-testid="mark-attended">
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="event_id" value={id} />
                      <input type="hidden" name="code" value={a.checkin_code} /><input type="hidden" name="list" value="1" />
                      <SubmitButton className="btn btn-outline btn-sm max-lg:h-11">{t.admin.checkin}</SubmitButton>
                    </form>
                  ) : a.checked_in_at ? (
                    <span key="c" className="flex flex-wrap items-center gap-2">
                      <span className="text-ink-2" dir="ltr">{fmtTime(a.checked_in_at, locale)}</span>
                      {seats && <span className="badge badge-navy" data-testid="reg-table">{tableOf(a.id)}</span>}
                      {/* ADM-10: a wrong tap at the door can be undone for two minutes */}
                      {a.status === "attended" && now - Date.parse(a.checked_in_at) < UNDO_CHECKIN_MS && (
                        <form action={undoCheckinAction} data-testid="undo-checkin">
                          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="event_id" value={id} />
                          <input type="hidden" name="registration_id" value={a.id} />
                          <SubmitButton className="btn btn-ghost btn-sm max-lg:h-11">{OE.undo}</SubmitButton>
                        </form>
                      )}
                    </span>
                  ) : <span key="c" className="text-ink-2">-</span>,
                ],
              };
            })}
          />
        </>
      )}
    </>
  );
}
