"use client";

import { Search } from "lucide-react";
import { useState, useTransition } from "react";
import { SubmitButton } from "@/components/ui/client";
import type { TablesDict } from "@/i18n/event-tables";
import { nameMatches } from "@/lib/fold";
import { giveTable } from "@/server/actions/event-tables";
import { useRouter } from "next/navigation";

/* The door list with a search by name (PLAN D97; Mostafa, 23 Nov 2026: "you can search also by name in case the camera
   thing didn't work"). Names only, as before; typing narrows the list, in Arabic or in English whichever language the
   page is in. Each row keeps its own check-in form and the same server action. */
export function DoorList({ rows, action, locale, eventId, searchId, labels }: {
  rows: { id: string; name: string; other: string; at: string | null;
    /** The table number (PLAN D127), null without one, undefined while the event has no tables to show */
    table?: number | null }[];
  action: (f: FormData) => Promise<void>;
  locale: string; eventId: string; searchId: string;
  labels: { search: string; noMatch: string; checkin: string; tables: TablesDict["door"] };
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [full, setFull] = useState(false);
  const give = (reg: string) => start(async () => {
    const r = await giveTable({ locale, eventId, reg }).catch(() => null);
    setFull(!!r && r.no === null && r.full);
    router.refresh();
  });
  const [q, setQ] = useState("");
  const shown = q.trim() ? rows.filter((r) => nameMatches(`${r.name} ${r.other}`, q)) : rows;
  return (
    <>
      <label className="relative mb-3 block">
        <span className="sr-only">{labels.search}</span>
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" aria-hidden />
        {/* type="text": a search field draws its own clear button over the icon in right-to-left pages */}
        <input id={searchId} type="text" inputMode="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={labels.search} autoComplete="off" enterKeyHint="search"
          className="input ps-10" dir="auto" data-testid="door-search" />
      </label>
      {shown.length === 0 && <p className="px-1 py-6 text-center text-[14px] text-ink-2" role="status" data-testid="door-nomatch">{labels.noMatch}</p>}
      {full && <p role="alert" className="mb-3 rounded-[20px] bg-[#fdf6e3] px-4 py-3 text-[14px] text-sand-ink">{labels.tables.full}</p>}
      <ul className="list" data-testid="door-list">
        {shown.map((r) => (
          <li key={r.id} className="flex min-h-[64px] items-center gap-3 px-4 py-2">
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[16px] font-bold text-ink" dir="auto">{r.name}</span>
              {r.table ? <span className="block text-[14px] text-green-deep" data-testid="door-table">{labels.tables.table.replace("{n}", String(r.table))}</span>
                : r.table === null && <button type="button" disabled={busy} onClick={() => give(r.id)} className="min-h-11 text-start text-[14px] text-navy underline underline-offset-4" data-testid="door-give-table">{labels.tables.give}</button>}
            </span>
            {r.at ? (
              <span className="badge badge-mint shrink-0" dir="ltr">{r.at}</span>
            ) : (
              <form action={action} className="shrink-0">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="event_id" value={eventId} />
                <input type="hidden" name="reg" value={r.id} />
                <SubmitButton className="btn btn-outline btn-sm min-h-11">{labels.checkin}</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
