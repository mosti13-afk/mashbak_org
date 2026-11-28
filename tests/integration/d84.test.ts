import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { applyEventButton, attendanceStats, enqueueEventStep, runEventFlow, setAutoFlow } from "@/server/notify/event-wa";
import { buttonPayload } from "@/server/notify/event-wa-rules";
import { __setDriversForTest } from "@/server/notify/providers/select";
import { handleMetaWebhook } from "@/server/notify/webhook";
import { makeMember, service } from "./helpers";

// PLAN D84: event WhatsApp messages with buttons. One message per step and registration, with the buttons that carry
// the registration; the answer from the webhook confirms or declines (a decline frees the seat for the waitlist), keeps
// feedback and reasons, only from the member's own phone; the stats and the automatic flow.
afterAll(closePools);
afterEach(() => __setDriversForTest());

const num = () => `9725${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
const H = 3_600_000;

async function makeEvent(o: { startsIn: number; capacity?: number; auto?: boolean; endsIn?: number }) {
  const s = new Date(Date.now() + o.startsIn);
  const e = new Date(Date.now() + (o.endsIn ?? o.startsIn + 2 * H));
  return (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status, capacity, auto_flow) values ('{"ar":"لقاء الحضور","en":"Attendance"}', '{"ar":"حيفا"}', $1, $2, 'published', $3, $4) returning id`,
    [s, e, o.capacity ?? null, o.auto ?? false],
  )).rows[0].id;
}
async function register(eventId: string, status = "registered", phone = `+${num()}`) {
  const member = await makeMember({ phone, name: "رنا حداد" });
  const reg = (await service<{ id: string }>("insert into registrations (event_id, member_id, status) values ($1, $2, $3) returning id", [eventId, member, status])).rows[0].id;
  return { member, reg, phone };
}
const reg = async (id: string) => (await service<{ status: string; rsvp: string | null; rsvp_via: string | null; feedback: string | null; absence_reason: string | null }>(
  "select status::text as status, rsvp, rsvp_via, feedback, absence_reason from registrations where id = $1", [id])).rows[0];

describe("event WhatsApp messages", () => {
  it("queues one message per registration with the event, the cover or share image and the buttons; never twice", async () => {
    const ev = await makeEvent({ startsIn: 70 * H });
    const a = await register(ev);
    const b = await register(ev);
    await service("update registrations set rsvp = 'confirmed' where id = $1", [b.reg]); // already answered: not asked again
    const first = await enqueueEventStep(ev, "confirm", null);
    expect(first.queued + first.simulated).toBe(1);
    expect((await enqueueEventStep(ev, "confirm", null)).simulated).toBe(0);
    const [row] = (await service<{ template: string; recipient: string; batch: string; payload: { name: string; lang: string; params: string[]; image: string; buttons: string[] } }>(
      "select template, recipient, batch, payload from message_log where batch = $1", [`event:${ev}:confirm`])).rows;
    expect(row).toMatchObject({ template: "wa_event", recipient: a.phone, batch: `event:${ev}:confirm` });
    expect(row.payload).toMatchObject({ name: "mashbak_event_confirm", lang: "ar", buttons: [buttonPayload("confirm", a.reg), buttonPayload("decline", a.reg)] });
    expect(row.payload.params).toHaveLength(4);
    expect(row.payload.params[0]).toBe("رنا");
    expect(row.payload.params[1]).toBe("لقاء الحضور");
    expect(row.payload.image).toMatch(/\/og\/ar\.png$/);
  });

  it("a confirm button from the member's phone confirms; from another phone nothing changes", async () => {
    const ev = await makeEvent({ startsIn: 30 * H });
    const a = await register(ev);
    expect(await applyEventButton({ action: "confirm", registrationId: a.reg }, `+${num()}`)).toBe("wrong_phone");
    expect((await reg(a.reg)).rsvp).toBeNull();
    const from = a.phone.slice(1);
    const out = await handleMetaWebhook({
      object: "whatsapp_business_account",
      entry: [{ id: "W", changes: [{ field: "messages", value: { messages: [
        { from, id: `wamid.${randomUUID()}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "button", button: { text: "تأكيد الحضور", payload: buttonPayload("confirm", a.reg) } },
      ] } }] }],
    });
    expect(out).toMatchObject({ inbox: 1, answers: 1 });
    expect(await reg(a.reg)).toMatchObject({ status: "registered", rsvp: "confirmed", rsvp_via: "whatsapp" });
    // The short answer is kept in the conversation (simulated here)
    const ack = (await service<{ body: string; status: string }>("select body, status from wa_messages where phone = $1 and direction = 'out'", [a.phone])).rows;
    expect(ack).toEqual([{ body: expect.stringContaining("شكرًا"), status: "simulated" }]);
  });

  it("a decline cancels and gives the seat to the first on the waitlist; an accept books a waitlisted seat", async () => {
    const ev = await makeEvent({ startsIn: 30 * H, capacity: 1 });
    const a = await register(ev);
    const w = await register(ev, "waitlist");
    const w2 = await register(ev, "waitlist");
    expect(await applyEventButton({ action: "decline", registrationId: a.reg }, a.phone)).toBe("applied");
    expect(await reg(a.reg)).toMatchObject({ status: "cancelled", rsvp: "declined" });
    expect((await reg(w.reg)).status).toBe("registered");
    // The admin offers one more seat past the capacity; the second waiting member accepts
    expect(await applyEventButton({ action: "accept", registrationId: w2.reg }, w2.phone)).toBe("applied");
    expect(await reg(w2.reg)).toMatchObject({ status: "registered", rsvp: "confirmed" });
    // A cancelled registration cannot be confirmed again by an old button
    expect(await applyEventButton({ action: "confirm", registrationId: a.reg }, a.phone)).toBe("closed");
  });

  it("keeps feedback and reasons after the event and counts them in the stats", async () => {
    const ev = await makeEvent({ startsIn: -5 * H, endsIn: -3 * H, capacity: 10 });
    const came = await register(ev);
    const missed = await register(ev);
    await service("update registrations set status = 'attended', checked_in_at = now() - interval '4 hours' where id = $1", [came.reg]);
    expect(await applyEventButton({ action: "great", registrationId: came.reg }, came.phone)).toBe("applied");
    expect(await applyEventButton({ action: "timing", registrationId: missed.reg }, missed.phone)).toBe("applied");
    // Coming is not answered after the start
    expect(await applyEventButton({ action: "confirm", registrationId: missed.reg }, missed.phone)).toBe("closed");
    const s = (await attendanceStats(ev))!;
    expect(s).toMatchObject({ registered: 2, came: 1, showRate: 0.5, ended: true, feedback: { great: 1 }, absence: { timing: 1 } });
    expect(s.pending.thanks).toBe(1);
    expect(s.pending.missed).toBe(1);
  });

  it("the automatic flow sends only for events with it on, in the right window", async () => {
    const off = await makeEvent({ startsIn: 66 * H });
    const on = await makeEvent({ startsIn: 66 * H });
    const actor = await makeMember({ role: "admin" });
    await setAutoFlow(on, true, actor);
    const x = await register(off);
    const y = await register(on);
    await runEventFlow();
    const sent = (await service<{ recipient: string }>("select recipient from message_log where template = 'wa_event' and recipient in ($1, $2)", [x.phone, y.phone])).rows;
    expect(sent).toEqual([{ recipient: y.phone }]);
    expect((await attendanceStats(on))!.autoFlow).toBe(true);
  });
});
