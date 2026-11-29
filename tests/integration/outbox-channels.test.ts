import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import type { Profile } from "@/lib/types";
import { closePools } from "@/server/db";
import { FINAL_SEND_TIMEOUT_MS, flushOutbox, retryDue } from "@/server/notify/outbox";
import { __setDriversForTest } from "@/server/notify/providers/select";
import type { SendOutcome, SmsMessage, WhatsAppMessage } from "@/server/notify/providers/types";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// The outbox on every channel (docs/plans/M5.md decisions 2, 3 and 6): retry after a 5xx, unknown outcome final,
// throttled not counted, eligibility re-checked at send time, one send per row under concurrency. Fake drivers only.
const CREDS = {
  WHATSAPP_TOKEN: "fake-token", WHATSAPP_PHONE_NUMBER_ID: "100", TWILIO_ACCOUNT_SID: "ACfake", TWILIO_AUTH_TOKEN: "fake",
  TWILIO_MESSAGING_SERVICE_SID: "MGfake",
};
const wa = vi.fn<(m: WhatsAppMessage) => Promise<SendOutcome>>(async () => ({ status: "sent", providerMessageId: `wamid.${randomUUID()}` }));
const sms = vi.fn<(m: SmsMessage) => Promise<SendOutcome>>(async () => ({ status: "sent", providerMessageId: `SM${randomUUID().slice(0, 8)}` }));

let n = 0;
const phone = () => `+97252${String(Date.now() % 100000).padStart(5, "0")}${String(n++ % 100).padStart(2, "0")}`;
const allow: string[] = [];

/** An active member with an allow-listed phone and one pending row on the channel. */
async function pendingRow(channel: "whatsapp" | "sms", o: { template?: string; memberPhone?: string } = {}) {
  const p = phone();
  allow.push(p);
  process.env.SEND_ALLOWLIST = allow.join(";");
  const member = await makeMember({ phone: o.memberPhone ?? p });
  await service(
    `update profiles set notify_sms = true, phone_verified_at = now(), phone_verified_via = 'twilio',
            notify_prefs = '{"requests":{"sms":true,"whatsapp":true}}'::jsonb where id = $1`,
    [member],
  );
  const id = (
    await service<{ id: string }>(
      `insert into message_log (channel, provider, template, recipient, member_id, status, body, locale, payload)
       values ($1, $2, $3, $4, $5, 'pending', 'Mashbak: test', 'ar', $6::jsonb) returning id`,
      [channel, channel === "whatsapp" ? "meta" : "twilio", o.template ?? "connection_request", p, member,
        channel === "whatsapp" ? JSON.stringify({ name: "mashbak_connection_request", lang: "ar", params: ["a", "b"] }) : null],
    )
  ).rows[0].id;
  return { id, member, phone: p };
}
const stateOf = async (id: string) =>
  (await service<{ status: string; attempts: number; error: string | null; next_attempt_at: Date | null; provider: string | null; provider_message_id: string | null }>(
    "select status, attempts, error, next_attempt_at, provider, provider_message_id from message_log where id = $1", [id],
  )).rows[0];
const due = (id: string) => service("update message_log set next_attempt_at = now() - interval '1 second' where id = $1", [id]);

let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
beforeEach(async () => {
  Object.assign(process.env, CREDS);
  wa.mockClear();
  sms.mockClear();
  __setDriversForTest({ whatsapp: { name: "meta", send: wa }, sms: { name: "twilio", send: sms } });
  vi.spyOn(console, "log").mockImplementation(() => {});
  await service("update message_log set status = 'skipped' where status = 'pending'");
});
afterEach(() => {
  for (const k of [...Object.keys(CREDS), "SEND_ALLOWLIST"]) delete process.env[k];
  __setDriversForTest();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await cleanupSince(started);
  await closePools();
});

describe("retryDue on WhatsApp and SMS (decision 3)", () => {
  it("a 5xx is retried after the backoff, then sent (attempts counted, wamid stored)", async () => {
    const r = await pendingRow("whatsapp");
    wa.mockResolvedValueOnce({ status: "retry", error: "meta 131000: Something went wrong" });
    await retryDue(25);
    let s = await stateOf(r.id);
    expect(s).toMatchObject({ status: "pending", attempts: 1, provider: "meta" });
    expect(s.next_attempt_at!.getTime()).toBeGreaterThan(Date.now() + 4 * 60_000);
    await due(r.id);
    await retryDue(25);
    s = await stateOf(r.id);
    expect(s).toMatchObject({ status: "sent", attempts: 2, error: null });
    expect(s.provider_message_id).toMatch(/^wamid\./);
    expect(wa).toHaveBeenCalledTimes(2);
    expect(wa.mock.calls[0][0]).toMatchObject({ to: r.phone, name: "mashbak_connection_request", lang: "ar", params: ["a", "b"] });
  });

  it("after 3 failed attempts the row is failed", async () => {
    const r = await pendingRow("sms");
    sms.mockResolvedValue({ status: "retry", error: "twilio 20500: down" });
    for (let i = 0; i < 3; i++) {
      await due(r.id);
      await retryDue(25);
    }
    expect(await stateOf(r.id)).toMatchObject({ status: "failed", attempts: 3, next_attempt_at: null });
    sms.mockReset();
  });

  it("an unknown outcome is final for WhatsApp and SMS (never retried)", async () => {
    const a = await pendingRow("whatsapp");
    wa.mockResolvedValueOnce({ status: "unknown", error: "meta network TimeoutError: no answer" });
    const b = await pendingRow("sms");
    sms.mockResolvedValueOnce({ status: "unknown", error: "twilio network ECONNRESET: no answer" });
    await retryDue(25);
    for (const id of [a.id, b.id]) {
      const s = await stateOf(id);
      expect(s).toMatchObject({ status: "failed", attempts: 1, next_attempt_at: null });
      expect(s.error).toMatch(/^unknown outcome: /);
    }
  });

  it("a permanent error is failed at once", async () => {
    const r = await pendingRow("whatsapp");
    wa.mockResolvedValueOnce({ status: "failed", error: "meta 132001: Template name does not exist" });
    await retryDue(25);
    expect(await stateOf(r.id)).toMatchObject({ status: "failed", attempts: 1, error: "meta 132001: Template name does not exist" });
  });

  it("throttled does not count the attempt, waits Retry-After, and stops that channel for the run", async () => {
    const a = await pendingRow("whatsapp");
    const b = await pendingRow("whatsapp");
    const c = await pendingRow("sms");
    wa.mockResolvedValueOnce({ status: "throttled", error: "meta 130429: rate", retryAfterSec: 120 });
    await retryDue(25);
    const s = await stateOf(a.id);
    expect(s).toMatchObject({ status: "pending", attempts: 0 });
    expect(s.next_attempt_at!.getTime()).toBeGreaterThan(Date.now() + 100_000);
    expect((await stateOf(b.id)).status).toBe("pending"); // not tried in this run
    expect(wa).toHaveBeenCalledTimes(1);
    expect((await stateOf(c.id)).status).toBe("sent"); // SMS lane unaffected
  });
});

describe("eligibility re-checked at send time (decision 6, lesson d)", () => {
  it("WhatsApp switched off, phone changed, member suspended: skipped, attempt not counted; a request still goes on WhatsApp with its category off (D91)", async () => {
    const off = await pendingRow("whatsapp");
    await service("update profiles set notify_whatsapp = false where id = $1", [off.member]);
    const moved = await pendingRow("whatsapp");
    await service("update profiles set phone = '+972529999999' where id = $1", [moved.member]);
    const suspended = await pendingRow("whatsapp");
    await service("update profiles set status = 'suspended' where id = $1", [suspended.member]);
    // Requests, updates and events always go on WhatsApp since PLAN D91: an old per-category "off" no longer holds one back
    const cat = await pendingRow("whatsapp");
    await service(`update profiles set notify_prefs = '{"requests":{"whatsapp":false}}'::jsonb where id = $1`, [cat.member]);
    await retryDue(25);
    expect(wa).toHaveBeenCalledTimes(1);
    const reasons = await Promise.all([off, moved, suspended].map(async (r) => stateOf(r.id)));
    expect(reasons.map((s) => [s.status, s.attempts, s.error])).toEqual([
      ["skipped", 0, "whatsapp off"], ["skipped", 0, "phone changed"], ["skipped", 0, "member not active"],
    ]);
    expect((await stateOf(cat.id)).status).toBe("sent");
  });

  it("the same number written differently still counts as the member's phone", async () => {
    const r = await pendingRow("whatsapp");
    await service("update profiles set phone = $2 where id = $1", [r.member, `0${r.phone.slice(4, 6)}-${r.phone.slice(6)}`]);
    await retryDue(25);
    expect((await stateOf(r.id)).status).toBe("sent");
  });

  it("SMS: a phone whose verification was cleared, or SMS switched off, is skipped", async () => {
    const unverified = await pendingRow("sms");
    await service("update profiles set phone_verified_at = null, phone_verified_via = null where id = $1", [unverified.member]);
    const off = await pendingRow("sms");
    await service("update profiles set notify_sms = false where id = $1", [off.member]);
    const simVerified = await pendingRow("sms");
    await service("update profiles set phone_verified_via = 'simulated' where id = $1", [simVerified.member]);
    await retryDue(25);
    expect(sms).not.toHaveBeenCalled();
    for (const r of [unverified, off, simVerified]) expect(await stateOf(r.id)).toMatchObject({ status: "skipped", error: "sms off" });
  });

  it("credentials removed after the row was written: recorded as simulated, no call", async () => {
    const r = await pendingRow("whatsapp");
    delete process.env.WHATSAPP_TOKEN;
    await retryDue(25);
    expect(wa).not.toHaveBeenCalled();
    expect(await stateOf(r.id)).toMatchObject({ status: "simulated", provider: "simulated", attempts: 0 });
  });

  it("a row without a usable payload is failed, never sent", async () => {
    const r = await pendingRow("whatsapp");
    await service("update message_log set payload = '{\"name\":\"x\"}'::jsonb where id = $1", [r.id]);
    await retryDue(25);
    expect(wa).not.toHaveBeenCalled();
    expect(await stateOf(r.id)).toMatchObject({ status: "failed", error: "whatsapp payload missing or invalid" });
  });

  it("a deleted member's pending rows are skipped with the deletion", async () => {
    const r = await pendingRow("whatsapp");
    const admin = await makeMember({ role: "admin" });
    vi.mocked(getViewer).mockResolvedValue({ id: admin } as Profile);
    await repo.deleteMemberAccount(r.member);
    await retryDue(25);
    expect(wa).not.toHaveBeenCalled();
    expect((await stateOf(r.id)).status).toBe("skipped");
  });
});

describe("a send that starts with little of the caller's budget left (29 Nov 2026)", () => {
  it("WhatsApp and SMS keep their full answer time: a slow answer is sent, not lost as an unknown outcome", async () => {
    // A provider that answers in 2.6 s, as Meta did on launch day when 2.4 s was left of the 3 s inline budget
    const slow = async (m: { timeoutMs: number }): Promise<SendOutcome> =>
      m.timeoutMs < 2600 ? { status: "unknown", error: "meta network TimeoutError: no answer" } : { status: "sent" };
    wa.mockImplementationOnce(slow);
    sms.mockImplementationOnce(slow);
    const a = await pendingRow("whatsapp");
    const b = await pendingRow("sms");
    await flushOutbox([a.id], 2400);
    await flushOutbox([b.id], 2400);
    for (const id of [a.id, b.id]) expect(await stateOf(id)).toMatchObject({ status: "sent", attempts: 1, error: null });
    expect(wa.mock.calls[0][0].timeoutMs).toBeGreaterThanOrEqual(FINAL_SEND_TIMEOUT_MS);
    expect(sms.mock.calls[0][0].timeoutMs).toBeGreaterThanOrEqual(FINAL_SEND_TIMEOUT_MS);
  });
});

describe("concurrency", () => {
  it("two concurrent retryDue calls send each row once", async () => {
    const rows = [];
    for (let i = 0; i < 8; i++) rows.push(await pendingRow(i % 2 ? "sms" : "whatsapp"));
    await Promise.all([retryDue(25), retryDue(25)]);
    expect(wa.mock.calls.length + sms.mock.calls.length).toBe(8);
    for (const r of rows) expect((await stateOf(r.id)).status).toBe("sent");
  });
});
