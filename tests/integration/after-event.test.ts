import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { pickAfterEvent } from "@/lib/after-event";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// Home's "you met people at <event>?" card (28 Nov 2026): the repo gives the events of the last 8 days the viewer came
// to, with the others who came as event_attendees (D50, migration 0012) decides, and the viewer's connection with each.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const H = 3_600_000;
let start: Date;

beforeAll(async () => { start = await dbNow(); });
beforeEach(() => { viewer.mockReset(); signIn(null); });
afterAll(async () => {
  await cleanupSince(start);
  await closePools();
});

async function event(endedHoursAgo: number) {
  const now = Date.now();
  return (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status) values ('{"ar":"فعالية الاختبار","en":"Met test","he":"מבחן"}', '{"en":"Haifa"}', $1, $2, 'published') returning id`,
    [new Date(now - (endedHoursAgo + 2) * H), new Date(now - endedHoursAgo * H)])).rows[0].id;
}
async function register(ev: string, m?: string, status = "registered") {
  const id = m ?? (await makeMember());
  const r = (await service<{ id: string }>("insert into registrations (event_id, member_id, status) values ($1, $2, $3::registration_status) returning id", [ev, id, status])).rows[0];
  return { m: id, reg: r.id };
}

describe("afterEventCandidates", () => {
  it("lists the others who came with the viewer's connection to each, and nothing to someone who did not come", async () => {
    const ev = await event(30);
    const [me, b, c] = [await register(ev), await register(ev), await register(ev)];
    const outsider = await makeMember();
    await service("insert into connections (requester_id, recipient_id, message, status) values ($1, $2, 'hi', 'accepted')", [me.m, b.m]);

    signIn(me.m);
    const got = (await repo.afterEventCandidates(me.m)).find((x) => x.event.id === ev);
    expect(got?.event.title.en).toBe("Met test");
    expect(got?.people.map((p) => p.id).sort()).toEqual([b.m, c.m].sort());
    expect(got?.people.find((p) => p.id === b.m)?.connection?.status).toBe("accepted");
    // no private fields of the others (member_profiles only) and never a phone
    for (const p of got?.people ?? []) {
      expect(p.phone).toBeNull();
      expect(p).not.toHaveProperty("email");
    }
    // the card keeps only the one not yet reached
    expect(pickAfterEvent(got ? [got] : [])?.people.map((p) => p.id)).toEqual([c.m]);

    signIn(outsider);
    expect((await repo.afterEventCandidates(outsider)).find((x) => x.event.id === ev)).toBeUndefined();
  });

  it("follows check-in: once tickets were checked in, a member who registered but did not come sees nobody", async () => {
    const ev = await event(30);
    const [a, b, noShow] = [await register(ev), await register(ev), await register(ev)];
    await service("update registrations set status = 'attended', checked_in_at = now() where id = any($1::uuid[])", [[a.reg, b.reg]]);
    signIn(noShow.m);
    const got = (await repo.afterEventCandidates(noShow.m)).find((x) => x.event.id === ev);
    expect(got?.people ?? []).toEqual([]);
    signIn(a.m);
    expect((await repo.afterEventCandidates(a.m)).find((x) => x.event.id === ev)?.people.map((p) => p.id)).toEqual([b.m]);
  });

  it("leaves out events that have not ended and events older than 8 days", async () => {
    const [future, old] = [await event(-3), await event(9 * 24)];
    const me = await makeMember();
    for (const ev of [future, old]) { await register(ev, me); await register(ev); }
    signIn(me);
    const ids = (await repo.afterEventCandidates(me)).map((x) => x.event.id);
    expect(ids).not.toContain(future);
    expect(ids).not.toContain(old);
  });
});
