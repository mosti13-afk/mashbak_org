import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
// Graph is mocked: never real mail (D17).
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { memberRecipient, notify } from "@/server/notify";
import { sendMonthlyThanks } from "@/server/notify/hooks";
import { as, cleanupSince, dbNow, expectDenied, makeMember, service } from "./helpers";

// Mostafa, 13 Nov 2026 (migration 0012): closed groups, who attended an event, door helpers, one notification marked
// as read, the weekly cap on optional messages and the monthly note to members who helped.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const H = 3_600_000;
const D = 24 * H;
let start: Date;
let admin: string;

beforeAll(async () => {
  start = await dbNow();
  admin = await makeMember({ role: "admin" });
});
beforeEach(() => {
  viewer.mockReset();
  signIn(null);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(async () => {
  await cleanupSince(start);
  await closePools();
});

async function event(startsInHours: number, hours = 2) {
  const now = Date.now();
  return (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status) values ('{"ar":"باب","en":"Door test","he":"דלת"}', '{"en":"Haifa"}', $1, $2, 'published') returning id`,
    [new Date(now + startsInHours * H), new Date(now + (startsInHours + hours) * H)])).rows[0].id;
}
async function register(ev: string, status = "registered", name?: string) {
  const m = await makeMember({ name });
  const r = (await service<{ id: string; checkin_code: string }>(
    "insert into registrations (event_id, member_id, status) values ($1, $2, $3::registration_status) returning id, checkin_code", [ev, m, status])).rows[0];
  return { m, reg: r.id, code: r.checkin_code };
}

describe("closed groups", () => {
  it("a closed group is hidden from members who are not in it; only an admin adds and removes", async () => {
    const g = (await service<{ id: string; group_closed: boolean }>("select id, group_closed from programs where slug = 'accountnet-accounting-hub'")).rows[0];
    expect(g.group_closed).toBe(true);
    const email = `in-${Date.now()}@mashbak.test`;
    const [inside, outside] = [await makeMember({ email }), await makeMember()];

    signIn(outside);
    expect((await repo.listGroups(outside)).map((x) => x.id)).not.toContain(g.id);
    await expectDenied(as(outside, "insert into group_members (program_id, member_id) values ($1, $2)", [g.id, outside]));
    // a member cannot add themselves through the app either (the action swallows the refusal)
    await repo.setGroupMember(outside, g.id, true).catch(() => {});
    expect((await service("select 1 from group_members where program_id = $1 and member_id = $2", [g.id, outside])).rowCount).toBe(0);

    signIn(admin);
    expect(await repo.adminSetGroupMember(g.id, { email: "nobody@mashbak.test" }, true)).toBe("not_found");
    expect(await repo.adminSetGroupMember(g.id, { email: email.toUpperCase() }, true)).toBe("ok");
    expect((await repo.adminGroupMembers(g.id)).map((m) => m.id)).toContain(inside);

    // the member inside sees the group and its members; the one outside sees neither
    signIn(inside);
    expect((await repo.listGroups(inside)).find((x) => x.id === g.id)?.joined).toBe(true);
    expect((await repo.groupMembers(g.id)).map((m) => m.id)).toContain(inside);
    signIn(outside);
    expect(await repo.groupMembers(g.id)).toEqual([]);
    expect((await as(outside, "select 1 from group_members where program_id = $1", [g.id])).rowCount).toBe(0);

    // leaving a closed group is not a member's action
    await as(inside, "delete from group_members where program_id = $1 and member_id = $2", [g.id, inside]);
    expect((await service("select 1 from group_members where program_id = $1 and member_id = $2", [g.id, inside])).rowCount).toBe(1);
    signIn(admin);
    expect(await repo.adminSetGroupMember(g.id, { memberId: inside }, false)).toBe("ok");
    expect((await service("select 1 from group_members where program_id = $1 and member_id = $2", [g.id, inside])).rowCount).toBe(0);
  });

  it("an open group is joined and left with one tap, and everyone sees it", async () => {
    const g = (await service<{ id: string }>("select id from programs where slug = 'leadtech-high-tech-club'")).rows[0].id;
    await service("update programs set group_closed = false where id = $1", [g]);
    try {
      const m = await makeMember();
      signIn(m);
      expect((await repo.listGroups(m)).map((x) => x.id)).toContain(g);
      await repo.setGroupMember(m, g, true);
      expect((await repo.listGroups(m)).find((x) => x.id === g)?.joined).toBe(true);
      await repo.setGroupMember(m, g, false);
      expect((await repo.listGroups(m)).find((x) => x.id === g)?.joined).toBe(false);
    } finally {
      await service("update programs set group_closed = true where id = $1", [g]);
    }
  });
});

describe("who attended an event", () => {
  const came = async (who: string, ev: string) => (await as<{ id: string }>(who, "select public.event_attendees($1) as id", [ev])).rows.map((r) => r.id).sort();

  it("lists the others to a member who came: registered when nobody was checked in, else checked in only", async () => {
    const ev = await event(-5);
    const [a, b, c] = [await register(ev), await register(ev), await register(ev)];
    const [cancelled, outsider] = [await register(ev, "cancelled"), await makeMember()];
    expect(await came(a.m, ev)).toEqual([b.m, c.m].sort());
    expect(await came(outsider, ev)).toEqual([]);
    expect(await came(cancelled.m, ev)).toEqual([]);
    // once tickets were checked in, only checked-in members are listed, and only to checked-in members
    await service("update registrations set status = 'attended', checked_in_at = now() where id = any($1::uuid[])", [[a.reg, b.reg]]);
    expect(await came(a.m, ev)).toEqual([b.m]);
    expect(await came(c.m, ev)).toEqual([]);
    signIn(a.m);
    expect((await repo.eventAttendees(ev)).map((m) => m.id)).toEqual([b.m]);
  });

  it("nothing before the event ends, and nothing two weeks after it", async () => {
    const [soon, old] = [await event(1), await event(-15 * 24)];
    for (const ev of [soon, old]) {
      const [a] = [await register(ev), await register(ev)];
      expect(await came(a.m, ev)).toEqual([]);
    }
  });
});

describe("door helpers", () => {
  it("a helper checks tickets in for their event only, by code and by name, and sees names only", async () => {
    const [ev, other] = [await event(1), await event(1)];
    const email = `door-${Date.now()}@mashbak.test`;
    const [helper, stranger] = [await makeMember({ email }), await makeMember()];
    const [r1, r2, w] = [await register(ev, "registered", "Rana Door"), await register(ev, "registered", "Sami Door"), await register(ev, "waitlist")];
    const elsewhere = await register(other);

    // nobody but an admin stands at the door before a helper is named
    signIn(helper);
    expect(await repo.atDoor(ev)).toBe(false);
    expect(await repo.doorList(ev)).toEqual([]);
    expect(await repo.doorPreview(ev, r1.code)).toBeNull();
    await expectDenied(as(helper, "select public.checkin($1, $2)", [ev, r1.code]));
    await expectDenied(as(helper, "insert into event_helpers (event_id, member_id) values ($1, $2)", [ev, helper]));

    signIn(admin);
    expect(await repo.setEventHelper(ev, { email: "nobody@mashbak.test" }, true)).toBe("not_found");
    expect(await repo.setEventHelper(ev, { email }, true)).toBe("ok");
    expect((await repo.listEventHelpers(ev)).map((h) => h.id)).toEqual([helper]);

    signIn(helper);
    expect(await repo.atDoor(ev)).toBe(true);
    expect(await repo.atDoor(other)).toBe(false);
    const list = await repo.doorList(ev);
    expect(list.map((r) => r.name_en).sort()).toEqual(["Rana Door", "Sami Door"]); // the waitlist is not on the door list
    expect(Object.keys(list[0]).sort()).toEqual(["checked_in_at", "id", "name_ar", "name_en"]);
    expect(await repo.doorPreview(ev, r1.code)).toMatchObject({ name: "Rana Door", status: "registered", checked_in_at: null });

    expect(await repo.doorCheckin(ev, { code: r1.code })).toEqual({ ok: true, already: false, name: "Rana Door" });
    expect(await repo.doorCheckin(ev, { code: r1.code })).toEqual({ ok: true, already: true, name: "Rana Door" });
    expect(await repo.doorCheckin(ev, { reg: r2.reg })).toEqual({ ok: true, already: false, name: "Sami Door" });
    expect(await repo.doorCheckin(ev, { code: w.code })).toMatchObject({ ok: false, reason: "waitlist" });
    expect(await repo.doorCheckin(ev, { code: "0000000000000000" })).toEqual({ ok: false, reason: "not_found" });
    // a ticket of another event is not this door's ticket, and the other door is closed to this helper
    expect(await repo.doorCheckin(ev, { reg: elsewhere.reg })).toEqual({ ok: false, reason: "not_found" });
    await expect(repo.doorCheckin(other, { code: elsewhere.code })).rejects.toMatchObject({ code: "42501" });
    expect((await service("select 1 from registrations where event_id = $1 and status = 'attended'", [ev])).rowCount).toBe(2);
    // each check-in is in the audit log under the helper's name
    expect((await service("select 1 from audit_log where actor = $1 and action = 'event.checkin' and detail->>'event' = $2", [helper, ev])).rowCount).toBe(2);
    // the helper still reads no registrations and no profiles' emails through the tables
    expect((await as(helper, "select 1 from registrations where event_id = $1", [ev])).rowCount).toBe(0);

    signIn(stranger);
    expect(await repo.atDoor(ev)).toBe(false);
    expect((await as(stranger, "select 1 from event_helpers where event_id = $1", [ev])).rowCount).toBe(0);

    // the access ends a day after the event, and when the admin removes the helper
    await service("update events set starts_at = now() - interval '30 hours', ends_at = now() - interval '25 hours' where id = $1", [ev]);
    signIn(helper);
    expect(await repo.atDoor(ev)).toBe(false);
    await service("update events set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = $1", [ev]);
    expect(await repo.atDoor(ev)).toBe(true);
    signIn(admin);
    expect(await repo.setEventHelper(ev, { memberId: helper }, false)).toBe("ok");
    signIn(helper);
    expect(await repo.atDoor(ev)).toBe(false);
  });

  it("an admin still checks in by code and is audited once", async () => {
    const ev = await event(1);
    const r = await register(ev, "registered", "Admin Scan");
    signIn(admin);
    expect(await repo.checkin(ev, r.code)).toEqual({ ok: true, already: false, name: "Admin Scan" });
    expect((await service("select 1 from audit_log where actor = $1 and action = 'event.checkin' and detail->>'event' = $2", [admin, ev])).rowCount).toBe(1);
  });
});

describe("one notification marked as read", () => {
  it("opening a notification marks that one only and returns its link; another member's stays untouched", async () => {
    const [m, other] = [await makeMember(), await makeMember()];
    const add = async (who: string, link: string | null) =>
      (await service<{ id: string }>(`insert into notifications (member_id, kind, title, body, link) values ($1, 'broadcast', '{"en":"T"}', '{"en":"B"}', $2) returning id`, [who, link])).rows[0].id;
    const [n1, , theirs] = [await add(m, "/app/events"), await add(m, null), await add(other, "/app/jobs")];
    signIn(m);
    expect(await repo.unreadCount(m)).toBe(2);
    expect(await repo.markRead(n1)).toBe("/app/events");
    expect(await repo.unreadCount(m)).toBe(1);
    expect(await repo.markRead(theirs)).toBeNull();
    expect(await repo.markRead("not-an-id")).toBeNull();
    expect((await service("select 1 from notifications where id = $1 and read_at is null", [theirs])).rowCount).toBe(1);
  });
});

describe("weekly cap on optional messages", () => {
  const out = async (m: string, template?: string) =>
    (await service("select 1 from message_log where member_id = $1 and channel = 'email' and ($2::text is null or template = $2)", [m, template ?? null])).rowCount;
  const inApp = async (m: string) => (await service("select 1 from notifications where member_id = $1", [m])).rowCount;

  it("the fourth optional message of a week stays in the app; requests, answers and announcements always go out", async () => {
    const m = await makeMember();
    const to = (await memberRecipient(m))!;
    expect(await notify("weekly_digest", to, { digest: "D" }, { defer: true })).toBe("queued");
    expect(await notify("request_waiting", to, { from: "Omar", fromId: m }, { defer: true })).toBe("queued");
    expect(await notify("request_no_answer", to, { from: "Omar", fromId: m }, { defer: true })).toBe("queued");
    expect(await out(m)).toBe(3);
    // past the cap: written to the app, nothing sent
    expect(await notify("request_waiting", to, { from: "Lina", fromId: m }, { defer: true })).toBe("queued");
    expect(await notify("monthly_thanks", to, { month: "October", people: "2 members", lines: "Chats: 2" }, { defer: true })).toBe("queued");
    expect(await out(m)).toBe(3);
    expect(await inApp(m)).toBe(5);
    // never capped
    await notify("connection_request", to, { from: "Omar", message: "Hi", fromId: m }, { defer: true });
    await notify("connection_accepted", to, { from: "Omar", fromId: m }, { defer: true });
    await notify("broadcast", to, { title: "News", message: "For everyone" }, { defer: true });
    expect(await out(m)).toBe(6);
    // a week later the optional messages go out again
    await service("update message_log set created_at = created_at - interval '8 days' where member_id = $1", [m]);
    await notify("request_waiting", to, { from: "Sami", fromId: m }, { defer: true });
    expect(await out(m, "request_waiting")).toBe(2);
  });
});

describe("monthly note to members who helped", () => {
  it("goes once, in the first three days from 10:00, to members who helped in the month before, with what they did", async () => {
    const now = new Date(Date.UTC(2032, 2, 2, 9, 0, 0)); // 2 March 2032, 11:00 in Israel
    const feb = new Date(Date.UTC(2032, 1, 10, 12));
    const jan = new Date(Date.UTC(2032, 0, 10, 12));
    const [helper, lateHelper, a, b] = [await makeMember({ name: "Hana Helper" }), await makeMember(), await makeMember(), await makeMember()];
    await service("update profiles set locale = 'en' where id = $1", [helper]);
    // helper: two chats accepted in February (two members) and a reply to one of those members' posts
    await service("insert into connections (requester_id, recipient_id, message, status, responded_at, created_at) values ($1, $3, 'Hi', 'accepted', $4, $4), ($2, $3, 'Hi', 'accepted', $4, $4)", [a, b, helper, feb]);
    const ask = (await service<{ id: string }>("insert into asks (member_id, kind, title, created_at) values ($1, 'ask', 'Looking for advice', $2) returning id", [a, feb])).rows[0].id;
    await service("insert into ask_replies (ask_id, member_id, message, created_at) values ($1, $2, 'Happy to help', $3)", [ask, helper, feb]);
    // lateHelper helped in January only; a reply to your own post is not help
    await service("insert into connections (requester_id, recipient_id, message, status, responded_at, created_at) values ($1, $2, 'Hi', 'accepted', $3, $3)", [a, lateHelper, jan]);
    await service("insert into ask_replies (ask_id, member_id, message, created_at) values ($1, $2, 'Thanks all', $3)", [ask, a, feb]);

    const mail = async (m: string) =>
      (await service<{ subject: string; body: string }>("select subject, body from message_log where member_id = $1 and template = 'monthly_thanks' and channel = 'email'", [m])).rows;
    // not before 10:00, not after the third day
    expect(await sendMonthlyThanks(new Date(Date.UTC(2032, 2, 2, 5, 0, 0)))).toEqual({ sent: 0 });
    expect(await sendMonthlyThanks(new Date(Date.UTC(2032, 2, 5, 9, 0, 0)))).toEqual({ sent: 0 });
    expect(await mail(helper)).toHaveLength(0);

    expect((await sendMonthlyThanks(now)).sent).toBe(1);
    const [m] = await mail(helper);
    expect(m.subject).toBe("Hana, thank you for your help in February"); // the first name (review 16 Nov 2026, MSG-15)
    expect(m.body).toContain("reached 2 members");
    expect(m.body).toContain("Chats with members: 2");
    expect(m.body).toContain("Replies to community questions: 1");
    expect(m.body).not.toContain("Job referrals");
    for (const x of [lateHelper, a, b]) expect(await mail(x)).toHaveLength(0);
    // once per member and month
    expect(await sendMonthlyThanks(now)).toEqual({ sent: 0 });
    expect(await sendMonthlyThanks(new Date(now.getTime() + D))).toEqual({ sent: 0 });
    expect(await mail(helper)).toHaveLength(1);
  });
});
