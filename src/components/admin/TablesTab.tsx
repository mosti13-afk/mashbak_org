import { Download } from "lucide-react";
import { TablesBoard } from "@/components/admin/TablesBoard";
import { EmptyState } from "@/components/shell/page";
import { Notice } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/ui/client";
import { fmtA } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { tablesDict } from "@/i18n/event-tables";
import uiClient from "@/i18n/messages/ui-client.json";
import { eventTables, keptAt, planTables } from "@/lib/data/pg/event-tables";
import { fieldLabel } from "@/lib/member-labels";
import { nameFor } from "@/lib/names";
import { MAX_SEATS, MAX_TABLES, sizes, spread } from "@/lib/tables";
import type { DropdownOption } from "@/lib/types";
import { assignTablesAction, showTablesAction } from "@/server/actions/event-tables";

// Admin, the event, Tables (PLAN D127, Mostafa 23 Dec 2026): seats per table, the result before anything is saved, the
// spread, changes by hand, and the switch that shows the numbers to members and at the door.

const whole = (s: string | undefined, max: number) => { const n = Number(s); return s && Number.isInteger(n) && n >= 1 && n <= max ? n : null; };

export async function TablesTab({ locale, id, cancel, dropdowns, q }: {
  locale: Locale; id: string; cancel: string; dropdowns: DropdownOption[];
  q: { seats?: string; count?: string; seated?: string; error: boolean };
}) {
  const L = tablesDict[locale].admin;
  const { shownAt, tables, guests } = await eventTables(id);
  const without = guests.filter((g) => g.table_no === null).length;
  const seats = whole(q.seats, MAX_SEATS);
  const count = whole(q.count, MAX_TABLES);
  const plan = seats && guests.length ? planTables(guests, seats, count) : null;
  const kept = keptAt(guests);
  const noGender = guests.filter((g) => !g.gender).length;
  const base = `/${locale}/admin/events/${id}`;
  const laid = tables.length > 0;
  const fields = { locale, id };
  // A new key each time the page comes back closes the confirmation: the same button is still there after the redirect
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const rendered = Date.now();

  const form = (
    <div className="space-y-4">
      <form method="get" action={base} className="flex flex-wrap items-end gap-3" data-testid="tables-form">
        <input type="hidden" name="tab" value="tables" />
        <label className="w-36"><span className="label">{L.seats}</span>
          <input name="seats" type="number" inputMode="numeric" min={1} max={MAX_SEATS} required defaultValue={seats ?? 10} className="input" dir="ltr" /></label>
        <label className="w-48"><span className="label">{L.count}</span>
          <input name="count" type="number" inputMode="numeric" min={1} max={MAX_TABLES} defaultValue={count ?? ""} className="input" dir="ltr" /></label>
        <button className="btn btn-outline">{L.preview}</button>
      </form>
      {plan && (plan.length > MAX_TABLES ? <Notice tone="amber">{fmtA(L.tooMany, { n: MAX_TABLES })}</Notice> : (
        <div className="space-y-3 rounded-[20px] bg-sky p-4" data-testid="tables-plan">
          <p className="text-[16px] font-bold text-navy">{fmtA(L.plan, { n: plan.length })}</p>
          <ul className="text-[14px] text-ink">
            {sizes(spread(guests.length - [...kept.values()].reduce((n, x) => n + x, 0), plan, kept)).map((s) => <li key={s.people}>{fmtA(L.planLine, s)}</li>)}
          </ul>
          <form action={assignTablesAction}>
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={id} /><input type="hidden" name="mode" value="new" />
            <input type="hidden" name="seats" value={seats!} /><input type="hidden" name="count" value={count ?? ""} />
            <SubmitButton className="btn btn-primary">{L.assign}</SubmitButton>
          </form>
        </div>
      ))}
      {noGender > 0 && <p className="text-[14px] text-ink-2" data-testid="tables-no-gender">{fmtA(L.noGender, { n: noGender })}</p>}
    </div>
  );

  return (
    <div className="space-y-4" data-testid="tables-tab">
      {q.error && <Notice tone="red">{L.err}</Notice>}
      {q.seated !== undefined && <Notice>{fmtA(L.done, { n: Number(q.seated) || 0 })}</Notice>}
      {q.seated !== undefined && without > 0 && <Notice tone="amber">{fmtA(L.left, { n: without })}</Notice>}
      {!laid ? (
        guests.length === 0 ? <EmptyState title={L.empty} /> : (
          <section className="card space-y-4 p-5 sm:p-6">
            <div><h2 className="label">{L.setup}</h2><p className="mt-1 text-[14px] leading-6 text-ink-2">{fmtA(L.setupSub, { n: guests.length })}</p></div>
            {form}
          </section>
        )
      ) : (
        <>
          <section className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5" data-testid="tables-bar">
            <p className={`text-[14px] font-bold ${shownAt ? "text-green-deep" : "text-ink-2"}`} data-testid="tables-state">{shownAt ? L.shown : L.hidden}</p>
            <div className="flex flex-wrap items-center gap-2">
              {without > 0 && (
                <form action={assignTablesAction}>
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={id} /><input type="hidden" name="mode" value="rest" />
                  <SubmitButton className="btn btn-outline btn-sm max-lg:h-11">{L.rest}</SubmitButton>
                </form>
              )}
              <ConfirmButton key={`again-${rendered}`} action={assignTablesAction} fields={{ ...fields, mode: "again" }} label={L.again} title={L.again} cancel={cancel}
                body={shownAt ? `${L.againBody} ${L.againShown}` : L.againBody} triggerClass="btn btn-outline btn-sm max-lg:h-11" />
              <a href={`${base}/csv?by=table`} download className="btn btn-outline btn-sm max-lg:h-11"><Download className="h-4 w-4" aria-hidden />{L.csv}</a>
              {shownAt ? (
                <form action={showTablesAction}>
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={id} /><input type="hidden" name="on" value="0" />
                  <SubmitButton className="btn btn-outline btn-sm max-lg:h-11">{L.hide}</SubmitButton>
                </form>
              ) : (
                <ConfirmButton action={showTablesAction} fields={{ ...fields, on: "1" }} label={L.show} title={L.show} body={L.showBody} cancel={cancel} triggerClass="btn btn-primary btn-sm max-lg:h-11" />
              )}
            </div>
          </section>
          <TablesBoard locale={locale} eventId={id} tables={tables} L={L} close={uiClient[locale].close}
            guests={guests.map((g) => ({
              id: g.id, name: nameFor(g, locale), sub: [g.company?.trim(), fieldLabel(dropdowns, g, locale)].filter(Boolean).join(" · "),
              gender: g.gender, table: g.table_no, locked: g.locked, in: g.checked_in,
            }))} />
          <details className="card p-5 sm:p-6" open={plan !== null}>
            <summary className="min-h-11 cursor-pointer content-center font-bold text-navy">{L.layout}</summary>
            <p className="mb-4 mt-1 text-[14px] leading-6 text-ink-2">{L.layoutHint}{shownAt ? ` ${L.againShown}` : ""}</p>
            {form}
          </details>
        </>
      )}
    </div>
  );
}
