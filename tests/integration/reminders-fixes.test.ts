import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});
// prepareNotification wrapped so a test can make one recipient fail inside the claim transaction.
vi.mock("@/server/notify/index", async (orig) => {
  const real = await orig<typeof import("@/server/notify/index")>();
  return { ...real, prepareNotification: vi.fn(real.prepareNotification) };
});

import { closePools } from "@/server/db";
import { memberRecipient, prepareNotification } from "@/server/notify/index";
import { sendEventReminders } from "@/server/notify/reminders";
import { makeMember, service } from "./helpers";

// Review R4: reminders are at least once per event (the claim rolls back when enqueuing fails), one failing event does
// not stop the others, and suspended members get no reminders (or any member message).
const H = 3_600_000;
let day = 0;
/** Far from every other test file's events (reminders.test.ts uses 2031). */
const freshNow = () => new Date(Date.UTC(2033, 0, 5 + 7 * day++, 8, 0, 0));
const prep = vi.mocked(prepareNotification);

async function event(now: Date, inHours: number) {
  return (
    await service<{ id: string }>(
      `insert into events (title, starts_at, ends_at, status, send_24h_reminder, capacity)
       values ('{"en":"R4 test"}', $1, $2, 'published', true, 5) returning id`,
      [new Date(now.getTime() + inHours * H), new Date(now.getTime() + (inHours + 2) * H)],
    )
  ).rows[0].id;
}
async function register(ev: string, o: { status?: "active" | "suspended" } = {}) {
  const m = await makeMember({ status: o.status ?? "active" });
  await service("insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [ev, m]);
  return m;
}
const count = async (m: string) =>
  (await service<{ n: number }>("select count(*)::int as n from notifications where member_id = $1 and kind = 'event_reminder'", [m])).rows[0].n;
const reminded = async (ev: string) => (await service<{ t: Date | null }>("select reminded_24h_at as t from events where id = $1", [ev])).rows[0].t;

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(closePools);

describe("reminders (R4)", () => {
  it("a failure while enqueuing rolls the claim back (retried next run) and the next event is still sent", async () => {
    const now = freshNow();
    const first = await event(now, 20);
    const second = await event(now, 21);
    const [a1, a2] = [await register(first), await register(first)];
    const b = await register(second);
    prep.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    expect(await sendEventReminders(now)).toEqual({ events: 1, sent: 1 });
    expect(await reminded(first)).toBeNull();
    expect([await count(a1), await count(a2)]).toEqual([0, 0]); // nothing half-written
    expect(await count(b)).toBe(1);
    expect(await reminded(second)).not.toBeNull();
    expect(await sendEventReminders(now)).toEqual({ events: 1, sent: 2 });
    expect([await count(a1), await count(a2), await count(b)]).toEqual([1, 1, 1]);
  });

  it("suspended members get no reminder; memberRecipient is null for suspended and pending members", async () => {
    const now = freshNow();
    const ev = await event(now, 20);
    const ok = await register(ev);
    const off = await register(ev, { status: "suspended" });
    expect(await sendEventReminders(now)).toEqual({ events: 1, sent: 1 });
    expect([await count(ok), await count(off)]).toEqual([1, 0]);
    expect(await memberRecipient(off)).toBeNull();
    expect(await memberRecipient(await makeMember({ status: "pending" }))).toBeNull();
    expect(await memberRecipient(ok)).toMatchObject({ memberId: ok });
  });
});
