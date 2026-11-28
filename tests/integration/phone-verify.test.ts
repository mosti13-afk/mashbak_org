import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closePools } from "@/server/db";
import { __setDriversForTest } from "@/server/notify/providers/select";
import type { VerifyChannel, VerifyCheck, VerifyStart } from "@/server/notify/providers/types";
import {
  cancelPhoneVerification, confirmPhoneVerification, pendingPhoneVerification, startPhoneVerification, VERIFY_MAX_ATTEMPTS,
} from "@/server/notify/verify";
import { as, dbNow, makeMember, service } from "./helpers";

// A3, flow 8 data side (docs/plans/M5.md decision 9): server-side verification rows, attempts cap, rate limits counted
// after a code went out, nonce idempotency, Twilio Verify through a fake, and members never setting the columns.
const start = vi.fn<(to: string, channel: VerifyChannel, timeoutMs: number) => Promise<VerifyStart>>(async () => ({ ok: true }));
const check = vi.fn<(to: string, code: string, timeoutMs: number) => Promise<VerifyCheck>>(async () => "approved");
const TWILIO = { TWILIO_ACCOUNT_SID: "ACfake", TWILIO_AUTH_TOKEN: "fake", TWILIO_VERIFY_SERVICE_SID: "VAfake" };

let n = 0;
const phone = () => `+97254${String(Date.now() % 100000).padStart(5, "0")}${String(n++ % 100).padStart(2, "0")}`;
const profileOf = async (id: string) =>
  (await service<{ phone: string | null; phone_verified_at: Date | null; phone_verified_via: string | null }>(
    "select phone, phone_verified_at, phone_verified_via from profiles where id = $1", [id],
  )).rows[0];
const rateCount = async (key: string) => (await service<{ n: number }>("select coalesce(sum(count), 0)::int as n from rate_limits where key = $1", [key])).rows[0].n;
const otherThan = (code: string) => (code === "000000" ? "111111" : "000000");

let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
beforeEach(() => {
  start.mockReset();
  start.mockResolvedValue({ ok: true });
  check.mockReset();
  __setDriversForTest({ verify: { start, check } });
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  for (const k of [...Object.keys(TWILIO), "SEND_ALLOWLIST"]) delete process.env[k];
  __setDriversForTest();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await service("delete from rate_limits where key like 'verify:%' and window_start >= $1::timestamptz - interval '1 day'", [started]);
  await closePools();
});

describe("simulated verification", () => {
  it("start then confirm sets phone, phone_verified_at and phone_verified_via = simulated, with one audit row", async () => {
    const m = await makeMember();
    const r = await startPhoneVerification(m, "054-000 0001", "sms", randomUUID());
    expect(r).toEqual({ ok: true, phone: "+972540000001", channel: "sms", provider: "simulated" });
    const p = await pendingPhoneVerification(m);
    expect(p).toMatchObject({ phone: "+972540000001", channel: "sms", simulatedCode: expect.stringMatching(/^\d{6}$/) });
    expect(new Date(p!.expiresAt).getTime()).toBeGreaterThan(Date.now() + 9 * 60_000);
    const stored = (await service<{ code_hash: string; sim_code: string }>("select code_hash, sim_code from phone_verifications where member_id = $1", [m])).rows[0];
    expect(stored.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.code_hash).not.toContain(p!.simulatedCode);
    expect(await confirmPhoneVerification(m, ` ${p!.simulatedCode!.slice(0, 3)} ${p!.simulatedCode!.slice(3)} `)).toBe("done");
    const prof = await profileOf(m);
    expect(prof).toMatchObject({ phone: "+972540000001", phone_verified_via: "simulated" });
    expect(prof.phone_verified_at).not.toBeNull();
    expect(await pendingPhoneVerification(m)).toBeNull();
    expect(await confirmPhoneVerification(m, p!.simulatedCode!)).toBe("none");
    const audit = (await service<{ actor: string; detail: Record<string, unknown> }>("select actor, detail from audit_log where action = 'phone.verify' and actor = $1", [m])).rows;
    expect(audit).toEqual([{ actor: m, detail: { via: "simulated" } }]);
    expect(start).not.toHaveBeenCalled();
  });

  it(`a wrong code ${VERIFY_MAX_ATTEMPTS} times locks the verification, even for the right code afterwards`, async () => {
    const m = await makeMember();
    await startPhoneVerification(m, phone(), "whatsapp", randomUUID());
    const code = (await pendingPhoneVerification(m))!.simulatedCode!;
    for (let i = 1; i < VERIFY_MAX_ATTEMPTS; i++) expect(await confirmPhoneVerification(m, otherThan(code))).toBe("bad");
    expect(await confirmPhoneVerification(m, otherThan(code))).toBe("locked");
    expect(await confirmPhoneVerification(m, code)).toBe("locked");
    expect((await profileOf(m)).phone_verified_at).toBeNull();
  });

  it("not a code is bad and does not use an attempt", async () => {
    const m = await makeMember();
    await startPhoneVerification(m, phone(), "sms", randomUUID());
    for (const c of ["12345", "abcdef", "1234567", "x".repeat(100)]) expect(await confirmPhoneVerification(m, c)).toBe("bad");
    expect((await service<{ attempts: number }>("select attempts from phone_verifications where member_id = $1", [m])).rows[0].attempts).toBe(0);
  });

  it("an expired code answers expired and closes the verification", async () => {
    const m = await makeMember();
    await startPhoneVerification(m, phone(), "sms", randomUUID());
    const code = (await pendingPhoneVerification(m))!.simulatedCode!;
    await service("update phone_verifications set expires_at = now() - interval '1 minute' where member_id = $1", [m]);
    expect(await pendingPhoneVerification(m)).toBeNull();
    expect(await confirmPhoneVerification(m, code)).toBe("expired");
    expect(await confirmPhoneVerification(m, code)).toBe("none");
  });

  it("the same nonce twice gives one row and one rate-limit hit; a new start replaces the open one; cancel closes it", async () => {
    const m = await makeMember();
    const p = phone();
    const nonce = randomUUID();
    const a = await startPhoneVerification(m, p, "sms", nonce);
    const b = await startPhoneVerification(m, p, "sms", nonce);
    expect(b).toEqual(a);
    expect((await service("select 1 from phone_verifications where member_id = $1", [m])).rowCount).toBe(1);
    expect(await rateCount(`verify:m:${m}`)).toBe(1);
    expect(await rateCount(`verify:p:${p}`)).toBe(1);
    // Another member cannot reuse the nonce.
    expect(await startPhoneVerification(await makeMember(), p, "sms", nonce)).toEqual({ ok: false, error: "invalid" });
    await startPhoneVerification(m, p, "whatsapp", randomUUID());
    expect((await service("select 1 from phone_verifications where member_id = $1 and closed_at is null", [m])).rowCount).toBe(1);
    expect((await pendingPhoneVerification(m))?.channel).toBe("whatsapp");
    await cancelPhoneVerification(m);
    expect(await pendingPhoneVerification(m)).toBeNull();
  });

  it("a fourth start in the hour is rate; invalid phones and channels are invalid", async () => {
    const m = await makeMember();
    for (let i = 0; i < 3; i++) expect((await startPhoneVerification(m, phone(), "sms", randomUUID())).ok).toBe(true);
    expect(await startPhoneVerification(m, phone(), "sms", randomUUID())).toEqual({ ok: false, error: "rate" });
    const other = await makeMember();
    expect(await startPhoneVerification(other, "12", "sms", randomUUID())).toEqual({ ok: false, error: "invalid" });
    expect(await startPhoneVerification(other, phone(), "fax" as never, randomUUID())).toEqual({ ok: false, error: "invalid" });
    expect(await startPhoneVerification(other, phone(), "sms", "not-a-uuid")).toEqual({ ok: false, error: "invalid" });
  });

  it("five starts per phone per day across members", async () => {
    const p = phone();
    for (let i = 0; i < 5; i++) expect((await startPhoneVerification(await makeMember(), p, "sms", randomUUID())).ok).toBe(true);
    expect(await startPhoneVerification(await makeMember(), p, "sms", randomUUID())).toEqual({ ok: false, error: "rate" });
  });
});

describe("Twilio Verify (fake)", () => {
  it("a failed Twilio start does not use up the allowance and leaves no row", async () => {
    const p = phone();
    Object.assign(process.env, TWILIO, { SEND_ALLOWLIST: p });
    const m = await makeMember();
    start.mockResolvedValue({ ok: false, error: "failed" });
    for (let i = 0; i < 4; i++) expect(await startPhoneVerification(m, p, "sms", randomUUID())).toEqual({ ok: false, error: "failed" });
    expect(await rateCount(`verify:m:${m}`)).toBe(0);
    expect((await service("select 1 from phone_verifications where member_id = $1", [m])).rowCount).toBe(0);
    start.mockResolvedValue({ ok: true });
    expect(await startPhoneVerification(m, p, "whatsapp", randomUUID())).toEqual({ ok: true, phone: p, channel: "whatsapp", provider: "twilio" });
    expect(start).toHaveBeenLastCalledWith(p, "whatsapp", expect.any(Number));
    expect((await pendingPhoneVerification(m))?.simulatedCode).toBeNull();
  });

  it("not allow-listed on staging: simulated even with Twilio configured", async () => {
    Object.assign(process.env, TWILIO);
    const m = await makeMember();
    expect((await startPhoneVerification(m, phone(), "sms", randomUUID())).ok && start.mock.calls.length).toBe(0);
    expect((await pendingPhoneVerification(m))?.simulatedCode).toMatch(/^\d{6}$/);
  });

  it("approved sets phone_verified_via = twilio; wrong counts; a Twilio error gives the attempt back", async () => {
    const p = phone();
    Object.assign(process.env, TWILIO, { SEND_ALLOWLIST: p });
    const m = await makeMember();
    await startPhoneVerification(m, p, "sms", randomUUID());
    check.mockResolvedValueOnce("wrong").mockResolvedValueOnce("failed").mockResolvedValueOnce("approved");
    expect(await confirmPhoneVerification(m, "123456")).toBe("bad");
    expect(await confirmPhoneVerification(m, "123456")).toBe("bad");
    expect((await service<{ attempts: number }>("select attempts from phone_verifications where member_id = $1", [m])).rows[0].attempts).toBe(1);
    expect(await confirmPhoneVerification(m, "654321")).toBe("done");
    expect(check).toHaveBeenLastCalledWith(p, "654321", expect.any(Number));
    expect(await profileOf(m)).toMatchObject({ phone: p, phone_verified_via: "twilio" });
  });

  it("expired at Twilio closes the verification", async () => {
    const p = phone();
    Object.assign(process.env, TWILIO, { SEND_ALLOWLIST: p });
    const m = await makeMember();
    await startPhoneVerification(m, p, "sms", randomUUID());
    check.mockResolvedValueOnce("expired");
    expect(await confirmPhoneVerification(m, "123456")).toBe("expired");
    expect(await pendingPhoneVerification(m)).toBeNull();
  });
});

describe("members cannot set the verification themselves", () => {
  it("phone_verified_at and phone_verified_via written through withViewer are reverted; a phone change clears both", async () => {
    const m = await makeMember({ phone: phone() });
    await as(m, "update profiles set phone_verified_at = now(), phone_verified_via = 'twilio' where id = $1", [m]);
    expect(await profileOf(m)).toMatchObject({ phone_verified_at: null, phone_verified_via: null });
    await startPhoneVerification(m, phone(), "sms", randomUUID());
    await confirmPhoneVerification(m, (await pendingPhoneVerification(m))!.simulatedCode!);
    expect((await profileOf(m)).phone_verified_via).toBe("simulated");
    await as(m, "update profiles set phone_verified_via = 'twilio' where id = $1", [m]);
    expect((await profileOf(m)).phone_verified_via).toBe("simulated");
    await as(m, "update profiles set phone = '+972549999999' where id = $1", [m]);
    expect(await profileOf(m)).toMatchObject({ phone: "+972549999999", phone_verified_at: null, phone_verified_via: null });
  });
});
