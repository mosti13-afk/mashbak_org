import { QrCode } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { DoorList } from "@/components/app/DoorList";
import { DoorScanner, type ScannerLabels } from "@/components/app/DoorScanner";
import { PageTitle } from "@/components/shell/page";
import { Notice } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { tr } from "@/i18n/config";
import guidance from "@/i18n/messages/guidance.json";
import uiClient from "@/i18n/messages/ui-client.json";
import { repo } from "@/lib/data";
import { doorTables } from "@/lib/data/pg/event-tables";
import { tablesDict } from "@/i18n/event-tables";
import { fmtTime } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { CheckinSchema } from "@/lib/schemas/admin-ops";
import { requireMember } from "@/lib/session";
import { doorCheckin } from "@/server/actions/community";
import { memberTitle } from "@/lib/member-titles";
import { nameFor } from "@/lib/names";

// Check-in at the door (Mostafa, 13 Nov 2026: "add door helper role"). A door helper of this event scans tickets with
// the scanner on this page, which keeps the camera open from one ticket to the next (PLAN D97, 23 Nov 2026), types a
// code, or finds a name in the list; they see names only. A ticket QR read by the phone's own camera app still opens
// this page with ?code=. An admin is sent on to the Admin check-in tab with the code. Anyone else gets a 404. Every
// check-in is a POST.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


export const generateMetadata = memberTitle((l) => guidance[l].next.door.title);

export default async function Door({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const v = await requireMember(locale);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const q = await searchParams;
  const code = sp(q.code);
  const parsed = code ? CheckinSchema.safeParse({ event_id: id, code }) : null;
  if (v.role === "admin") {
    redirect(`/${locale}/admin/events/${id}?tab=checkin${parsed?.success ? `&code=${parsed.data.code}` : ""}`);
  }
  if (!(await repo.atDoor(id))) notFound();
  const e = await repo.getEvent(id, v.id);
  if (!e) notFound();
  const D = guidance[locale].next.door;
  const result = sp(q.result);
  const [list, seats, preview] = await Promise.all([repo.doorList(id), doorTables(id).catch(() => null), parsed?.success ? repo.doorPreview(id, parsed.data.code) : null]);
  // Who was just checked in, for the notice: the row of the list, so name and table come from the database (D127)
  const done = result === "ok" || result === "dup" ? list.find((r) => r.id === sp(q.done) && r.checked_in_at) : undefined;
  const doneTable = done && seats ? seats.get(done.id) : undefined;
  const checked = list.filter((r) => r.checked_in_at).length;
  const name = (r: { name_ar: string | null; name_en: string | null }) => nameFor(r, locale);
  const hidden = <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="event_id" value={id} /></>;
  const scanner: ScannerLabels = {
    scan: D.scan, hint: D.scanHint, starting: D.scanStarting, denied: D.scanDenied, looking: D.scanLooking, failed: D.scanFailed, another: D.scanAnother,
    byName: D.byName, close: uiClient[locale].close, confirm: t.admin.checkin, ok: t.admin.checkinOk, dup: t.admin.checkinDup, bad: t.admin.checkinBad,
    waitlist: D.waitlist, counted: t.admin.checkedIn, tables: tablesDict[locale].door,
  };
  return (
    <div className="mx-auto max-w-lg" data-testid="door">
      <PageTitle title={D.title} back={{ href: `/${locale}/app/events/${id}`, label: tr(e.title, locale) }} />
      {/* The confirmation comes from the ticket as stored, never from the URL */}
      {result === "ok" && (preview ? preview.checked_in_at : !code) && <Notice>{t.admin.checkinOk}{preview && !(done && seats) ? <>: <span dir="auto">{preview.name}</span></> : null}</Notice>}
      {result === "dup" && (preview ? preview.checked_in_at : !code) && <Notice tone="amber">{t.admin.checkinDup}{preview && !(done && seats) ? <>: <span dir="auto">{preview.name}</span></> : null}</Notice>}
      {done && seats && (
        <p className="card mb-4 p-4 text-center" data-testid="door-done">
          <span className="block break-words text-[16px] font-bold text-ink" dir="auto">{name(done)}</span>
          <span className="block text-[28px] font-bold leading-9 text-navy">{doneTable ? tablesDict[locale].door.table.replace("{n}", String(doneTable)) : tablesDict[locale].door.full}</span>
        </p>
      )}
      {preview?.status === "waitlist" && <div role="alert"><Notice tone="amber">{D.waitlist}: <span dir="auto">{preview.name}</span></Notice></div>}
      {(result === "bad" || (code && !result && !preview)) && <Notice tone="red">{t.admin.checkinBad}</Notice>}

      {preview && !result && preview.status !== "waitlist" && parsed?.success && (
        <form action={doorCheckin} className="card mb-4 space-y-4 p-5" data-testid="door-preview">
          {hidden}
          <input type="hidden" name="code" value={parsed.data.code} />
          <p className="break-words text-[20px] font-bold text-ink" dir="auto">{preview.name}</p>
          {preview.checked_in_at
            ? <p className="text-[14px] text-ink-2">{t.admin.checkinDup} <span dir="ltr">{fmtTime(preview.checked_in_at, locale)}</span></p>
            : <SubmitButton className="btn btn-primary btn-lg w-full">{t.admin.checkin}</SubmitButton>}
        </form>
      )}

      {/* One button opens the camera and keeps it open from ticket to ticket (D97) */}
      <div className="mb-4"><DoorScanner locale={locale} eventId={id} labels={scanner} checked={checked} total={list.length} byName={{ focus: "door-search" }} /></div>

      <form action={doorCheckin} className="card space-y-3 p-5" data-testid="door-code">
        {hidden}
        <p className="flex items-start gap-3 text-[14px] leading-6 text-ink-2">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint-soft text-navy"><QrCode className="h-5 w-5" aria-hidden /></span>
          <span>{D.sub}</span>
        </p>
        <label className="block">
          <span className="label">{D.code}</span>
          <input name="code" required inputMode="text" autoComplete="off" autoCapitalize="none" spellCheck={false} className="input text-center font-mono text-[16px]" dir="ltr" />
        </label>
        <SubmitButton className="btn btn-outline w-full">{t.admin.checkin}</SubmitButton>
      </form>

      <h2 className="list-label flex items-center justify-between gap-3">
        <span>{D.list}</span>
        <span className="font-normal" data-testid="door-count"><span dir="ltr">{checked} / {list.length}</span> {t.admin.checkedIn}</span>
      </h2>
      <DoorList
        rows={list.map((r) => ({ id: r.id, name: name(r), other: `${r.name_ar ?? ""} ${r.name_en ?? ""}`, at: r.checked_in_at ? fmtTime(r.checked_in_at, locale) : null, ...(seats && r.checked_in_at && { table: seats.get(r.id) ?? null }) }))}
        action={doorCheckin} locale={locale} eventId={id} searchId="door-search" labels={{ search: D.byName, noMatch: D.noMatch, checkin: t.admin.checkin, tables: tablesDict[locale].door }} />
    </div>
  );
}
