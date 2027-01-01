import guidance from "@/i18n/messages/guidance.json";
import { seatNote } from "@/i18n/count";
import { CalendarDays, ChevronLeft, ExternalLink, MapPin, Users, Video } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Ticket } from "@/components/app/Ticket";
import { EventCover } from "@/components/EventCover";
import { Notice } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/ui/client";
import extra from "@/i18n/messages/member-extra.json";
import type { Dict, Locale } from "@/i18n";
import { tr } from "@/i18n/config";
import { fmt, type CommunityDict } from "@/i18n/member";
import { siteDict } from "@/i18n/site";
import { displayName, fmtDate, fmtTime } from "@/lib/format";
import type { EventWithStats, Profile } from "@/lib/types";
import { loginPath } from "@/server/actions/back";
import { cancelEvent, registerEvent, setGoingVisible } from "@/server/actions/community";
import { GoingMine } from "@/components/app/Going";
import { DoneCard } from "@/components/shell/page";

// Ported from H/06-source-code/src/components/EventDetail.tsx.
// Public page (docs/plans/M2.md decision 14): visitors get "Sign in to register" (which returns to the member event page
// after sign-in) plus the apply invitation; no online link. Signed-in members are redirected to the member page.
// Member mode (/app/events/[id], docs/plans/M3.md decision 5 and 6, A9, M7): register or join the waitlist, cancel until the
// deadline, result notices from ?reg=, the online link for registered or attended members, and the QR ticket.

export type RegNotice = "registered" | "waitlist" | "full" | "closed" | "cancelled" | "deadline";
export interface MemberMode { C: CommunityDict; notice?: RegNotice | null }

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <div className="row min-h-[56px]"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky text-navy" aria-hidden>{icon}</span><span className="min-w-0 text-[14px] text-ink">{children}</span></div>;
}

/** Server components render per request, so reading the clock here is intended. */
const isPast = (iso: string) => Date.parse(iso) < Date.now();

/** Photos and videos at in-person events (D130): agreed to by registering, said before the tap; registered members keep the
 *  line on the page. */
function PhotoNote({ locale, kind, className }: { locale: Locale; kind: "consent" | "note"; className: string }) {
  const W = guidance[locale].hub.photos;
  return (
    <p className={`t-small ${className}`} data-testid="photo-note">
      {W[kind]} <Link href={`/${locale}/policy#photos`} target="_blank" className="font-bold text-navy underline underline-offset-4">{W.more}</Link>
    </p>
  );
}

/** Member action: registration state and the one button that changes it. */
function memberAction(e: EventWithStats, locale: Locale, t: Dict, C: CommunityDict, left: number | null): ReactNode {
  const reg = e.my_registration && e.my_registration.status !== "cancelled" ? e.my_registration : null;
  const hidden = <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="event_id" value={e.id} /></>;
  const hours = e.cancellation_deadline_hours ?? 12;
  if (reg?.status === "attended") return <p className="font-bold text-green-deep" data-testid="reg-status">{t.events.attended}</p>;
  if (reg) {
    const waiting = reg.status === "waitlist";
    const locked = !waiting && Date.now() > Date.parse(e.starts_at) - hours * 3600_000;
    const X = extra[locale].confirm;
    // A held seat goes to the waitlist at once, so cancelling it asks first (review 16 Nov 2026, CON-05); leaving the
    // waitlist gives nothing away and stays one tap
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1 font-bold text-green-deep" data-testid="reg-status">{waiting ? t.events.waitlisted : t.events.registered}</span>
          {locked
            ? <form action={cancelEvent}>{hidden}<button type="submit" disabled className="btn btn-ghost btn-sm h-11 shrink-0 opacity-50 sm:h-9">{t.events.cancel}</button></form>
            : waiting
              ? <form action={cancelEvent}>{hidden}<SubmitButton className="btn btn-ghost btn-sm h-11 shrink-0 sm:h-9">{t.events.cancel}</SubmitButton></form>
              : <ConfirmButton action={cancelEvent} fields={{ locale, event_id: e.id }} label={t.events.cancel} title={X.cancelRegTitle} body={X.cancelRegBody}
                  cancel={X.keep} triggerClass="btn btn-ghost btn-sm h-11 shrink-0 sm:h-9" confirmClass="btn btn-danger" />}
        </div>
        <p className="t-small" data-testid="reg-hint">
          {waiting ? C.events.waitlistHint : locked ? fmt(C.events.notice.deadline, { hours }) : fmt(C.events.deadlineHint, { hours })}
        </p>
      </div>
    );
  }
  const closed = Date.now() >= Date.parse(e.starts_at) || (!!e.registration_ends_at && Date.now() > Date.parse(e.registration_ends_at));
  if (closed) return <p className="text-center font-bold text-ink-2" data-testid="reg-closed">{C.events.notice.closed}</p>;
  if (left === 0 && e.waitlist_enabled === false) return <p className="text-center font-bold text-ink-2" data-testid="reg-full">{C.events.notice.full}</p>;
  return (
    <form action={registerEvent}>{hidden}
      <SubmitButton className="btn btn-primary btn-lg w-full">{left === 0 ? t.events.joinWaitlist : t.events.register}</SubmitButton>
      {/* D124: booking shows the member's name and photo among those registered; said before the tap */}
      <p className="t-small mt-1.5 text-center" data-testid="going-note">{guidance[locale].hub.going.note}</p>
      {!e.is_online && <PhotoNote locale={locale} kind="consent" className="mt-1 text-center" />}
    </form>
  );
}

export async function EventDetail({ e, locale, t, viewer, backHref, member, extra, going, table }: {
  e: EventWithStats; locale: Locale; t: Dict; viewer: Profile | null; backHref: string; member?: MemberMode;
  /** "Who's coming" (D124), right under the date, place and seats; given only when it shows (from the 3rd registration) */
  going?: ReactNode;
  /** The viewer's table, shown on the ticket (D127) */
  table?: { on: boolean; no: number | null };
  /** Shown under the ticket and above the room kept for the phone's action bar, so the bar never covers it (the door
   *  helper's link was hidden under the waitlist bar on a phone: D97) */
  extra?: ReactNode;
}) {
  const past = isPast(e.ends_at);
  // R24: a cancelled event shows a notice and no registration actions, ticket or online link
  const off = e.status === "cancelled";
  const left = e.capacity ? Math.max(0, e.capacity - e.registered_count) : null;
  const s = siteDict[locale];
  const reg = member && e.my_registration && e.my_registration.status !== "cancelled" ? e.my_registration : null;
  const holds = !off && (reg?.status === "registered" || reg?.status === "attended");

  const action = past || off ? null : member ? memberAction(e, locale, t, member.C, left) : viewer ? null : (
    <div className="space-y-2">
      <Link href={loginPath(locale, `/${locale}/app/events/${e.id}`)} className="btn btn-primary btn-lg w-full">{t.events.loginToRegister}</Link>
      <p className="text-center text-[14px] text-ink-2">
        {s.login.notMember} <Link href={`/${locale}/application`} className="inline-flex min-h-11 items-center font-bold text-navy underline-offset-4 hover:underline">{s.apply}</Link>
      </p>
    </div>
  );
  const notice = member?.notice ? fmt(member.C.events.notice[member.notice], { hours: e.cancellation_deadline_hours ?? 12 }) : null;
  const tone = member?.notice === "registered" || member?.notice === "waitlist" || member?.notice === "cancelled" ? "mint" : "amber";

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={backHref} className="mb-4 inline-flex h-11 items-center gap-1 rounded-full pe-3 text-[14px] text-ink-2 hover:text-navy">
        <ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden /><span className="-ms-0.5">{t.common.back}</span>
      </Link>
      {off && member && <div role="status" data-testid="event-cancelled"><Notice tone="amber">{member.C.events.eventCancelled}</Notice></div>}
      {/* D116 (UI-24): a seat just booked is a done moment (Mashbakni, a short success vibration); the other notices stay */}
      {notice && !off && (member?.notice === "registered"
        ? <DoneCard title={notice} testid="reg-notice" />
        : <div role="status" data-testid="reg-notice"><Notice tone={tone}>{notice}</Notice></div>)}
      {e.cover_url && <EventCover src={e.cover_url} className="mb-5 rounded-[24px]" />}
      <div className="mb-2 flex flex-wrap gap-1.5">
        <span className="badge badge-navy">{e.is_online ? <Video className="h-4 w-4" aria-hidden /> : <MapPin className="h-4 w-4" aria-hidden />}{e.is_online ? t.events.online : t.events.inPerson}</span>
        {e.members_only && <span className="badge badge-gray" data-testid="members-only">{t.events.membersOnly}</span>}
      </div>
      <h1 className="t-h1 break-words" dir="auto">{tr(e.title, locale)}</h1>

      <div className="list mt-5">
        <Fact icon={<CalendarDays className="h-[18px] w-[18px]" />}>
          {fmtDate(e.starts_at, locale, { weekday: "long", day: "numeric", month: "long" })} · <span dir="ltr">{fmtTime(e.starts_at, locale)} - {fmtTime(e.ends_at, locale)}</span>
        </Fact>
        <Fact icon={e.is_online ? <Video className="h-[18px] w-[18px]" /> : <MapPin className="h-[18px] w-[18px]" />}>{e.is_online ? t.events.online : tr(e.location, locale)}</Fact>
        {/* Seats (UX review 13 Nov 2026, item 1): "full", a few seats left, or how many registered; never a large number of empty seats */}
        {/* With "who's coming" on screen (D124) the count is said there; a few seats left still shows here */}
        {!past && !off && (left === 0 || (seatNote(locale, e.capacity, e.registered_count) && !(going && (left === null || left > 10)))) && (
          <Fact icon={<Users className="h-[18px] w-[18px]" />}>
            <span className="text-green-deep">{left === 0 ? t.events.full : seatNote(locale, e.capacity, e.registered_count)}</span>
          </Fact>
        )}
      </div>
      {going}
      {/* D124: whether the member's name shows among those registered (a waitlist place is not listed), and the one tap
          that changes it; on the page, not in the phone's action bar */}
      {member && reg?.status === "registered" && !past && !off && (
        <div className="mt-2 px-1"><GoingMine shown={reg.show_going !== false} locale={locale} eventId={e.id} action={setGoingVisible} /></div>
      )}

      {member && holds && e.is_online && e.online_url && (
        <a href={e.online_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline mt-3 w-full" data-testid="online-link">
          <ExternalLink className="h-4 w-4" aria-hidden />{t.events.joinOnline}
        </a>
      )}

      {action && <div className="mt-5 hidden lg:block">{action}</div>}

      <p className="mt-6 whitespace-pre-line break-words text-[16px] leading-8 text-ink-2" dir="auto">{tr(e.description, locale)}</p>
      {/* The team's recap after the event (UX review 13 Nov 2026, item 31) */}
      {past && !!e.recap?.trim() && (
        <section className="mt-6 rounded-[20px] bg-mint-soft p-4" data-testid="event-recap">
          <h2 className="text-[16px] font-bold text-green-deep">{guidance[locale].next.recap.label}</h2>
          <p className="mt-1 whitespace-pre-line break-words text-[14px] leading-7 text-ink" dir="auto">{e.recap}</p>
        </section>
      )}

      {member && viewer && reg && holds && (
        <Ticket e={e} reg={reg} locale={locale} name={displayName(viewer, locale)} table={table}
          labels={{ ticket: t.events.ticket, hint: t.events.ticketHint, attended: t.events.attended, code: member.C.events.code, qrAlt: member.C.events.qrAlt, online: t.events.online }} />
      )}

      {member && holds && !past && !e.is_online && <PhotoNote locale={locale} kind="note" className="mt-4" />}

      {extra}

      {action && (
        <>
          <div className={member ? "h-40 lg:hidden" : "h-32 lg:hidden"} aria-hidden />
          <div className={member
            ? "fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white/95 px-3 pb-9 pt-3 backdrop-blur lg:hidden"
            : "fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 p-3 pb-[calc(12px+env(safe-area-inset-bottom))] backdrop-blur lg:hidden"}>{action}</div>
        </>
      )}
    </div>
  );
}
