import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});

import { GET } from "@/app/api/cron/reminders/route";
import { closePools } from "@/server/db";
import { remindWaitingRequests } from "@/server/notify/hooks";
import { sendEventReminders, sendEventSurveys } from "@/server/notify/reminders";
import { makeMember, service } from "./helpers";

// Event reminders (CL-11, Q33 A, docs/plans/M3.md decision 7) with a fixed "now" far from the demo events: 24 h and
// 2 h windows, registered members only, claimed once (also under two concurrent runs), deferred email rows.
const H = 3_600_000;
let day = 0;
/** A fresh fixed "now" per test, one week apart, so tests never see each other's events. */
const freshNow = () => new Date(Date.UTC(2031, 0, 5 + 7 * day++, 8, 0, 0));

async function event(now: Date, inHours: number, o: { send24?: boolean; send2?: boolean; status?: string } = {}) {
  return (
    await service<{ id: string }>(
      `insert into events (title, location, starts_at, ends_at, status, send_24h_reminder, send_2h_reminder, capacity)
       values ('{"ar":"تذكير","en":"Reminder test","he":"תזכורת"}', '{"en":"Haifa"}', $1, $2, $3, $4, $5, 2) returning id`,
      [new Date(now.getTime() + inHours * H), new Date(now.getTime() + (inHours + 2) * H), o.status ?? "published", o.send24 ?? true, o.send2 ?? false],
    )
  ).rows[0].id;
}
async function register(ev: string, status: "registered" | "waitlist" | "cancelled") {
  const m = await makeMember();
  await service("insert into registrations (event_id, member_id, status) values ($1, $2, $3)", [ev, m, status]);
  return m;
}
const reminders = async (member: string) =>
  (await service<{ body: Record<string, string> }>("select body from notifications where member_id = $1 and kind = 'event_reminder'", [member])).rows;

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());
afterAll(closePools);

describe("sendEventReminders", () => {
  it("24 h: one reminder per registered member (none for the waitlist), enqueued only; a second run sends nothing", async () => {
    const now = freshNow();
    const ev = await event(now, 23);
    const [a, b, w] = [await register(ev, "registered"), await register(ev, "registered"), await register(ev, "waitlist")];
    expect(await sendEventReminders(now)).toEqual({ events: 1, sent: 2 });
    expect(await reminders(a)).toHaveLength(1);
    expect(await reminders(b)).toHaveLength(1);
    expect(await reminders(w)).toEqual([]);
    // vars are filled in the member's language (ar by default): event title and the "soon" word
    expect((await reminders(a))[0].body.ar).toMatch(/تذكير[\s\S]*غدًا/);
    const mail = (await service<{ status: string; template: string }>("select status, template from message_log where member_id = $1", [a])).rows;
    expect(mail).toEqual([{ status: "pending", template: "event_reminder" }]); // deferred: the cron flushes
    expect(await sendEventReminders(now)).toEqual({ events: 0, sent: 0 });
    expect(await sendEventReminders(new Date(now.getTime() + 30 * 60_000))).toEqual({ events: 0, sent: 0 });
  });

  it("2 h only when send_2h_reminder; the 'soon' word in the member's language", async () => {
    const now = freshNow();
    const off = await event(now, 2, { send2: false });
    const on = await event(now, 2, { send2: true });
    const mOff = await register(off, "registered");
    const mOn = await register(on, "registered");
    expect(await sendEventReminders(now)).toEqual({ events: 1, sent: 1 });
    expect(await reminders(mOff)).toEqual([]);
    expect((await reminders(mOn))[0].body.ar).toContain("بعد ساعتين");
  });

  it("an event created 2 h ahead gets the 2 h reminder only; 24 h stays unsent", async () => {
    const now = freshNow();
    const ev = await event(now, 2, { send24: true, send2: true });
    const m = await register(ev, "registered");
    expect(await sendEventReminders(now)).toEqual({ events: 1, sent: 1 });
    expect(await reminders(m)).toHaveLength(1);
    expect((await service("select reminded_24h_at, reminded_2h_at is not null as two from events where id = $1", [ev])).rows[0]).toEqual({ reminded_24h_at: null, two: true });
    expect(await sendEventReminders(new Date(now.getTime() + 15 * 60_000))).toEqual({ events: 0, sent: 0 });
  });

  it("24 h then 2 h for the same event, each once; nothing between 3 h and 2 h 15 min, nothing after the start", async () => {
    const now = freshNow();
    const ev = await event(now, 24, { send2: true });
    const m = await register(ev, "registered");
    expect((await sendEventReminders(now)).sent).toBe(1);
    expect((await sendEventReminders(new Date(now.getTime() + 21.5 * H))).sent).toBe(0); // 2.5 h before
    expect((await sendEventReminders(new Date(now.getTime() + 22 * H))).sent).toBe(1); // 2 h before
    expect((await sendEventReminders(new Date(now.getTime() + 25 * H))).sent).toBe(0);
    expect(await reminders(m)).toHaveLength(2);
  });

  it("drafts and cancelled events get nothing", async () => {
    const now = freshNow();
    const draft = await event(now, 20, { status: "draft" });
    const cancelled = await event(now, 20, { status: "cancelled" });
    const [a, b] = [await register(draft, "registered"), await register(cancelled, "registered")];
    expect(await sendEventReminders(now)).toEqual({ events: 0, sent: 0 });
    expect(await reminders(a)).toEqual([]);
    expect(await reminders(b)).toEqual([]);
  });

  it("two concurrent runs send each reminder once", async () => {
    const now = freshNow();
    const ev = await event(now, 22);
    const ms = [await register(ev, "registered"), await register(ev, "registered")];
    const [x, y] = await Promise.all([sendEventReminders(now), sendEventReminders(now)]);
    expect(x.sent + y.sent).toBe(2);
    expect(x.events + y.events).toBe(1);
    for (const m of ms) expect(await reminders(m)).toHaveLength(1);
  });
});

// The survey after each event (Mostafa, 13 Nov 2026; review 16 Nov 2026, MSG-02 and MSG-25): at 10:00 in Israel on the
// day after the end, within two days, to the members who held a seat, or only to those checked in when the door
// checked anyone in; never to the waitlist, a member who answered, or one the WhatsApp thanks already asked; claimed once
// (the answers themselves: event-survey.test.ts). freshNow() is 10:00 in Israel, so "now + 24 h" is the next morning.
describe("sendEventSurveys", () => {
  const surveys = async (member: string) =>
    (await service<{ body: Record<string, string> }>("select body from notifications where member_id = $1 and kind = 'event_survey'", [member])).rows;

  it("without check-ins: the members who held a seat get it, waitlist and members who answered do not; once only", async () => {
    const now = freshNow();
    const ev = await event(now, -4); // started 4 h ago, ended 2 h ago (08:00 in Israel)
    const [a, b, w] = [await register(ev, "registered"), await register(ev, "registered"), await register(ev, "waitlist")];
    const done = await register(ev, "registered");
    await service("insert into event_reviews (event_id, member_id, rating) values ($1, $2, 4)", [ev, done]);
    const next = new Date(now.getTime() + 24 * H);
    expect(await sendEventSurveys(next)).toEqual({ events: 1, sent: 2 });
    expect(await surveys(a)).toHaveLength(1);
    expect(await surveys(b)).toHaveLength(1);
    expect(await surveys(w)).toEqual([]);
    expect(await surveys(done)).toEqual([]);
    expect((await surveys(a))[0].body.ar).toContain("تذكير");
    expect(await sendEventSurveys(new Date(next.getTime() + 15 * 60_000))).toEqual({ events: 0, sent: 0 });
  });

  it("MSG-02: with check-ins, only who came is asked; a member the WhatsApp thanks asked is not asked again", async () => {
    const now = freshNow();
    const ev = await event(now, -4);
    const [stayed, came, cameWa] = [await register(ev, "registered"), await register(ev, "registered"), await register(ev, "registered")];
    await service("update registrations set status = 'attended', checked_in_at = $3 where event_id = $1 and member_id = any($2::uuid[])", [ev, [came, cameWa], new Date(now.getTime() - 3 * H)]);
    await service(
      `insert into message_log (channel, provider, template, recipient, member_id, status, batch, locale)
       values ('whatsapp', 'meta', 'wa_event', '+972500000123', $1, 'sent', $2, 'ar')`, [cameWa, `event:${ev}:thanks`]);
    expect(await sendEventSurveys(new Date(now.getTime() + 24 * H))).toEqual({ events: 1, sent: 1 });
    expect(await surveys(came)).toHaveLength(1);
    expect(await surveys(stayed)).toEqual([]);
    expect(await surveys(cameWa)).toEqual([]);
  });

  it("MSG-25: not on the evening it ended, not before 10:00 the next day, not after two days", async () => {
    const now = freshNow();
    const ev = await event(now, -4); // ended 08:00 in Israel today
    const old = await event(now, -60);
    await register(ev, "registered");
    await register(old, "registered");
    expect(await sendEventSurveys(now)).toEqual({ events: 0, sent: 0 }); // the same day
    expect(await sendEventSurveys(new Date(now.getTime() + 23 * H))).toEqual({ events: 0, sent: 0 }); // 09:00 the next day
    expect(await sendEventSurveys(new Date(now.getTime() + 24 * H))).toEqual({ events: 1, sent: 1 });
  });
});

describe("remindWaitingRequests (member experience review, 13 Nov 2026)", () => {
  const D = 24 * H;
  const chat = async (now: Date, daysAgo: number, status = "pending") => {
    const [from, to] = [await makeMember(), await makeMember()];
    const id = (await service<{ id: string }>(
      "insert into connections (requester_id, recipient_id, message, status, created_at) values ($1, $2, 'Could we talk for 20 minutes?', $3::connection_status, $4) returning id",
      [from, to, status, new Date(now.getTime() - daysAgo * D)])).rows[0].id;
    return { id, to, from };
  };
  const reminded = async (to: string) =>
    (await service("select 1 from message_log where member_id = $1 and template = 'request_waiting' and channel = 'email'", [to])).rowCount;

  it("a chat request that waited three days gets one reminder; a younger, an answered and a ten-day-old one get none", async () => {
    const now = freshNow();
    const [due, young, answered, old] = [await chat(now, 4), await chat(now, 2), await chat(now, 5, "accepted"), await chat(now, 11)];
    expect((await remindWaitingRequests(now)).sent).toBeGreaterThanOrEqual(1);
    expect(await reminded(due.to)).toBe(1);
    for (const x of [young, answered, old]) expect(await reminded(x.to)).toBe(0);
    // once per request
    await remindWaitingRequests(now);
    await remindWaitingRequests(new Date(now.getTime() + D));
    expect(await reminded(due.to)).toBe(1);
    // the younger one gets its reminder when it turns three days old
    await remindWaitingRequests(new Date(now.getTime() + 2 * D));
    expect(await reminded(young.to)).toBe(1);
    // after a week the member who asked hears about it once
    const told = async () => (await service("select 1 from message_log where member_id = $1 and template = 'request_no_answer' and channel = 'email'", [due.from])).rowCount;
    expect(await told()).toBe(0);
    await remindWaitingRequests(new Date(now.getTime() + 4 * D));
    await remindWaitingRequests(new Date(now.getTime() + 5 * D));
    expect(await told()).toBe(1);
  });
});

describe("GET /api/cron/reminders", () => {
  const call = (auth?: string) => GET(new Request("http://localhost:3000/api/cron/reminders", { headers: auth ? { authorization: auth } : {} }));

  it("answers 401 without a bearer, with a wrong one, and when no secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "cron-test-secret");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
  });

  it("runs with the right bearer and answers the counts, uncached", async () => {
    vi.stubEnv("CRON_SECRET", "cron-test-secret");
    const res = await call("Bearer cron-test-secret");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ events: expect.any(Number), sent: expect.any(Number), surveys: { events: expect.any(Number), sent: expect.any(Number) }, waiting: { sent: expect.any(Number), told: expect.any(Number) }, thanks: { sent: expect.any(Number) }, rejections: { sent: expect.any(Number) }, flow: { events: expect.any(Number), queued: expect.any(Number) } });
  });
});
