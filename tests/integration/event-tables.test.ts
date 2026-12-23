import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ id: null as string | null }));
vi.mock("@/lib/session", () => ({ getViewer: vi.fn(async () => (session.id ? { id: session.id } : null)) }));

import { assignTables, doorTable, doorTables, eventTables, lockSeat, moveSeat, myEventTable, resizeTable, seatAtDoor, showTables } from "@/lib/data/pg/event-tables";
import { closePools } from "@/server/db";
import { as, cleanupSince, dbNow, expectDenied, makeMember, service } from "./helpers";

// Table numbers (PLAN D127, migration 0058): the admin spreads the registered members, members and door helpers see
// numbers only once shown, a cancelled registration frees its seat, and a place is never filled twice.
let start: Date;
let admin: string;
let ev: string;
beforeAll(async () => { start = await dbNow(); admin = await makeMember({ role: "admin" }); });
afterAll(async () => { await cleanupSince(start); await closePools(); });

async function reg(status = "registered", gender: string | null = null, company = "") {
  const member = await makeMember();
  await service("update profiles set gender = $2, company = $3 where id = $1", [member, gender, company]);
  const r = (await service<{ id: string; checkin_code: string }>(
    "insert into registrations (event_id, member_id, status) values ($1, $2, $3::registration_status) returning id, checkin_code", [ev, member, status])).rows[0];
  return { member, id: r.id, code: r.checkin_code };
}
const many = async (n: number) => { const out = []; for (let i = 0; i < n; i++) out.push(await reg("registered", i % 2 ? "female" : "male", `co${i % 3}`)); return out; };
const seatOf = async (id: string) => (await service<{ n: number }>("select table_no as n from event_seats where registration_id = $1", [id])).rows[0]?.n ?? null;

beforeEach(async () => {
  session.id = admin;
  ev = (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status) values ('{"en":"Tables"}', '{"en":"Nazareth"}', now() + interval '2 days', now() + interval '3 days', 'published') returning id`)).rows[0].id;
});

describe("the admin's spread", () => {
  it("seats registered people only, evenly, half women and half men", async () => {
    await many(12);
    const wait = await reg("waitlist");
    expect(await assignTables(ev, { mode: "new", seats: 5, count: null })).toEqual({ ok: true, seated: 12, left: 0 });
    const t = await eventTables(ev);
    expect(t.tables).toEqual([1, 2, 3].map((no) => ({ no, seats: 5 })));
    for (const { no } of t.tables) {
      const here = t.guests.filter((g) => g.table_no === no);
      expect(here).toHaveLength(4);
      expect(here.filter((g) => g.gender === "female")).toHaveLength(2);
    }
    expect(await seatOf(wait.id)).toBeNull();
  });

  it("again leaves locked and checked-in people; rest moves nobody and reports who is left", async () => {
    const all = await many(8);
    await assignTables(ev, { mode: "new", seats: 4, count: null });
    const other = async (id: string) => ((await seatOf(id)) === 1 ? 2 : 1);
    expect(await moveSeat(ev, all[0].id, await other(all[0].id))).toBe("full");
    await service("update registrations set status = 'attended', checked_in_at = now() where id = $1", [all[1].id]);
    expect(await lockSeat(ev, all[0].id, true)).toBe(true);
    const [a, b] = [await seatOf(all[0].id), await seatOf(all[1].id)];
    for (let i = 0; i < 4; i++) {
      await assignTables(ev, { mode: "again" });
      expect([await seatOf(all[0].id), await seatOf(all[1].id)]).toEqual([a, b]);
    }
    const before = await Promise.all(all.map((x) => seatOf(x.id)));
    const late = [await reg(), await reg()];
    expect(await resizeTable(ev, 2, 5)).toBe("ok");
    expect(await assignTables(ev, { mode: "rest" })).toEqual({ ok: true, seated: 1, left: 1 });
    expect(await Promise.all(all.map((x) => seatOf(x.id)))).toEqual(before);
    expect((await Promise.all(late.map((x) => seatOf(x.id)))).filter((n) => n === 2)).toHaveLength(1);
  });

  it("a new layout keeps room for locked people", async () => {
    const all = await many(6);
    await assignTables(ev, { mode: "new", seats: 2, count: null });
    for (const x of all) if ((await seatOf(x.id)) === 3) await lockSeat(ev, x.id, true);
    expect((await assignTables(ev, { mode: "new", seats: 6, count: null })).left).toBe(0);
    const t = await eventTables(ev);
    expect(t.tables.map((x) => x.no)).toEqual([3]);
    expect(t.guests.filter((g) => g.locked).every((g) => g.table_no === 3)).toBe(true);
  });

  it("moves by hand, resizes, adds and removes tables", async () => {
    const [a] = await many(4);
    await assignTables(ev, { mode: "new", seats: 2, count: null });
    expect(await resizeTable(ev, 1, 1)).toBe("taken");
    expect(await resizeTable(ev, 3, 2)).toBe("ok");
    expect(await moveSeat(ev, a.id, 3)).toBe("ok");
    expect((await eventTables(ev)).guests.find((g) => g.id === a.id)).toMatchObject({ table_no: 3, locked: true });
    expect(await resizeTable(ev, 3, 0)).toBe("taken");
    expect(await moveSeat(ev, a.id, null)).toBe("ok");
    expect(await resizeTable(ev, 3, 0)).toBe("ok");
    expect(await moveSeat(ev, a.id, 3)).toBe("not_found");
  });

  it("numbers shown for tables since removed do not carry over to a new layout", async () => {
    const [a] = await many(1);
    await assignTables(ev, { mode: "new", seats: 2, count: null });
    await showTables(ev, true);
    await moveSeat(ev, a.id, null);
    expect(await resizeTable(ev, 1, 0)).toBe("ok");
    await assignTables(ev, { mode: "new", seats: 2, count: null });
    expect((await eventTables(ev)).shownAt).toBeNull();
    session.id = a.member;
    expect(await myEventTable(ev)).toBeNull();
  });

  it("check-ins during a spread neither deadlock nor lose their table", async () => {
    const all = await many(12);
    await assignTables(ev, { mode: "new", seats: 4, count: null });
    await Promise.all([assignTables(ev, { mode: "again" }), ...all.slice(0, 4).map((x) => as(admin, "select public.checkin($1, $2)", [ev, x.code]))]);
    const before = await Promise.all(all.slice(0, 4).map((x) => seatOf(x.id)));
    await assignTables(ev, { mode: "again" });
    expect(await Promise.all(all.slice(0, 4).map((x) => seatOf(x.id)))).toEqual(before);
    expect((await eventTables(ev)).guests.every((g) => g.table_no !== null)).toBe(true);
  });

  it("is refused to everyone else", async () => {
    const [a] = await many(2);
    await assignTables(ev, { mode: "new", seats: 2, count: null });
    session.id = a.member;
    expect((await assignTables(ev, { mode: "again" })).ok).toBe(false);
    expect(await moveSeat(ev, a.id, null)).toBe("not_found");
    expect(await lockSeat(ev, a.id, true)).toBe(false);
    expect(await showTables(ev, true)).toBe(false);
    expect((await eventTables(ev)).tables).toEqual([]);
    expect((await as(a.member, "select * from event_seats")).rows).toEqual([]);
    await expectDenied(as(a.member, "insert into event_tables (event_id, no, seats) values ($1, 9, 9)", [ev]));
  });
});

describe("who sees a number", () => {
  it("the member and the door only once shown; the member their own only", async () => {
    const [a, b] = await many(2);
    const helper = await makeMember();
    await service("insert into event_helpers (event_id, member_id) values ($1, $2)", [ev, helper]);
    expect(await showTables(ev, true)).toBe(false); // nothing to show yet
    await assignTables(ev, { mode: "new", seats: 2, count: null });
    expect(await doorTable(ev, a.code)).toEqual({ on: true, no: 1 }); // an admin, before it is shown
    session.id = a.member;
    expect(await myEventTable(ev)).toBeNull();
    session.id = helper;
    expect(await doorTable(ev, a.code)).toEqual({ on: false, no: null });
    expect(await doorTables(ev)).toBeNull();
    await expectDenied(seatAtDoor(ev, { reg: a.id }));
    session.id = admin;
    expect(await showTables(ev, true)).toBe(true);
    session.id = a.member;
    expect(await myEventTable(ev)).toBe(1);
    expect(await doorTable(ev, b.code)).toEqual({ on: false, no: null });
    session.id = helper;
    expect(await myEventTable(ev)).toBeNull();
    expect((await doorTables(ev))?.get(b.id)).toBe(1);
  });

  it("a cancelled registration frees the seat, and registering again does not bring it back", async () => {
    const [a] = await many(2);
    await assignTables(ev, { mode: "new", seats: 2, count: null });
    await showTables(ev, true);
    session.id = a.member;
    await as(a.member, "select public.cancel_registration($1)", [ev]);
    expect(await seatOf(a.id)).toBeNull();
    await as(a.member, "select public.register_for_event($1)", [ev]);
    expect(await myEventTable(ev)).toBeNull();
  });
});

describe("a late guest at the door", () => {
  it("takes a free place once, and two at the same time never share the last one", async () => {
    await many(3);
    await assignTables(ev, { mode: "new", seats: 2, count: null });
    await showTables(ev, true);
    const helper = await makeMember();
    await service("insert into event_helpers (event_id, member_id) values ($1, $2)", [ev, helper]);
    const [x, y] = [await reg(), await reg()];
    const wait = await reg("waitlist");
    session.id = helper;
    expect(await seatAtDoor(ev, { code: wait.code })).toBeNull();
    const got = await Promise.all([seatAtDoor(ev, { reg: x.id }), seatAtDoor(ev, { code: y.code })]);
    expect([...got].sort()).toEqual([0, 2]);
    const seated = got[0] ? x : y;
    expect(await seatAtDoor(ev, { reg: seated.id })).toBe(2);
    expect((await service<{ n: number }>("select max(c)::int as n from (select count(*) as c from event_seats where event_id = $1 group by table_no) q", [ev])).rows[0].n).toBe(2);
  });
});
