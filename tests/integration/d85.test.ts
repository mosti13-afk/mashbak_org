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
let calls: Call[] = []; // changes sent to Google
interface Stored { etag: string; status: string; attendees: { email: string; responseStatus: string }[] }
let google: Record<string, Stored> = {}; // the events as Google holds them
let beforePatch: (() => void) | null = null;
let nextId = 0;

beforeEach(async () => {
  calls = [];
  google = {};
  beforePatch = null;
  vi.stubEnv("GCAL_CLIENT_ID", "1-test.apps.googleusercontent.com");
  vi.stubEnv("GCAL_CLIENT_SECRET", "test-secret-test-secret");
  vi.stubEnv("SESSION_SECRET", "x".repeat(40));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    if (url.startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "at", expires_in: 3600 });
    const body = init.body ? JSON.parse(String(init.body)) : null;
    const id = init.method === "POST" ? `gcal${++nextId}` : url.split("/events/")[1].split("?")[0];
    if (init.method === "GET") return google[id] ? Response.json({ id, ...google[id] }) : Response.json({}, { status: 404 });
    if (init.method === "PATCH") {
      beforePatch?.();
      if ((init.headers as Record<string, string>)["if-match"] !== google[id].etag) return Response.json({}, { status: 412 });
    }
    calls.push({ method: String(init.method), url, body });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    // Like Google: a list replaces the old one, and a guest sent without an answer has not answered
    const attendees = body.attendees?.map((a: { email: string }) => ({ responseStatus: "needsAction", ...a })) ?? google[id]?.attendees;
    google[id] = { etag: `"${calls.length}-${Math.random()}"`, status: "confirmed", attendees };
    return Response.json({ id });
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
    expect(calls).toEqual([{ method: "PATCH", url: expect.stringContaining(`/events/${gid}?sendUpdates=all`), body: { attendees: [{ email: a, responseStatus: "needsAction" }, { email: b }] } }]);

    // The time changes: details and guests
    await service("update events set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = $1", [id]);
    calls = [];
    await syncCalendars();
    expect(calls[0].method).toBe("PATCH");
    expect(calls[0].body).toHaveProperty("start");
    expect(calls[0].body).toHaveProperty("summary");
    expect(calls[0].body).not.toHaveProperty("attendees"); // same guests: their answers are not touched

    // b cancels: removed (Google sends b the cancellation)
    await service("update registrations set status = 'cancelled' where id = $1", [rb]);
    calls = [];
    await syncCalendars();
    expect(calls[0].body).toEqual({ attendees: [{ email: a, responseStatus: "needsAction" }] });

    // Unpublished: the calendar event is deleted
    await service("update events set status = 'draft' where id = $1", [id]);
    calls = [];
    await syncCalendars();
    expect(calls).toEqual([{ method: "DELETE", url: expect.stringContaining(`/events/${gid}`), body: null }]);
    expect((await ev(id)).gcal_event_id).toBeNull();
  });

  it("keeps each guest's answer when others join or leave, and sends nothing when the guests are the same", async () => {
    const [a, b, c] = ["a", "b", "c"].map((n) => `cal-${n}-${uniq()}@mashbak.test`);
    vi.stubEnv("SEND_ALLOWLIST", [a, b, c].join(";"));
    const id = await makeEvent();
    const ra = await seat(id, a);
    await seat(id, b);
    await syncCalendars();
    const gid = (await ev(id)).gcal_event_id!;
    const answer = (email: string, responseStatus: string) => {
      google[gid].attendees.find((x) => x.email === email)!.responseStatus = responseStatus;
      google[gid].etag = `"answer-${Math.random()}"`;
    };
    const answers = () => Object.fromEntries(google[gid].attendees.map((x) => [x.email, x.responseStatus]));
    answer(a, "accepted");

    // c joins; b answers between the read and the change
    const rc = await seat(id, c);
    beforePatch = () => { beforePatch = null; answer(b, "tentative"); };
    expect(await syncCalendars()).toMatchObject({ synced: 1, failed: 0 });
    expect(answers()).toEqual({ [a]: "accepted", [b]: "tentative", [c]: "needsAction" });

    // A check-in marks the event but changes no guest
    await service("update registrations set status = 'attended' where id = $1", [ra]);
    calls = [];
    expect((await syncCalendars()).synced).toBe(1);
    expect(calls).toHaveLength(0);

    await service("update registrations set status = 'cancelled' where id = $1", [rc]);
    await syncCalendars();
    expect(answers()).toEqual({ [a]: "accepted", [b]: "tentative" });

    // Deleted at Google by hand: a new calendar event on the following run
    google[gid].status = "cancelled";
    await service("update events set gcal_dirty = true where id = $1", [id]);
    expect((await syncCalendars()).failed).toBe(1);
    expect((await syncCalendars()).synced).toBe(1);
    expect((await ev(id)).gcal_event_id).not.toBe(gid);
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
