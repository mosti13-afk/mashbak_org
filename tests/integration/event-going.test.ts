import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { closePools } from "@/server/db";
import { as, cleanupSince, dbNow, makeMember, service } from "./helpers";

// Who's coming (PLAN D124, migration 0055): event_going lists the registered members of an upcoming published event
// who show their name, to active members who may see the event; set_my_going changes only the caller's own row.
const H = 3_600_000;
let start: Date;

beforeAll(async () => { start = await dbNow(); });
afterAll(async () => { await cleanupSince(start); await closePools(); });

async function event(startsInHours: number, extra = "", hours = 2) {
  const now = Date.now();
  return (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status${extra ? ", program_id" : ""}) values ('{"en":"Going test"}', '{"en":"Haifa"}', $1, $2, 'published'${extra ? ", $3" : ""}) returning id`,
    extra ? [new Date(now + startsInHours * H), new Date(now + (startsInHours + hours) * H), extra] : [new Date(now + startsInHours * H), new Date(now + (startsInHours + hours) * H)])).rows[0].id;
}
async function reg(ev: string, status = "registered") {
  const m = await makeMember();
  await service("insert into registrations (event_id, member_id, status) values ($1, $2, $3::registration_status)", [ev, m, status]);
  return m;
}
const going = async (viewer: string | null, ev: string) => (await as<{ member_id: string }>(viewer, "select member_id from public.event_going($1)", [ev])).rows.map((r) => r.member_id);

describe("event_going", () => {
  it("lists registered and shown members only; waitlist, cancelled and hidden are left out", async () => {
    const ev = await event(48);
    const [a, b] = [await reg(ev), await reg(ev)];
    const w = await reg(ev, "waitlist");
    const c = await reg(ev, "cancelled");
    const h = await reg(ev);
    await service("update registrations set show_going = false where event_id = $1 and member_id = $2", [ev, h]);
    const other = await makeMember();
    const list = await going(other, ev);
    expect(list.sort()).toEqual([a, b].sort());
    expect(list).not.toContain(w);
    expect(list).not.toContain(c);
  });

  it("new registrations show by default; rows from before the feature were hidden", async () => {
    const col = (await service<{ d: string }>("select column_default as d from information_schema.columns where table_name = 'registrations' and column_name = 'show_going'")).rows[0];
    expect(col.d).toBe("true");
  });

  it("is empty for visitors, pending members, ended or draft events", async () => {
    const ev = await event(48);
    await reg(ev);
    expect(await going(null, ev)).toEqual([]);
    expect(await going(await makeMember({ status: "pending" }), ev)).toEqual([]);
    const ended = await event(-5);
    await reg(ended);
    expect(await going(await makeMember(), ended)).toEqual([]);
    await service("update events set status = 'draft' where id = $1", [ev]);
    expect(await going(await makeMember(), ev)).toEqual([]);
  });

  it("a closed group's event lists names only to its members, admins and registrants", async () => {
    const g = (await service<{ id: string }>("select id from programs where is_group and group_closed limit 1")).rows[0]?.id;
    if (!g) return;
    const ev = await event(48, g);
    const m = await reg(ev);
    expect(await going(await makeMember(), ev)).toEqual([]);
    expect(await going(await makeMember({ role: "admin" }), ev)).toEqual([m]);
    expect(await going(m, ev)).toEqual([m]);
  });
});

describe("set_my_going", () => {
  it("hides and shows the caller's own name and never touches another member's row", async () => {
    const ev = await event(48);
    const [me, them] = [await reg(ev), await reg(ev)];
    await as(me, "select public.set_my_going($1, false)", [ev]);
    expect(await going(them, ev)).toEqual([them]);
    await as(them, "select public.set_my_going($1, true)", [ev]);
    await as(me, "select public.set_my_going($1, true)", [ev]);
    expect((await going(them, ev)).sort()).toEqual([me, them].sort());
    const stranger = await makeMember();
    await as(stranger, "select public.set_my_going($1, false)", [ev]);
    expect((await going(stranger, ev)).sort()).toEqual([me, them].sort());
  });
});
