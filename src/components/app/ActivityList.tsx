import { waOpening } from "@/lib/wa-opening";
import { Bell, Briefcase, Coffee, FileText, MessageCircle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui";
import { ConfirmButton } from "@/components/ui/client";
import { tr, type Locale } from "@/i18n/config";
import extra from "@/i18n/messages/member-extra.json";
import { fmt, type CommunityDict, type MemberDict } from "@/i18n/member";
import { displayName, fmtDate, fmtRelative, waLink } from "@/lib/format";
import type { ConnectionWithPeople, MiniProfile, Notification, ReferralFull, ReferralOutcome } from "@/lib/types";
import { openNotification, respondConnection } from "@/server/actions/community";
import { respondReferral, setReferralOutcome, withdrawReferral } from "@/server/actions/jobs";

// Activity rows (A10, M4, M5), ported from H/06-source-code/src/app/[locale]/app/activity/page.tsx.
// One stacked row per request at every width: who, kind, status, the message, then the actions that fit its state.

const STATUS: Record<string, string> = { pending: "badge-amber", accepted: "badge-mint", declined: "badge-gray", withdrawn: "badge-gray" };
const DAY = 86_400_000;
/** Server components render per request, so reading the clock here is intended. */
const isFuture = (ms: number) => ms > Date.now();

/** `me`: what the first WhatsApp message says about its sender (lib/wa-opening.ts). */
export interface ActivityCopy { M: MemberDict; C: CommunityDict; me: { full_name_ar?: string | null; full_name_en?: string | null; headline?: string | null; company?: string | null } }

function Item({ who, fallback = "", locale, kind, icon, when, status, M, testId, children }: {
  who: MiniProfile | null; fallback?: string; locale: Locale; kind: string; icon: ReactNode; when: string; status: string; M: MemberDict; testId: string; children: ReactNode;
}) {
  // R21: no person (request to the poster, or the insider is gone or suspended): the neutral fallback, never a blank title
  const name = who ? displayName(who, locale) : fallback;
  return (
    <li className="px-4 py-4" data-testid={testId}>
      <div className="flex items-start gap-3">
        {who && <Link href={`/${locale}/app/members/${who.id}`} className="shrink-0"><Avatar src={who.avatar_url} name={name} size={44} /></Link>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="row-title min-w-0 break-words">{name}</span>
            <span className={`badge ${STATUS[status] ?? "badge-gray"}`}>{M.requests[status as "pending"] ?? status}</span>
          </div>
          <p className="t-small flex flex-wrap items-center gap-1">{icon}{kind} · {fmtRelative(when, locale)}</p>
          {children}
        </div>
      </div>
    </li>
  );
}

function Hidden({ locale, back, id }: { locale: Locale; back: string; id: string }) {
  return <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={id} /></>;
}

export function ReferralItem({ r, locale, back, copy }: { r: ReferralFull; locale: Locale; back: string; copy: ActivityCopy }) {
  const { M } = copy;
  const R = M.requests;
  const incoming = r.direction === "incoming";
  const outcomes = Object.entries(R.outcomes) as [ReferralOutcome, string][];
  return (
    <Item who={incoming ? r.requester : r.insider} fallback={r.job.company} locale={locale} M={M} status={r.status} when={r.created_at} testId="activity-referral"
      kind={incoming ? R.referral : `${R.referral} · ${R.to}`} icon={<Briefcase className="h-3.5 w-3.5" aria-hidden />}>
      <Link href={`/${locale}/app/jobs/${r.job.id}`} className="mt-2 flex min-h-11 items-center gap-2 rounded-xl bg-sky px-3 py-2 text-[14px] text-navy">
        <Briefcase className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 truncate" dir="auto">{r.job.title} · {r.job.company}</span>
      </Link>
      {incoming && <p className="bubble mt-3 whitespace-pre-line break-words text-[14px] leading-6 text-ink-2" dir="auto">{r.message}</p>}
      {(r.cv_file || r.cv_url) && (
        <a href={`/api/cv/referral/${r.id}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1 text-[14px] font-bold text-navy" data-testid="referral-cv">
          <FileText className="h-4 w-4" aria-hidden />{R.cv}
        </a>
      )}
      {r.insider_note && <p className="bubble mt-3 whitespace-pre-line break-words bg-mint-soft text-[14px] leading-6 text-ink-2" dir="auto">{r.insider_note}</p>}
      {incoming && r.status === "pending" && (
        <form action={respondReferral} className="mt-4 space-y-2">
          <Hidden locale={locale} back={back} id={r.id} />
          <textarea name="note" rows={2} maxLength={1200} placeholder={R.notePh} aria-label={R.note} className="textarea min-h-0 text-[16px]" dir="auto" />
          <div className="flex gap-2">
            <button name="accept" value="1" className="btn btn-primary flex-1">{R.accept}</button>
            <button name="accept" value="0" className="btn btn-outline flex-1">{R.decline}</button>
          </div>
        </form>
      )}
      {!incoming && r.status === "pending" && (
        <div className="mt-2">
          <ConfirmButton action={withdrawReferral} fields={{ locale, back, id: r.id }} label={M.job.withdraw} title={extra[locale].confirm.withdrawTitle}
            body={extra[locale].confirm.withdrawBody} cancel={extra[locale].confirm.keep} triggerClass="btn btn-ghost btn-sm -ms-3 h-11 sm:h-9" confirmClass="btn btn-danger" />
        </div>
      )}
      {!incoming && r.status === "declined" && <Link href={`/${locale}/app/jobs/${r.job.id}`} className="btn btn-secondary btn-sm mt-3">{M.job.askAnother}</Link>}
      {!incoming && r.status === "accepted" && (
        <div className="mt-3">
          <p className="text-[14px] font-bold text-ink">{R.outcome}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {outcomes.map(([k, l]) => (
              <form key={k} action={setReferralOutcome}><Hidden locale={locale} back={back} id={r.id} /><input type="hidden" name="outcome" value={k} />
                <button aria-pressed={r.outcome === k} className="chip min-h-11">{l}</button>
              </form>
            ))}
          </div>
        </div>
      )}
    </Item>
  );
}

export function ConnectionItem({ c, locale, back, copy, cooldownDays }: { c: ConnectionWithPeople; locale: Locale; back: string; copy: ActivityCopy; cooldownDays: number }) {
  const { M, C } = copy;
  const R = M.requests;
  const incoming = c.direction === "incoming";
  const until = !incoming && c.status === "declined" && c.responded_at ? Date.parse(c.responded_at) + cooldownDays * DAY : 0;
  return (
    <Item who={c.other} locale={locale} M={M} status={c.status} when={c.created_at} testId="activity-chat"
      kind={incoming ? R.chat : `${R.chat} · ${R.to}`} icon={<Coffee className="h-3.5 w-3.5" aria-hidden />}>
      <p className="bubble mt-3 whitespace-pre-line break-words text-[14px] leading-6 text-ink-2" dir="auto">{c.message}</p>
      {incoming && c.status === "pending" && (
        <form action={respondConnection} className="mt-4 flex gap-2"><Hidden locale={locale} back={back} id={c.id} />
          <button name="accept" value="1" className="btn btn-primary flex-1">{R.accept}</button>
          <button name="accept" value="0" className="btn btn-outline flex-1">{R.decline}</button>
        </form>
      )}
      {c.status === "accepted" && c.phone && (
        <a href={waLink(c.phone, waOpening(locale, copy.me, c.other, !incoming))} target="_blank" rel="noopener noreferrer" data-testid="wa-link" className="btn mt-3 bg-[#25D366] text-navy-deep hover:bg-[#1ebe5a]">
          <MessageCircle className="h-4 w-4" aria-hidden />{R.whatsapp}
        </a>
      )}
      {isFuture(until) && (
        <p className="mt-2 text-[14px] text-ink-2" data-testid="cooldown">{fmt(C.activity.cooldown, { date: fmtDate(new Date(until).toISOString(), locale, { day: "numeric", month: "long" }) })}</p>
      )}
    </Item>
  );
}

export function NotificationList({ notes, locale }: { notes: Notification[]; locale: Locale }) {
  // Each row is a small form: opening a notification marks that one as read on the way to its link.
  return (
    <div className="list" data-testid="activity-updates">
      {notes.map((n) => (
        <form key={n.id} action={openNotification}>
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={n.id} />
          <button type="submit" className={`row w-full items-start py-4 text-start ${n.read_at ? "" : "bg-mint-soft/60"}`} data-kind={n.kind} data-unread={n.read_at ? undefined : "1"}>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${n.read_at ? "bg-haze text-mist" : "bg-navy text-white"}`}><Bell className="h-[18px] w-[18px]" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[16px] font-bold leading-6 text-ink" dir="auto">{tr(n.title, locale)}</span>
              {tr(n.body, locale) && <span className="line-clamp-2 block break-words text-[14px] text-ink-2" dir="auto">{tr(n.body, locale)}</span>}
              <span className="t-small block">{fmtRelative(n.created_at, locale)}</span>
            </span>
          </button>
        </form>
      ))}
    </div>
  );
}
