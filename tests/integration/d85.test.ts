import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closePools } from "@/server/db";
import { seal, unseal } from "@/server/calendar/google";
import { syncCalendars } from "@/server/calendar/sync";
import { makeMember, service } from "./helpers";

// PLAN D85: shared calendar invites. Seats taken and freed and event changes mark the event (database triggers); the
// outbox cron creates one Google Calendar event with the guest list hidden, adds and removes guests without resending
// the details, updates the details for everyone, and cancels the calendar event when the Mashbak event goes away.
// Outside production only SEND_ALLOWLIST addresses are invited. Google is a fake fetch here.
afterAll(closePools);

const H = 3_600_000;
interface Call { method: string; url: string; body: Record<string, unknown> | null }
let calls: Call[] = [];
let nextId = 0;

beforeEach(async () => {
  calls = [];
  vi.stubEnv("GCAL_CLIENT_ID", "1-test.apps.googleusercontent.com");
  vi.stubEnv("GCAL_CLIENT_SECRET", "test-secret-test-secret");
  vi.stubEnv("SESSION_SECRET", "x".repeat(40));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    if (url.startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "at", expires_in: 3600 });
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method: String(init.method), url, body });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    return Response.json({ id: init.method === "POST" ? `gcal${++nextId}` : url.split("/events/")[1]?.split("?")[0] });
  }));
  await service("delete from calendar_auth");
  await service("insert into calendar_auth (id, account, refresh_token_enc) values (1, 'mashbak@co-impact.org.il', $1)", [seal("refresh-token")]);
  // Only this test's events are synced
  await service("update events set gcal_dirty = false");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function makeEvent() {
  return (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status) values ('{"ar":"عشاء القادة"}', '{"ar":"حيفا"}', $1, $2, 'published') returning id`,
    [new Date(Date.now() + 48 * H), new Date(Date.now() + 50 * H)],
  )).rows[0].id;
}
async function seat(eventId: string, email: string) {
  const m = await makeMember({ email });
  return (await service<{ id: string }>("insert into registrations (event_id, member_id) values ($1, $2) returning id", [eventId, m])).rows[0].id;
}
const ev = async (id: string) => (await service<{ gcal_event_id: string | null; gcal_dirty: boolean }>("select gcal_event_id, gcal_dirty from events where id = $1", [id])).rows[0];
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

describe("shared calendar invites", () => {
  it("keeps the refresh token encrypted", () => {
    const s = seal("secret value");
    expect(s).not.toContain("secret");
    expect(unseal(s)).toBe("secret value");
    const [iv, tag, body] = s.split(".");
    expect(unseal([iv, tag, `${body[0] === "A" ? "B" : "A"}${body.slice(1)}`].join("."))).toBeNull(); // tampered
  });

  it("creates the event at the first seat, then changes guests only, then the details for everyone, then cancels it", async () => {
    const a = `cal-a-${uniq()}@mashbak.test`;
    const b = `cal-b-${uniq()}@mashbak.test`;
    vi.stubEnv("SEND_ALLOWLIST", `${a};${b}`);
    const id = await makeEvent();
    expect((await ev(id)).gcal_dirty).toBe(false);
    await seat(id, a);
    expect((await ev(id)).gcal_dirty).toBe(true); // the trigger marked it
    expect((await syncCalendars()).synced).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toContain("sendUpdates=all");
    expect(calls[0].body).toMatchObject({ summary: "عشاء القادة", location: "حيفا", guestsCanSeeOtherGuests: false, attendees: [{ email: a }] });
    const gid = (await ev(id)).gcal_event_id!;
    expect(gid).toMatch(/^gcal/);

    // A second seat: guests only, no details resent
    const rb = await seat(id, b);
    calls = [];
    await syncCalendars();
    expect(calls).toEqual([{ method: "PATCH", url: expect.stringContaining(`/events/${gid}?sendUpdates=all`), body: { attendees: [{ email: a }, { email: b }] } }]);

    // The time changes: details and guests
    await service("update events set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = $1", [id]);
    calls = [];
    await syncCalendars();
    expect(calls[0].method).toBe("PATCH");
    expect(calls[0].body).toHaveProperty("start");
    expect(calls[0].body).toHaveProperty("summary");

    // b cancels: removed (Google sends b the cancellation)
    await service("update registrations set status = 'cancelled' where id = $1", [rb]);
    calls = [];
    await syncCalendars();
    expect(calls[0].body).toEqual({ attendees: [{ email: a }] });

    // Unpublished: the calendar event is deleted
    await service("update events set status = 'draft' where id = $1", [id]);
    calls = [];
    await syncCalendars();
    expect(calls).toEqual([{ method: "DELETE", url: expect.stringContaining(`/events/${gid}`), body: null }]);
    expect((await ev(id)).gcal_event_id).toBeNull();
  });

  it("outside production invites only allow-listed addresses, and a deleted event is cancelled at Google", async () => {
    const ok = `cal-ok-${uniq()}@mashbak.test`;
    vi.stubEnv("SEND_ALLOWLIST", ok);
    const id = await makeEvent();
    await seat(id, `cal-no-${uniq()}@mashbak.test`);
    await syncCalendars();
    expect(calls).toHaveLength(0); // nobody on the list: no calendar event
    await seat(id, ok);
    await syncCalendars();
    expect(calls[0].body).toMatchObject({ attendees: [{ email: ok }] });
    const gid = (await ev(id)).gcal_event_id!;
    await service("delete from events where id = $1", [id]);
    calls = [];
    expect((await syncCalendars()).deleted).toBe(1);
    expect(calls).toEqual([{ method: "DELETE", url: expect.stringContaining(`/events/${gid}`), body: null }]);
  });

  it("does nothing while the account is not connected, and keeps the event marked", async () => {
    await service("delete from calendar_auth");
    const id = await makeEvent();
    await seat(id, `cal-x-${uniq()}@mashbak.test`);
    expect(await syncCalendars()).toEqual({ synced: 0, failed: 0, deleted: 0 });
    expect((await ev(id)).gcal_dirty).toBe(true);
    expect(calls).toHaveLength(0);
  });
});
