import { CalendarDays, MapPin, Video } from "lucide-react";
import QRCode from "qrcode";
import type { Locale } from "@/i18n/config";
import { tr } from "@/i18n/config";
import { SITE_URL } from "@/lib/env";
import { TableWatch } from "@/components/app/TableWatch";
import { tablesDict } from "@/i18n/event-tables";
import { fmtDate, fmtTime } from "@/lib/format";
import type { EventItem, Registration } from "@/lib/types";

// QR ticket (docs/plans/M3.md decision 6), ported from the ticket block of H/06-source-code/src/components/EventDetail.tsx.
// The QR encodes the door link (13 Nov 2026: door helpers). It is read by the scanner on the door page and on the Admin
// check-in tab (PLAN D97), or by the phone's own camera app, which opens the link: a door helper stays on the door page,
// an admin is sent on to the Admin check-in tab with the code; the code is the manual fallback.

export function checkinUrl(locale: Locale, eventId: string, code: string): string {
  return `${SITE_URL}/${locale}/app/events/${eventId}/door?code=${code}`;
}

/** 16 characters in groups of 4, read left to right in every locale. */
export const groupCode = (code: string) => (code.match(/.{1,4}/g) ?? [code]).join(" ");

export async function Ticket({ e, reg, locale, name, table, labels }: {
  e: EventItem; reg: Registration; locale: Locale; name: string;
  /** The member's table (PLAN D127): `on` while the event has tables, `no` once they are checked in */
  table?: { on: boolean; no: number | null };
  labels: { ticket: string; hint: string; attended: string; code: string; qrAlt: string; online: string };
}) {
  const qr = await QRCode.toDataURL(checkinUrl(locale, e.id, reg.checkin_code), { margin: 1, width: 480, color: { dark: "#062a40", light: "#ffffff" } });
  return (
    <section className="mx-auto mt-8 w-full max-w-sm overflow-hidden rounded-[20px] bg-white ring-1 ring-line" data-testid="ticket" aria-label={labels.ticket}>
      <div className="bg-navy px-5 py-4 text-white sm:px-6">
        <p className="text-[12px] text-mint">{labels.ticket}</p>
        <p className="break-words font-bold" dir="auto">{tr(e.title, locale)}</p>
        <p className="mt-2 flex items-center gap-1.5 text-[14px] text-white/80">
          <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
          <span>{fmtDate(e.starts_at, locale, { weekday: "short", day: "numeric", month: "long" })} · <span dir="ltr">{fmtTime(e.starts_at, locale)}</span></span>
        </p>
        <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[14px] text-white/80">
          {e.is_online ? <Video className="h-4 w-4 shrink-0" aria-hidden /> : <MapPin className="h-4 w-4 shrink-0" aria-hidden />}
          <span className="min-w-0 break-words" dir="auto">{e.is_online ? labels.online : tr(e.location, locale)}</span>
        </p>
      </div>
      <div className="flex flex-col items-center px-4 py-6 sm:px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt={labels.qrAlt} width={240} height={240} className="h-[240px] w-[240px] max-w-full" data-testid="ticket-qr" />
        <p className="mt-4 break-words text-center text-[16px] font-bold text-ink" dir="auto">{name}</p>
        {table?.on && (table.no || reg.status !== "attended") ? (
          <p className="mt-3 flex w-full items-center justify-between gap-3 rounded-[20px] bg-mint-soft px-5 py-3 text-green-deep" data-testid="ticket-table">
            <span className="text-[14px]">{tablesDict[locale].door.label}</span>
            {table.no ? <span className="text-[28px] font-bold leading-none" dir="ltr">{table.no}</span>
              : <><span className="text-end text-[14px]" data-testid="ticket-table-later">{tablesDict[locale].door.later}</span><TableWatch locale={locale} eventId={e.id} startsAt={e.starts_at} endsAt={e.ends_at} /></>}
          </p>
        ) : null}
        <p className="mt-3 text-[12px] text-ink-2">{labels.code}</p>
        <p className="font-mono text-[16px] tracking-[0.15em] text-ink" dir="ltr" data-testid="ticket-code">{groupCode(reg.checkin_code)}</p>
        <p className="mt-3 text-center text-[14px] text-ink-2">{reg.status === "attended" ? labels.attended : labels.hint}</p>
      </div>
    </section>
  );
}
