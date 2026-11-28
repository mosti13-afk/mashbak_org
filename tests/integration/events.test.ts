import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventItem, Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_ID } from "@/server/seed/demo";
import { makeMember, service } from "./helpers";

// Events (CL-11, spec story M7, docs/plans/M3.md decisions 5 and 6): capacity under concurrency, waitlist order and
// promotion, the cancellation deadline, registration closing, check-in and who sees the online link.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const as = <T>(id: string | null, fn: () => Promise<T>) => {
  signIn(id);
  return fn();
};

async function event(o: { capacity?: number | null; inHours?: number; waitlist?: boolean; deadline?: number; regEndsInHours?: number; online?: boolean } = {}) {
  const h = o.inHours ?? 72;
  return (
    await service<{ id: string }>(
      `insert into events (title, starts_at, ends_at, capacity, waitlist_enabled, cancellation_deadline_hours, registration_ends_at, is_online, online_url)
       values ('{"en":"Test event"}', now() + make_interval(hours => $1), now() + make_interval(hours => $1 + 2), $2, $3, $4,
               case when $5::int is null then null else now() + make_interval(hours => $5::int) end, $6, case when $6 then 'https://meet.example/x' end)
       returning id`,
      [h, o.capacity === undefined ? 1 : o.capacity, o.waitlist ?? true, o.deadline ?? 12, o.regEndsInHours ?? null, o.online ?? false],
    )
  ).rows[0].id;
}
const status = async (ev: string, m: string) =>
  (await service<{ status: string }>("select status from registrations where event_id = $1 and member_id = $2", [ev, m])).rows[0]?.status;

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(closePools);

describe("register_for_event", () => {
  it("capacity 1: A registered, B waitlist, B again waitlist (idempotent), A again registered", async () => {
    const ev = await event();
    const [a, b] = [await makeMember(), await makeMember()];
    expect((await as(a, () => repo.registerForEvent(ev, a))).result).toBe("registered");
    expect((await as(b, () => repo.registerForEvent(ev, b))).result).toBe("waitlist");
    expect((await as(b, () => repo.registerForEvent(ev, b))).result).toBe("waitlist");
    expect((await as(a, () => repo.registerForEvent(ev, a))).result).toBe("registered");
    expect((await service<{ n: number }>("select count(*)::int as n from registrations where event_id = $1", [ev])).rows[0].n).toBe(2);
  });

  it("10 concurrent registrations on capacity 3: exactly 3 registered and 7 waitlisted, the waitlist in created_at order after them", async () => {
    const ev = await event({ capacity: 3 });
    const members = await Promise.all(Array.from({ length: 10 }, () => makeMember()));
    // Each call resolves getViewer once; queue one viewer per call in order.
    for (const m of members) viewer.mockResolvedValueOnce({ id: m } as Profile);
    const results = await Promise.all(members.map((m) => repo.registerForEvent(ev, m)));
    expect(results.filter((r) => r.result === "registered")).toHaveLength(3);
    expect(results.filter((r) => r.result === "waitlist")).toHaveLength(7);
    const rows = (await service<{ status: string }>("select status from registrations where event_id = $1 order by created_at, id", [ev])).rows;
    expect(rows.map((r) => r.status)).toEqual([...Array(3).fill("registered"), ...Array(7).fill("waitlist")]);
  });

  it("full when the waitlist is off; closed after registration_ends_at and after the start; not_found for drafts", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const noWaitlist = await event({ waitlist: false });
    expect((await as(a, () => repo.registerForEvent(noWaitlist, a))).result).toBe("registered");
    expect((await as(b, () => repo.registerForEvent(noWaitlist, b))).result).toBe("full");
    const regEnded = await event({ regEndsInHours: -1 });
    expect((await as(a, () => repo.registerForEvent(regEnded, a))).result).toBe("closed");
    const started = await event({ inHours: -1 });
    expect((await as(a, () => repo.registerForEvent(started, a))).result).toBe("closed");
    const draft = await event();
    await service("update events set status = 'draft' where id = $1", [draft]);
    expect((await as(a, () => repo.registerForEvent(draft, a))).result).toBe("not_found");
    expect((await as(a, () => repo.registerForEvent("nope", a))).result).toBe("not_found");
  });

  it("a member who cancelled registers again at the back of the waitlist", async () => {
    const ev = await event({ capacity: 1 });
    const [a, b, c] = [await makeMember(), await makeMember(), await makeMember()];
    expect((await as(a, () => repo.registerForEvent(ev, a))).result).toBe("registered");
    expect((await as(b, () => repo.registerForEvent(ev, b))).result).toBe("waitlist");
    expect(await as(b, () => repo.cancelRegistration(ev, b))).toEqual({ result: "cancelled", promoted: [] });
    expect((await as(c, () => repo.registerForEvent(ev, c))).result).toBe("waitlist");
    expect((await as(b, () => repo.registerForEvent(ev, b))).result).toBe("waitlist");
    expect(await as(a, () => repo.cancelRegistration(ev, a))).toEqual({ result: "cancelled", promoted: [c] });
  });
});

describe("cancel_registration", () => {
  it("A cancels and B is promoted", async () => {
    const ev = await event();
    const [a, b] = [await makeMember(), await makeMember()];
    await as(a, () => repo.registerForEvent(ev, a));
    await as(b, () => repo.registerForEvent(ev, b));
    expect(await as(a, () => repo.cancelRegistration(ev, a))).toEqual({ result: "cancelled", promoted: [b] });
    expect(await status(ev, b)).toBe("registered");
    expect(await status(ev, a)).toBe("cancelled");
    expect(await as(a, () => repo.cancelRegistration(ev, a))).toEqual({ result: "not_registered", promoted: [] });
  });

  it("deadline for a registered member inside the deadline; a waitlisted member can still leave; attended cannot cancel", async () => {
    const ev = await event({ inHours: 6, deadline: 12 });
    const [a, b] = [await makeMember(), await makeMember()];
    await as(a, () => repo.registerForEvent(ev, a));
    await as(b, () => repo.registerForEvent(ev, b));
    expect(await as(a, () => repo.cancelRegistration(ev, a))).toEqual({ result: "deadline", promoted: [] });
    expect(await status(ev, a)).toBe("registered");
    expect(await as(b, () => repo.cancelRegistration(ev, b))).toEqual({ result: "cancelled", promoted: [] });
    const code = (await service<{ c: string }>("select checkin_code as c from registrations where event_id = $1 and member_id = $2", [ev, a])).rows[0].c;
    await as(DEMO_ADMIN_ID, () => repo.checkin(ev, code));
    expect(await as(a, () => repo.cancelRegistration(ev, a))).toEqual({ result: "not_registered", promoted: [] });
  });
});

describe("admin: capacity, promotion and check-in", () => {
  it("raising the capacity in upsertEvent promotes in order; promoteWaitlist promotes after a direct change", async () => {
    const ev = await event({ capacity: 1 });
    const ms = [await makeMember(), await makeMember(), await makeMember(), await makeMember()];
    for (const m of ms) await as(m, () => repo.registerForEvent(ev, m));
    const e = (await as(DEMO_ADMIN_ID, () => repo.getEvent(ev, null)))!;
    const saved = await as(DEMO_ADMIN_ID, () => repo.upsertEvent({ ...(e as EventItem), capacity: 3 }));
    expect(saved).toEqual({ id: ev, promoted: [ms[1], ms[2]] });
    await service("update events set capacity = 4 where id = $1", [ev]);
    expect(await as(DEMO_ADMIN_ID, () => repo.promoteWaitlist(ev))).toEqual([ms[3]]);
    expect(await as(DEMO_ADMIN_ID, () => repo.promoteWaitlist(ev))).toEqual([]);
  });

  it("checkin marks attended, a second call returns already, a wrong code fails, a cancelled registration cannot be checked in; preview by code", async () => {
    const ev = await event({ capacity: 5 });
    const [a, b] = [await makeMember({ name: "Checkin Person" }), await makeMember()];
    await as(a, () => repo.registerForEvent(ev, a));
    await as(b, () => repo.registerForEvent(ev, b));
    const code = async (m: string) =>
      (await service<{ c: string }>("select checkin_code as c from registrations where event_id = $1 and member_id = $2", [ev, m])).rows[0].c;
    const ca = await code(a);
    expect(ca).toMatch(/^[0-9a-f]{16}$/);
    expect(await as(DEMO_ADMIN_ID, () => repo.checkinPreview(ev, ca.toUpperCase()))).toEqual({ name: "Checkin Person", status: "registered", checked_in_at: null });
    expect(await as(a, () => repo.checkinPreview(ev, ca))).toBeNull();
    expect(await as(DEMO_ADMIN_ID, () => repo.checkin(ev, ` ${ca.toUpperCase()} `))).toEqual({ ok: true, already: false, name: "Checkin Person" });
    expect(await status(ev, a)).toBe("attended");
    expect(await as(DEMO_ADMIN_ID, () => repo.checkin(ev, ca))).toEqual({ ok: true, already: true, name: "Checkin Person" });
    expect(await as(DEMO_ADMIN_ID, () => repo.checkin(ev, "0000000000000000"))).toEqual({ ok: false, reason: "not_found" });
    const cb = await code(b);
    await as(b, () => repo.cancelRegistration(ev, b));
    expect(await as(DEMO_ADMIN_ID, () => repo.checkin(ev, cb))).toEqual({ ok: false, reason: "not_found" });
    await expect(as(a, () => repo.checkin(ev, ca))).rejects.toMatchObject({ code: "42501" });
  });
});

describe("online link (decision 5)", () => {
  it("returned for registered and attended members and admins; null for waitlisted, cancelled and unregistered members", async () => {
    const ev = await event({ capacity: 2, online: true });
    const [reg, att, wait, can, none] = [await makeMember(), await makeMember(), await makeMember(), await makeMember(), await makeMember()];
    await as(reg, () => repo.registerForEvent(ev, reg));
    await as(att, () => repo.registerForEvent(ev, att));
    await as(wait, () => repo.registerForEvent(ev, wait));
    await as(can, () => repo.registerForEvent(ev, can));
    await as(can, () => repo.cancelRegistration(ev, can));
    const code = (await service<{ c: string }>("select checkin_code as c from registrations where event_id = $1 and member_id = $2", [ev, att])).rows[0].c;
    await as(DEMO_ADMIN_ID, () => repo.checkin(ev, code));
    const url = async (m: string | null) => (await as(m, () => repo.getEvent(ev, m)))?.online_url ?? null;
    expect(await url(reg)).toBe("https://meet.example/x");
    expect(await url(att)).toBe("https://meet.example/x");
    expect(await url(DEMO_ADMIN_ID)).toBe("https://meet.example/x");
    for (const m of [wait, can, none, null]) expect(await url(m), String(m)).toBeNull();
    const listed = (await as(wait, () => repo.listEvents({ when: "upcoming", viewerId: wait }))).find((e) => e.id === ev);
    expect(listed).toMatchObject({ online_url: null, my_registration: { status: "waitlist" } });
    expect(listed?.cancellation_deadline_hours).toBe(12);
  });
});
