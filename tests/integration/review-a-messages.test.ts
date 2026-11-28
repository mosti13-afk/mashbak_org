import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});

import { closePools } from "@/server/db";
import { memberRecipient, notify } from "@/server/notify";
import { eventSnapshot, onEventSaved } from "@/server/notify/event-changes";
import { applyEventButton, attendanceStats, runEventFlow, setAutoFlow, stepCandidates } from "@/server/notify/event-wa";
import { sendEventReminders } from "@/server/notify/reminders";
import { as, makeMember, service } from "./helpers";

// Review 16 Nov 2026, package A (messages and events): BUG-02 (registering again starts fresh), BUG-05 and ADM-08 (a
// cancelled or moved event is told to its members once), MSG-03 (one reminder per member in an automatic-flow event),
// MSG-04 (the weekly email keeps its slot under the cap), MSG-09 (automatic thanks only with enough check-ins).
const H = 3_600_000;
const num = () => `+9725${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());
afterAll(closePools);

async function makeEvent(o: { startsIn: number; endsIn?: number; capacity?: number; auto?: boolean; online?: boolean }) {
  const s = new Date(Date.now() + o.startsIn);
  const e = new Date(Date.now() + (o.endsIn ?? o.startsIn + 2 * H));
  return (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status, capacity, auto_flow, is_online, online_url)
     values ('{"ar":"لقاء المراجعة","en":"Review meetup","he":"מפגש"}', '{"ar":"حيفا","en":"حيفا","he":"حيفا"}', $1, $2, 'published', $3, $4, $5, $6) returning id`,
    [s, e, o.capacity ?? null, o.auto ?? false, o.online ?? false, o.online ? "https://zoom.us/j/123" : null],
  )).rows[0].id;
}
async function seat(eventId: string, status = "registered", phone: string | null = null) {
  const member = await makeMember({ phone: phone ?? undefined, name: "رنا حداد" });
  const reg = (await service<{ id: string }>("insert into registrations (event_id, member_id, status) values ($1, $2, $3) returning id", [eventId, member, status])).rows[0].id;
  return { member, reg };
}
const notes = async (member: string, kind: string) =>
  (await service<{ title: Record<string, string>; body: Record<string, string>; link: string }>("select title, body, link from notifications where member_id = $1 and kind = $2", [member, kind])).rows;
const mails = async (member: string, template: string) =>
  (await service<{ subject: string; body: string }>("select subject, body from message_log where member_id = $1 and template = $2 and channel = 'email'", [member, template])).rows;

describe("BUG-02: registering again after a decline starts the registration fresh (migration 0032)", () => {
  it("clears the answer, is asked to confirm again, and is not counted as declined", async () => {
    const phone = num();
    const ev = await makeEvent({ startsIn: 70 * H, capacity: 10 });
    const member = await makeMember({ phone, name: "رنا حداد" });
    const reg1 = (await as<{ r: { result: string; created: boolean } }>(member, "select public.register_for_event($1) as r", [ev])).rows[0].r;
    expect(reg1).toMatchObject({ result: "registered", created: true });
    const regId = (await service<{ id: string }>("select id from registrations where event_id = $1 and member_id = $2", [ev, member])).rows[0].id;
    await service("insert into notify_once (key) values ($1), ($2)", [`ev:confirm:${regId}`, `ev:tomorrow:${regId}`]);
    expect(await applyEventButton({ action: "decline", registrationId: regId }, phone)).toBe("applied");
    await service("update registrations set feedback = 'ok', absence_reason = 'timing' where id = $1", [regId]);

    const again = (await as<{ r: { result: string; created: boolean } }>(member, "select public.register_for_event($1) as r", [ev])).rows[0].r;
    expect(again).toMatchObject({ result: "registered", created: true });
    const r = (await service<{ status: string; rsvp: string | null; rsvp_at: Date | null; rsvp_via: string | null; feedback: string | null; absence_reason: string | null }>(
      "select status::text as status, rsvp, rsvp_at, rsvp_via, feedback, absence_reason from registrations where id = $1", [regId])).rows[0];
    expect(r).toEqual({ status: "registered", rsvp: null, rsvp_at: null, rsvp_via: null, feedback: null, absence_reason: null });
    expect((await service("select 1 from notify_once where key = any($1::text[])", [[`ev:confirm:${regId}`, `ev:tomorrow:${regId}`]])).rowCount).toBe(0);
    expect((await stepCandidates(ev, "confirm")).map((c) => c.registration_id)).toContain(regId);
    expect(await attendanceStats(ev)).toMatchObject({ registered: 1, declined: 0, noAnswer: 1 });
  });

  it("a decline that stays declined is counted once", async () => {
    const phone = num();
    const ev = await makeEvent({ startsIn: 70 * H, capacity: 10 });
    const s = await seat(ev, "registered", phone);
    expect(await applyEventButton({ action: "decline", registrationId: s.reg }, phone)).toBe("applied");
    expect(await attendanceStats(ev)).toMatchObject({ registered: 0, declined: 1 });
  });
});

describe("BUG-05, ADM-08: a cancelled or moved event is told once to who holds or waits for a seat", () => {
  it("cancelled: registered and waitlisted members get event_cancelled by email and in the app; a cancelled seat does not; once", async () => {
    const ev = await makeEvent({ startsIn: 48 * H, capacity: 1 });
    const [a, w, gone] = [await seat(ev), await seat(ev, "waitlist"), await seat(ev, "cancelled")];
    const before = await eventSnapshot(ev);
    await service("update events set status = 'cancelled' where id = $1", [ev]);
    expect(await onEventSaved(before)).toEqual({ kind: "cancelled", queued: 2 });
    for (const m of [a.member, w.member]) {
      expect(await notes(m, "event_cancelled")).toHaveLength(1);
      expect(await mails(m, "event_cancelled")).toHaveLength(1);
    }
    expect((await notes(a.member, "event_cancelled"))[0].title.ar).toContain("لقاء المراجعة");
    expect(await notes(gone.member, "event_cancelled")).toEqual([]);
    // a second save of the cancelled event sends nothing
    expect((await onEventSaved(before)).queued).toBe(0);
    expect(await notes(a.member, "event_cancelled")).toHaveLength(1);
  });

  it("a new time: event_changed with the seat line for each; the admin may choose not to tell; a description change is silent", async () => {
    const ev = await makeEvent({ startsIn: 48 * H, capacity: 1, online: true });
    const [a, w] = [await seat(ev), await seat(ev, "waitlist")];
    let before = await eventSnapshot(ev);
    await service("update events set description = '{\"ar\":\"وصف جديد\"}' where id = $1", [ev]);
    expect(await onEventSaved(before)).toEqual({ kind: null, queued: 0 });

    before = await eventSnapshot(ev);
    await service("update events set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = $1", [ev]);
    expect(await onEventSaved(before, { tellChange: false })).toEqual({ kind: null, queued: 0 });
    expect(await onEventSaved(before)).toEqual({ kind: "changed", queued: 2 });
    const [na] = await notes(a.member, "event_changed");
    const [nw] = await notes(w.member, "event_changed");
    expect(na.body.ar).toContain("مقعدك ما زال محجوزًا");
    expect(na.body.ar).toContain("https://zoom.us/j/123"); // the join link, for a member who holds a seat (MSG-24)
    expect(nw.body.ar).toContain("قائمة الانتظار");
    expect(nw.body.ar).not.toContain("https://zoom.us/j/123");
    expect(na.link).toBe(`/app/events/${ev}`);
  });

  it("drafts and events that are over send nothing", async () => {
    const past = await makeEvent({ startsIn: -5 * H });
    await seat(past);
    const before = await eventSnapshot(past);
    await service("update events set status = 'cancelled' where id = $1", [past]);
    expect(await onEventSaved(before)).toEqual({ kind: null, queued: 0 });
  });
});

describe("MSG-03: the 24 h reminder of an automatic-flow event is not sent twice", () => {
  it("a member who gets the day-before WhatsApp for real gets the reminder in the app only; others keep the email", async () => {
    const waPhone = num();
    vi.stubEnv("WHATSAPP_TOKEN", "t");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "1");
    vi.stubEnv("SEND_ALLOWLIST", waPhone);
    const ev = await makeEvent({ startsIn: 23 * H, auto: true });
    const wa = await seat(ev, "registered", waPhone);
    const mail = await seat(ev, "registered"); // no phone
    await service("insert into notify_once (key) values ($1)", [`ev:tomorrow:${wa.reg}`]);
    const now = new Date();
    expect((await sendEventReminders(now)).sent).toBeGreaterThanOrEqual(2);
    expect(await notes(wa.member, "event_reminder")).toHaveLength(1);
    expect((await service("select 1 from message_log where member_id = $1 and template = 'event_reminder'", [wa.member])).rowCount).toBe(0);
    expect(await mails(mail.member, "event_reminder")).toHaveLength(1);
  });
});

describe("MSG-04: the weekly email keeps its own slot under the cap", () => {
  it("two reminders fill the shared slots; the weekly email still goes out; a third reminder stays in the app", async () => {
    const m = await makeMember();
    const to = (await memberRecipient(m))!;
    expect(await notify("request_waiting", to, { from: "Omar", fromId: m }, { defer: true })).toBe("queued");
    expect(await notify("request_no_answer", to, { from: "Lina", fromId: m }, { defer: true })).toBe("queued");
    expect(await notify("request_waiting", to, { from: "Sami", fromId: m }, { defer: true })).toBe("queued");
    expect(await mails(m, "request_waiting")).toHaveLength(1);
    expect(await notify("weekly_digest", to, { digest: "D" }, { defer: true })).toBe("queued");
    expect(await mails(m, "weekly_digest")).toHaveLength(1);
    expect((await service("select 1 from notifications where member_id = $1", [m])).rowCount).toBe(4);
  });
});

describe("MSG-09: the automatic thanks and 'we missed you' need enough check-ins", () => {
  it("one check-in out of five leaves both to the admin; two out of five sends them", async () => {
    const actor = await makeMember({ role: "admin" });
    const few = await makeEvent({ startsIn: -6 * H, endsIn: -4 * H });
    const enough = await makeEvent({ startsIn: -6 * H, endsIn: -4 * H });
    for (const ev of [few, enough]) await setAutoFlow(ev, true, actor);
    const fewSeats = await Promise.all([0, 1, 2, 3, 4].map(() => seat(few, "registered", num())));
    const enoughSeats = await Promise.all([0, 1, 2, 3, 4].map(() => seat(enough, "registered", num())));
    const checkIn = (regs: string[]) => service("update registrations set status = 'attended', checked_in_at = now() - interval '5 hours' where id = any($1::uuid[])", [regs]);
    await checkIn([fewSeats[0].reg]);
    await checkIn([enoughSeats[0].reg, enoughSeats[1].reg]);
    await runEventFlow();
    const sent = async (ev: string) => (await service("select 1 from message_log where batch like 'event:' || $1 || ':%'", [ev])).rowCount;
    expect(await sent(few)).toBe(0);
    expect(await sent(enough)).toBe(5);
    expect((await attendanceStats(few))!.fewCheckins).toBe(true);
    expect((await attendanceStats(enough))!.fewCheckins).toBe(false);
  });
});
