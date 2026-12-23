import "server-only";
import { allocate, layout, MAX_TABLES, type Guest, type TableSize } from "@/lib/tables";
import type { Db } from "@/server/db";
import { audit } from "./audit";
import { asViewer } from "./db";
import { UUID } from "./map";

// Table numbers at an event (PLAN D127, migration 0058). Admin reads and writes go through the admin-only policies on
// event_tables and event_seats; every write locks the event row first, so two admins, or an admin and the door, never
// fill the same place twice. A member and a door helper read numbers through my_event_table and door_table(s) only.

export interface TableGuest {
  /** The registration */
  id: string;
  name_ar: string | null; name_en: string | null; company: string | null;
  sector: string | null; sector_2: string | null; sector_3: string | null; gender: string | null; status: string; checked_in: boolean;
  table_no: number | null; locked: boolean;
}
export interface EventTables { shownAt: string | null; tables: TableSize[]; guests: TableGuest[] }

const lock = async (c: Db, eventId: string) =>
  ((await c.query("select 1 from events where id = $1 and public.is_admin() for update", [eventId])).rowCount ?? 0) > 0;

const readTables = async (c: Db, eventId: string) =>
  (await c.query<TableSize>("select no, seats from event_tables where event_id = $1 order by no", [eventId])).rows;

const readGuests = async (c: Db, eventId: string) =>
  (await c.query<TableGuest>(
    `select r.id, p.full_name_ar as name_ar, p.full_name_en as name_en, p.company, p.sector, p.sector_2, p.sector_3, p.gender, r.status::text as status,
            r.checked_in_at is not null as checked_in, s.table_no, coalesce(s.locked, false) as locked
       from registrations r join profiles p on p.id = r.member_id left join event_seats s on s.registration_id = r.id
      where r.event_id = $1 and r.status in ('registered', 'attended') and public.is_admin()
      order by coalesce(nullif(p.full_name_ar, ''), p.full_name_en), r.id`, [eventId])).rows;

export async function eventTables(eventId: string): Promise<EventTables> {
  if (!UUID.test(eventId)) return { shownAt: null, tables: [], guests: [] };
  return asViewer(async (c) => {
    const shown = (await c.query<{ at: Date | null }>("select tables_shown_at as at from events where id = $1 and public.is_admin()", [eventId])).rows[0]?.at;
    return { shownAt: shown ? new Date(shown).toISOString() : null, tables: await readTables(c, eventId), guests: await readGuests(c, eventId) };
  });
}

/** Who a new spread leaves in place: people the admin locked, and people already at the event. */
const stays = (g: TableGuest) => g.table_no !== null && (g.locked || g.checked_in);

/** How many stay at each table when everyone else is spread again. */
export function keptAt(guests: TableGuest[]): Map<number, number> {
  const kept = new Map<number, number>();
  for (const g of guests) if (stays(g)) kept.set(g.table_no!, (kept.get(g.table_no!) ?? 0) + 1);
  return kept;
}
/** The tables of a new layout, with room for everyone who stays where they are. */
export const planTables = (guests: TableGuest[], seats: number, count: number | null): TableSize[] => layout(guests.length, seats, count, keptAt(guests));

async function writeSeats(c: Db, eventId: string, seats: { id: string; no: number }[]) {
  if (!seats.length) return;
  await c.query(
    `insert into event_seats (registration_id, event_id, table_no) select x.id, $1, x.no from unnest($2::uuid[], $3::int[]) as x(id, no)`,
    [eventId, seats.map((s) => s.id), seats.map((s) => s.no)]);
}

/**
 * Spreads the registered members over the tables. "new" lays the tables out again; "again" keeps the tables and their
 * sizes; "rest" seats only those without a table and moves nobody. `left` is how many found no free place.
 */
export async function assignTables(eventId: string, how: { mode: "new"; seats: number; count: number | null } | { mode: "again" | "rest" }): Promise<{ ok: boolean; seated: number; left: number }> {
  const none = { ok: false, seated: 0, left: 0 };
  if (!UUID.test(eventId)) return none;
  return asViewer(async (c) => {
    if (!(await lock(c, eventId))) return none;
    const guests = await readGuests(c, eventId);
    const tables = how.mode === "new" ? planTables(guests, how.seats, how.count) : await readTables(c, eventId);
    if (!tables.length || tables.length > MAX_TABLES || !guests.length) return none;
    const keep = guests.filter((g) => (how.mode === "rest" ? g.table_no !== null : stays(g)));
    const fixed = new Map(keep.map((g) => [g.id, g.table_no!]));
    const out = allocate(guests.map((g): Guest => ({ ...g, seated: g.table_no !== null })), tables, fixed);
    if (how.mode === "new") {
      // Numbers shown for an earlier layout, since removed, never carry over to a new one
      await c.query("update events set tables_shown_at = null where id = $1 and not exists (select 1 from event_tables where event_id = $1)", [eventId]);
      await c.query(
        `insert into event_tables (event_id, no, seats) select $1, x.no, x.seats from unnest($2::int[], $3::int[]) as x(no, seats)
         on conflict (event_id, no) do update set seats = excluded.seats`, [eventId, tables.map((t) => t.no), tables.map((t) => t.seats)]);
      await c.query("delete from event_tables where event_id = $1 and no <> all($2::int[])", [eventId, tables.map((t) => t.no)]);
    }
    await c.query("delete from event_seats where event_id = $1 and registration_id <> all($2::uuid[])", [eventId, [...fixed.keys()]]);
    const seats = [...out].filter(([id]) => !fixed.has(id)).map(([id, no]) => ({ id, no }));
    await writeSeats(c, eventId, seats);
    await audit(c, "event.tables", { event: eventId, mode: how.mode, tables: tables.length, seated: seats.length });
    return { ok: true, seated: seats.length, left: guests.length - out.size };
  });
}

/** Puts one person at a table by hand, which also locks them there; null takes them off their table. */
export async function moveSeat(eventId: string, reg: string, to: number | null): Promise<"ok" | "full" | "not_found"> {
  if (!UUID.test(eventId) || !UUID.test(reg)) return "not_found";
  return asViewer(async (c) => {
    if (!(await lock(c, eventId))) return "not_found";
    const ok = await c.query("select 1 from registrations where id = $1 and event_id = $2 and status in ('registered', 'attended')", [reg, eventId]);
    if (!ok.rowCount) return "not_found";
    if (to === null) await c.query("delete from event_seats where registration_id = $1", [reg]);
    else {
      const t = (await c.query<{ seats: number; n: number }>(
        `select t.seats, (select count(*) from event_seats s where s.event_id = $1 and s.table_no = $2 and s.registration_id <> $3)::int as n
           from event_tables t where t.event_id = $1 and t.no = $2`, [eventId, to, reg])).rows[0];
      if (!t) return "not_found";
      if (t.n >= t.seats) return "full";
      await c.query(
        `insert into event_seats (registration_id, event_id, table_no, locked) values ($1, $2, $3, true)
         on conflict (registration_id) do update set table_no = excluded.table_no, locked = true`, [reg, eventId, to]);
    }
    await audit(c, "event.tables", { event: eventId, registration: reg, table: to });
    return "ok";
  });
}

export async function lockSeat(eventId: string, reg: string, locked: boolean): Promise<boolean> {
  if (!UUID.test(eventId) || !UUID.test(reg)) return false;
  return asViewer(async (c) => ((await c.query("update event_seats set locked = $3 where event_id = $1 and registration_id = $2", [eventId, reg, locked])).rowCount ?? 0) > 0);
}

/** The places at one table: a number not in use adds the table, 0 removes an empty one. */
export async function resizeTable(eventId: string, no: number, seats: number): Promise<"ok" | "taken" | "not_found"> {
  if (!UUID.test(eventId)) return "not_found";
  return asViewer(async (c) => {
    if (!(await lock(c, eventId))) return "not_found";
    const n = (await c.query<{ n: number }>("select count(*)::int as n from event_seats where event_id = $1 and table_no = $2", [eventId, no])).rows[0].n;
    if (seats < n) return "taken";
    if (seats === 0) {
      await c.query("delete from event_tables where event_id = $1 and no = $2", [eventId, no]);
      await c.query("update events set tables_shown_at = null where id = $1 and not exists (select 1 from event_tables where event_id = $1)", [eventId]);
    }
    else await c.query("insert into event_tables (event_id, no, seats) values ($1, $2, $3) on conflict (event_id, no) do update set seats = excluded.seats", [eventId, no, seats]);
    await audit(c, "event.tables", { event: eventId, table: no, seats });
    return "ok";
  });
}

/** Members and door helpers see the numbers from now on, or no longer. */
export async function showTables(eventId: string, on: boolean): Promise<boolean> {
  if (!UUID.test(eventId)) return false;
  return asViewer(async (c) => {
    const r = await c.query(
      `update events set tables_shown_at = case when $2 then coalesce(tables_shown_at, now()) end
        where id = $1 and public.is_admin() and (not $2 or exists (select 1 from event_tables where event_id = $1))`, [eventId, on]);
    if (!r.rowCount) return false;
    await audit(c, "event.tables", { event: eventId, shown: on });
    return true;
  });
}

/** The viewer's own table number, once the admin shows the numbers. */
export async function myEventTable(eventId: string): Promise<number | null> {
  if (!UUID.test(eventId)) return null;
  return asViewer(async (c) => (await c.query<{ n: number | null }>("select public.my_event_table($1) as n", [eventId])).rows[0].n);
}

/** One ticket at the door: whether tables are in use, and its number. */
export async function doorTable(eventId: string, code: string): Promise<{ on: boolean; no: number | null }> {
  return asViewer(async (c) => (await c.query<{ r: { on: boolean; no: number | null } }>("select public.door_table($1, $2) as r", [eventId, code])).rows[0].r);
}

/** The door list's numbers by registration, or null while this event has no tables to show. */
export async function doorTables(eventId: string): Promise<Map<string, number> | null> {
  if (!UUID.test(eventId)) return null;
  return asViewer(async (c) => {
    if (!(await c.query<{ on: boolean }>("select public.door_tables_on($1) as on", [eventId])).rows[0].on) return null;
    return new Map((await c.query<{ registration_id: string; table_no: number }>("select * from public.door_tables($1)", [eventId])).rows.map((r) => [r.registration_id, r.table_no]));
  });
}

/** A free place for someone at the door who has none: the number, 0 when every table is full, null when not found. */
export async function seatAtDoor(eventId: string, by: { reg?: string; code?: string }): Promise<number | null> {
  if (!UUID.test(eventId) || (by.reg !== undefined && !UUID.test(by.reg))) return null;
  return asViewer(async (c) => (await c.query<{ n: number | null }>("select public.seat_at_door($1, $2, $3) as n", [eventId, by.reg ?? null, by.code ?? null])).rows[0].n);
}
