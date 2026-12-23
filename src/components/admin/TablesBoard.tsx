"use client";

import { Lock, Minus, Plus, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import type { TablesDict } from "@/i18n/event-tables";
import { changeTable, type TableChange } from "@/server/actions/event-tables";

/* The tables of an event (PLAN D127). A name opens one dialog: move to another table, lock in place, or take off. The
   buttons on a table change its places. Every change is saved at once and the page refreshes behind it. */

export interface BoardGuest { id: string; name: string; sub: string; gender: string | null; table: number | null; locked: boolean; in: boolean }
const fill = (s: string, n: number) => s.replace("{n}", String(n));

export function TablesBoard({ locale, eventId, tables, guests, L, close }: {
  locale: string; eventId: string; tables: { no: number; seats: number }[]; guests: BoardGuest[]; L: TablesDict["admin"]; close: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const who = guests.find((g) => g.id === openId) ?? null;
  const at = (no: number) => guests.filter((g) => g.table === no);
  const open = (id: string) => { setError(null); setOpenId(id); dialog.current?.showModal(); };
  const change = (c: TableChange, done?: () => void) => start(async () => {
    setError(null);
    const r = await changeTable({ locale, eventId, change: c }).catch(() => "error" as const);
    if (r === "ok") done?.();
    else setError(r === "full" ? L.errFull : r === "taken" ? L.errTaken : L.err);
  });
  const shut = () => dialog.current?.close();
  const none = guests.filter((g) => g.table === null);
  const next = Math.max(0, ...tables.map((t) => t.no)) + 1;

  const person = (g: BoardGuest) => (
    <li key={g.id}>
      <button type="button" onClick={() => open(g.id)} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-start hover:bg-sky" data-testid="table-guest">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[14px] font-bold text-ink" dir="auto">{g.name}</span>
          {g.sub && <span className="block truncate text-[12px] text-ink-2"><bdi>{g.sub}</bdi></span>}
        </span>
        {g.in && <span className="badge badge-mint shrink-0">{L.checkedIn}</span>}
        {g.locked && <><Lock className="h-4 w-4 shrink-0 text-navy" aria-hidden /><span className="sr-only">{L.locked}</span></>}
      </button>
    </li>
  );

  return (
    <div className="space-y-4">
      {error && !openId && <p role="alert" className="rounded-[20px] bg-[#fdeceb] px-4 py-3 text-[14px] text-[#8f1e18]">{error}</p>}
      {none.length > 0 && (
        <section className="card p-4" data-testid="no-table">
          <h2 className="label">{L.none} <span dir="ltr">({none.length})</span></h2>
          <p className="mb-2 text-[14px] text-ink-2">{L.noneSub}</p>
          <ul className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">{none.map(person)}</ul>
        </section>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="tables">
        {tables.map((t) => {
          const here = at(t.no);
          const [w, m] = [here.filter((g) => g.gender === "female").length, here.filter((g) => g.gender === "male").length];
          return (
            <section key={t.no} className="card p-4" data-testid={`table-${t.no}`} aria-label={fill(L.table, t.no)}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-bold text-navy">{fill(L.table, t.no)}</h2>
                <div className="flex items-center gap-1" role="group" aria-label={`${L.resize} ${t.no}`}>
                  <button type="button" disabled={busy || t.seats <= Math.max(1, here.length)} onClick={() => change({ do: "resize", no: t.no, seats: t.seats - 1 })} aria-label={`${L.resize}: ${t.seats - 1}`}
                    className="grid h-11 w-11 place-items-center rounded-full text-ink-2 hover:bg-sky disabled:opacity-30"><Minus className="h-4 w-4" aria-hidden /></button>
                  <span className="min-w-12 text-center text-[14px] font-bold" dir="ltr" data-testid="table-count">{here.length} / {t.seats}</span>
                  <button type="button" disabled={busy || t.seats >= 100} onClick={() => change({ do: "resize", no: t.no, seats: t.seats + 1 })} aria-label={`${L.resize}: ${t.seats + 1}`}
                    className="grid h-11 w-11 place-items-center rounded-full text-ink-2 hover:bg-sky disabled:opacity-30"><Plus className="h-4 w-4" aria-hidden /></button>
                </div>
              </div>
              <p className="mb-2 flex flex-wrap gap-x-3 text-[12px] text-ink-2" data-testid="table-mix">
                <span>{fill(L.women, w)}</span><span>{fill(L.men, m)}</span>
                {here.length > w + m && <span>{fill(L.unknown, here.length - w - m)}</span>}
              </p>
              {here.length > 0 ? <ul className="-mx-2">{here.map(person)}</ul> : (
                <button type="button" disabled={busy} onClick={() => change({ do: "resize", no: t.no, seats: 0 })} className="btn btn-ghost btn-sm max-lg:h-11">{L.remove}</button>
              )}
            </section>
          );
        })}
      </div>
      <button type="button" disabled={busy || next > 200} onClick={() => change({ do: "resize", no: next, seats: tables.at(-1)?.seats ?? 10 })} className="btn btn-outline" data-testid="table-add">
        <Plus className="h-4 w-4" aria-hidden />{L.add}
      </button>

      <dialog ref={dialog} aria-labelledby="table-guest-title" onClose={() => { setOpenId(null); setError(null); }} data-testid="guest-dialog"
        className="m-auto w-[min(92vw,460px)] rounded-[var(--radius-card)] border border-line p-0 shadow-[var(--shadow-lift)] backdrop:bg-navy-ink/40"
        onClick={(e) => { if (e.target === dialog.current) shut(); }}>
        {who && (
          <div className="space-y-4 p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 id="table-guest-title" className="t-h2 break-words" dir="auto">{who.name}</h2>
                <p className="text-[14px] text-ink-2">{who.table ? fill(L.table, who.table) : L.none}</p>
              </div>
              <button type="button" onClick={shut} aria-label={close} className="-m-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-sky"><X className="h-5 w-5" aria-hidden /></button>
            </div>
            {error && <p role="alert" className="text-[14px] font-bold text-[#8f1e18]">{error}</p>}
            <form className="flex items-end gap-2" onSubmit={(e) => {
              e.preventDefault();
              const to = Number(new FormData(e.currentTarget).get("to"));
              if (to) change({ do: "move", reg: who.id, to }, shut);
            }}>
              <label className="min-w-0 flex-1"><span className="label">{L.moveTo}</span>
                <select key={who.id} name="to" className="select" defaultValue="" required>
                  <option value="" disabled></option>
                  {tables.filter((t) => t.no !== who.table).map((t) => {
                    const free = t.seats - at(t.no).length;
                    return <option key={t.no} value={t.no} disabled={free < 1}>{fill(L.table, t.no)} ({free < 1 ? L.full : fill(L.free, free)})</option>;
                  })}
                </select></label>
              <button disabled={busy} className="btn btn-primary">{L.move}</button>
            </form>
            <p className="text-[12px] text-ink-2">{L.lockHint}</p>
            {who.table !== null && (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => change({ do: "lock", reg: who.id, on: !who.locked }, shut)} className="btn btn-outline">{who.locked ? L.unlock : L.lock}</button>
                <button type="button" disabled={busy} onClick={() => change({ do: "move", reg: who.id, to: null }, shut)} className="btn btn-ghost">{L.off}</button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
