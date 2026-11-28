import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "real"), graphSend: vi.fn() };
});

import { closePools } from "@/server/db";
import { graphSend } from "@/server/notify/email";
import { notify, retryDue } from "@/server/notify";
import { CLAIM_LEASE_SEC, UNKNOWN_BACKOFF_MIN } from "@/server/notify/outbox";
import { service } from "./helpers";

// Review R10: a row is claimed with a lease in its own short transaction, sent with no connection held, and the result
// recorded afterwards; a send whose outcome is unknown waits much longer before a retry.
const send = vi.mocked(graphSend);
const fresh = () => `lease-${randomUUID().slice(0, 8)}@mashbak.test`;
const row = async (to: string) =>
  (await service<{ id: string; status: string; attempts: number; next_attempt_at: Date | null }>(
    "select id, status, attempts, next_attempt_at from message_log where recipient = $1", [to])).rows[0];
const secondsUntil = (d: Date | null) => (d ? (d.getTime() - Date.now()) / 1000 : NaN);

beforeEach(async () => {
  send.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await service("update message_log set status = 'skipped' where status = 'pending'");
});
afterAll(closePools);

describe("outbox lease (R10)", () => {
  it("while a send is in flight the row is leased (attempts counted, next_attempt_at in the lease): the cron skips it", async () => {
    const to = fresh();
    let release!: () => void;
    send.mockImplementationOnce(() => new Promise((ok) => (release = () => ok({ status: "sent" }))));
    const inline = notify("application_approved", { email: to, locale: "en" });
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    const leased = await row(to);
    expect(leased).toMatchObject({ status: "pending", attempts: 1 });
    expect(secondsUntil(leased.next_attempt_at)).toBeGreaterThan(CLAIM_LEASE_SEC - 10);
    expect(await retryDue()).toEqual({ processed: 0, sent: 0, failed: 0 });
    release();
    await inline;
    expect(await row(to)).toMatchObject({ status: "sent", attempts: 1, next_attempt_at: null });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("an unknown-outcome send (timeout after the request left) backs off for UNKNOWN_BACKOFF_MIN", async () => {
    const to = fresh();
    send.mockResolvedValueOnce({ status: "failed", error: "The operation was aborted due to timeout", unknown: true });
    await notify("application_approved", { email: to, locale: "en" });
    const r = await row(to);
    expect(r).toMatchObject({ status: "pending", attempts: 1 });
    expect(secondsUntil(r.next_attempt_at)).toBeGreaterThan(UNKNOWN_BACKOFF_MIN * 60 - 30);
  });
});
