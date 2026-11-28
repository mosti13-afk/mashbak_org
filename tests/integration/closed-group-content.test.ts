import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { groupTag } from "@/lib/groups";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { as, cleanupSince, dbNow, expectDenied, makeMember, service } from "./helpers";

// Mostafa, 13 Nov 2026 (migration 0014): the posts and events of a closed group are for its members only.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const H = 3_600_000;
let start: Date;
let admin: string, inside: string, outside: string;
let group: { id: string; title: Record<string, string>; slug: string };
let tag: string;
const made: { asks: string[]; events: string[] } = { asks: [], events: [] };

beforeAll(async () => {
  start = await dbNow();
  admin = await makeMember({ role: "admin" });
  [inside, outside] = [await makeMember(), await makeMember()];
  group = (await service<typeof group>("select id, title, slug from programs where slug = 'accountnet-accounting-hub'")).rows[0];
  tag = groupTag(group as never);
  await service("update programs set is_group = true, group_closed = true where id = $1", [group.id]);
  await service("insert into group_members (program_id, member_id) values ($1, $2) on conflict do nothing", [group.id, inside]);
});
beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(async () => {
  await service("delete from asks where id = any($1::uuid[])", [made.asks]);
  await service("delete from events where id = any($1::uuid[])", [made.events]);
  await service("delete from group_members where program_id = $1 and member_id = any($2::uuid[])", [group.id, [inside, outside]]);
  await cleanupSince(start);
  await closePools();
});

const ask = async (by: string, tags: string[], title = `closed ${Date.now()} ${Math.random()}`) => {
  const id = (await service<{ id: string }>("insert into asks (member_id, kind, title, tags) values ($1, 'ask', $2, $3) returning id", [by, title, tags])).rows[0].id;
  made.asks.push(id);
  return id;
};
const event = async (programId: string | null) => {
  const id = (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status, program_id) values ('{"ar":"لقاء المجموعة","en":"Group meetup"}', '{"en":"Haifa"}', $1, $2, 'published', $3) returning id`,
    [new Date(Date.now() + 48 * H), new Date(Date.now() + 50 * H), programId])).rows[0].id;
  made.events.push(id);
  return id;
};
const sees = async (who: string | null, table: "asks" | "events", id: string) => ((await as(who, `select 1 from ${table} where id = $1`, [id])).rowCount ?? 0) > 0;

describe("the tag rule is the same in SQL and in the app", () => {
  it("group_tag() gives groupTag() for every program", async () => {
    const rows = (await service<{ slug: string; title: Record<string, string>; tag: string }>("select slug, title, public.group_tag(title, slug) as tag from programs")).rows;
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) expect(r.tag, r.slug).toBe(groupTag(r as never));
  });
});

describe("posts of a closed group", () => {
  it("are read by the group's members, the author and admins, not by other members; the tag compares without case", async () => {
    const a = await ask(inside, [tag]);
    const upper = await ask(inside, [tag.toUpperCase(), "other"]);
    const open = await ask(inside, ["something else"]);
    expect(await sees(inside, "asks", a)).toBe(true);
    expect(await sees(admin, "asks", a)).toBe(true);
    expect(await sees(outside, "asks", a)).toBe(false);
    expect(await sees(outside, "asks", upper)).toBe(false);
    expect(await sees(outside, "asks", open)).toBe(true);

    signIn(outside);
    expect((await repo.listAsks({ viewerId: outside })).map((x) => x.id)).not.toContain(a);
    expect((await repo.listAsks({ viewerId: outside, tag })).length).toBe(0);
    signIn(inside);
    expect((await repo.listAsks({ viewerId: inside, tag })).map((x) => x.id)).toContain(a);
  });

  it("a member outside the group cannot post with its tag or reply to its posts; a member inside can", async () => {
    await expectDenied(as(outside, "insert into asks (member_id, kind, title, tags) values ($1, 'ask', 'x', $2)", [outside, [tag]]));
    await expectDenied(as(outside, "insert into asks (member_id, kind, title, tags) values ($1, 'ask', 'x', $2)", [outside, [tag.toLowerCase()]]));
    const mine = (await as<{ id: string }>(inside, "insert into asks (member_id, kind, title, tags) values ($1, 'offer', 'inside the group', $2) returning id", [inside, [tag]])).rows[0].id;
    made.asks.push(mine);
    await expectDenied(as(outside, "insert into ask_replies (ask_id, member_id, message) values ($1, $2, 'hello')", [mine, outside]));
    const other = await makeMember();
    await service("insert into group_members (program_id, member_id) values ($1, $2)", [group.id, other]);
    expect((await as(other, "insert into ask_replies (ask_id, member_id, message) values ($1, $2, 'hello')", [mine, other])).rowCount).toBe(1);
    await service("delete from group_members where program_id = $1 and member_id = $2", [group.id, other]);
  });

  it("once the group is opened, its posts are for every member again", async () => {
    const a = await ask(inside, [tag]);
    await service("update programs set group_closed = false where id = $1", [group.id]);
    try {
      expect(await sees(outside, "asks", a)).toBe(true);
    } finally {
      await service("update programs set group_closed = true where id = $1", [group.id]);
    }
    expect(await sees(outside, "asks", a)).toBe(false);
  });
});

describe("events of a closed group", () => {
  it("are read by the group's members and admins; not by other members, not by a signed-out visitor", async () => {
    const e = await event(group.id);
    const plain = await event(null);
    expect(await sees(inside, "events", e)).toBe(true);
    expect(await sees(admin, "events", e)).toBe(true);
    expect(await sees(outside, "events", e)).toBe(false);
    expect(await sees(null, "events", e)).toBe(false);
    expect(await sees(null, "events", plain)).toBe(true);

    signIn(outside);
    expect((await repo.listEvents({ when: "upcoming", viewerId: outside })).map((x) => x.id)).not.toContain(e);
    expect(await repo.getEvent(e, outside)).toBeNull();
    signIn(null);
    expect((await repo.listEvents({ when: "upcoming" })).map((x) => x.id)).not.toContain(e);
    signIn(inside);
    expect((await repo.listEvents({ when: "upcoming", viewerId: inside })).map((x) => x.id)).toContain(e);
  });

  it("a member outside the group cannot register, even with the event's address; a member inside can", async () => {
    const e = await event(group.id);
    signIn(outside);
    expect((await repo.registerForEvent(e, outside)).result).toBe("not_found");
    expect((await service("select 1 from registrations where event_id = $1 and member_id = $2", [e, outside])).rowCount).toBe(0);
    signIn(inside);
    expect((await repo.registerForEvent(e, inside)).result).toBe("registered");
  });

  it("a guest an admin registered, and a door helper, still read the event", async () => {
    const e = await event(group.id);
    const [guest, helper] = [await makeMember(), await makeMember()];
    await service("insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [e, guest]);
    await service("insert into event_helpers (event_id, member_id, added_by) values ($1, $2, $3)", [e, helper, admin]);
    expect(await sees(guest, "events", e)).toBe(true);
    expect(await sees(helper, "events", e)).toBe(true);
  });
});
