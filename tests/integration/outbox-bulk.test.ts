import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Graph is mocked (never real mail, D17): emailMode says real for every recipient except "sim-" ones.
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(), graphSend: vi.fn(), graphSendMime: vi.fn() };
});

import { closePools } from "@/server/db";
import { sendBulk } from "@/server/notify/bulk";
import { emailMode, graphSend, graphSendMime } from "@/server/notify/email";
import { retryDue } from "@/server/notify/outbox";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// Bulk lane of the outbox (docs/plans/M4.md decision 12, D17): at most perMinute real Graph sends a minute minus the
// real sends of the last 60 s, oldest first, simulated rows free, a 429 stops the run without counting the attempt,
// and the lease keeps two runs from doubling the budget.
const mode = vi.mocked(emailMode);
const send = vi.mocked(graphSend);
const mime = vi.mocked(graphSendMime);

// Bulk rows belong to an active member (sendBulk skips rows whose member is gone or opted out, review D3).
async function bulkRows(n: number, prefix = "real", ageSec = 600) {
  const batch = `broadcast:${randomUUID()}`;
  const member = await makeMember();
  for (let i = 0; i < n; i++) {
    await service(
      `insert into message_log (channel, template, recipient, member_id, status, subject, body, html, locale, batch, created_at)
       values ('email', 'broadcast', $1, $4, 'pending', 'S', 'T', '<p>T</p>', 'en', $2, now() - make_interval(secs => $3))`,
      [`${prefix}-${i}-${randomUUID().slice(0, 6)}@mashbak.test`, batch, ageSec - i, member],
    );
  }
  return batch;
}
const stateOf = async (batch: string) =>
  (await service<{ status: string; attempts: number; next_attempt_at: Date | null; provider: string | null }>(
    "select status, attempts, next_attempt_at, provider from message_log where batch = $1 order by created_at", [batch],
  )).rows;
const count = (rows: { status: string }[], status: string) => rows.filter((r) => r.status === status).length;

beforeEach(async () => {
  mode.mockReset();
  mode.mockImplementation((to: string) => (to.startsWith("sim-") ? "simulated" : "real"));
  send.mockReset();
  send.mockResolvedValue({ status: "sent" });
  mime.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await service("update message_log set status = 'skipped' where status = 'pending'");
  await service("update message_log set sent_at = now() - interval '5 minutes' where provider = 'graph' and sent_at > now() - interval '60 seconds'");
  await service("delete from cron_leases where name = 'outbox-bulk'");
});
let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
afterAll(async () => {
  await cleanupSince(started);
  await service("delete from message_log where recipient like 'inline-%'");
  await closePools();
});

describe("sendBulk (decision 12)", () => {
  it("30 pending rows with perMinute 25: 25 sent in the first run, oldest first; the rest wait", async () => {
    const batch = await bulkRows(30);
    expect(await sendBulk({ perMinute: 25, budgetMs: 30_000 })).toEqual({ sent: 25, failed: 0, throttled: false });
    const rows = await stateOf(batch);
    expect(count(rows, "sent")).toBe(25);
    expect(rows.slice(0, 25).every((r) => r.status === "sent" && r.attempts === 1 && r.provider === "graph")).toBe(true);
    expect(rows.slice(25).every((r) => r.status === "pending" && r.attempts === 0)).toBe(true);
    expect(send).toHaveBeenCalledTimes(25);
    // the next minute's run has no headroom left until those sends age out
    expect(await sendBulk({ perMinute: 25 })).toEqual({ sent: 0, failed: 0, throttled: false });
  });

  it("with 10 real sends already logged in the last 60 s only 15 go", async () => {
    for (let i = 0; i < 10; i++) {
      await service("insert into message_log (channel, template, recipient, status, provider, sent_at) values ('email', 'login_code', $1, 'sent', 'graph', now() - interval '20 seconds')", [`inline-${i}@mashbak.test`]);
    }
    const batch = await bulkRows(20);
    expect(await sendBulk({ perMinute: 25 })).toMatchObject({ sent: 15 });
    expect(count(await stateOf(batch), "sent")).toBe(15);
  });

  it("a 429 stops the run, does not count the attempt and honours Retry-After", async () => {
    const batch = await bulkRows(6);
    send.mockResolvedValueOnce({ status: "sent" }).mockResolvedValueOnce({ status: "sent" })
      .mockResolvedValueOnce({ status: "failed", error: "graph sendMail 429: slow down", throttled: true, retryAfterSec: 90 });
    expect(await sendBulk({ perMinute: 25 })).toEqual({ sent: 2, failed: 0, throttled: true });
    const rows = await stateOf(batch);
    expect(rows.map((r) => r.status)).toEqual(["sent", "sent", "pending", "pending", "pending", "pending"]);
    expect(rows[2].attempts).toBe(0);
    const wait = (rows[2].next_attempt_at!.getTime() - Date.now()) / 1000;
    expect(wait).toBeGreaterThan(80);
    expect(wait).toBeLessThan(100);
    expect(rows.slice(3).every((r) => r.attempts === 0 && r.next_attempt_at === null)).toBe(true);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("a 429 without Retry-After waits the default 60 s", async () => {
    const batch = await bulkRows(1);
    send.mockResolvedValueOnce({ status: "failed", error: "graph sendMail 429", throttled: true });
    expect((await sendBulk({ perMinute: 25 })).throttled).toBe(true);
    const [row] = await stateOf(batch);
    expect(row.attempts).toBe(0);
    expect((row.next_attempt_at!.getTime() - Date.now()) / 1000).toBeGreaterThan(50);
  });

  it("simulated rows do not count against the budget; retryDue ignores batch rows", async () => {
    const sim = await bulkRows(12, "sim", 1200); // older, so they come first
    const real = await bulkRows(5);
    expect(await retryDue(100)).toEqual({ processed: 0, sent: 0, failed: 0 });
    expect(await sendBulk({ perMinute: 3 })).toEqual({ sent: 15, failed: 0, throttled: false });
    expect(count(await stateOf(sim), "simulated")).toBe(12);
    expect(count(await stateOf(real), "sent")).toBe(3);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("a failed real send counts against the budget and backs off", async () => {
    const batch = await bulkRows(4);
    send.mockResolvedValue({ status: "failed", error: "graph sendMail 503: down" });
    expect(await sendBulk({ perMinute: 2 })).toEqual({ sent: 0, failed: 2, throttled: false });
    const rows = await stateOf(batch);
    expect(rows.slice(0, 2).every((r) => r.status === "pending" && r.attempts === 1 && r.next_attempt_at && r.next_attempt_at.getTime() > Date.now() + 4 * 60_000)).toBe(true);
  });

  it("two concurrent runs under the lease never exceed the budget", async () => {
    const batch = await bulkRows(40);
    send.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 5));
      return { status: "sent" };
    });
    const [a, b] = await Promise.all([sendBulk({ perMinute: 25 }), sendBulk({ perMinute: 25 })]);
    expect(a.sent + b.sent).toBe(25);
    expect(Math.min(a.sent, b.sent)).toBe(0);
    expect(count(await stateOf(batch), "sent")).toBe(25);
    expect(send).toHaveBeenCalledTimes(25);
  });
});
