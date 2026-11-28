import { randomInt, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Phone verification actions and the SMS rule on saved preferences (A3, CL-12; docs/plans/M5.md task A2.4, decision 9,
// lessons a and f), against the real database with B's simulated verification (no Twilio credentials in tests, except
// the channel test below, which uses a fake Verify driver).
// requireMember runs for real: the session claims and request headers are the only mocks.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()), cookies: vi.fn(async () => ({ get: () => undefined })) }));
vi.mock("@/server/auth/session", () => ({ readSessionClaims: vi.fn(async () => null) }));

import { readSessionClaims } from "@/server/auth/session";
import { saveNotificationPrefs } from "@/server/actions/account";
import { cancelPhoneVerify, confirmPhoneVerify, startPhoneVerify } from "@/server/actions/verify";
import { closePools } from "@/server/db";
import { __setDriversForTest } from "@/server/notify/providers/select";
import type { VerifyChannel, VerifyCheck, VerifyStart } from "@/server/notify/providers/types";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

const claims = vi.mocked(readSessionClaims);
const signIn = (id: string) => claims.mockResolvedValue({ sub: id, sv: 1 } as Awaited<ReturnType<typeof readSessionClaims>>);
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ locale: "ar", ...o })) f.set(k, v);
  return f;
};
async function redirected(p: Promise<unknown>): Promise<string> {
  const e = (await p.then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url, "expected a redirect").toBeTruthy();
  return e!.url!;
}
/** A fictional Israeli mobile (+972 50 000 xxxx), new per test so the per-phone limit never carries over. */
const phone = () => `+97250000${String(randomInt(0, 10_000)).padStart(4, "0")}`;
const rows = (member: string) => service<{ phone: string; closed_at: Date | null; sim_code: string | null }>(
  "select phone, closed_at, sim_code from phone_verifications where member_id = $1 order by created_at", [member]);
const PAGE = "/ar/app/account/notifications";

let t0: Date;
beforeAll(async () => { t0 = await dbNow(); });
beforeEach(() => { claims.mockReset(); });
afterAll(async () => { await cleanupSince(t0); await closePools(); });

describe("startPhoneVerify (A3, lesson f)", () => {
  it("a refused number comes back as typed with the channel, and nothing is opened", async () => {
    const m = await makeMember();
    signIn(m);
    const state = await startPhoneVerify({}, form({ phone: "05ab 123", channel: "sms", nonce: randomUUID() }));
    expect(state).toEqual({ error: "invalid", phone: "05ab 123", channel: "sms", n: 1 });
    expect((await rows(m)).rows).toHaveLength(0);
  });

  it("over the member limit the state is rate, with the typed number kept", async () => {
    const m = await makeMember();
    signIn(m);
    for (let i = 0; i < 3; i++) {
      expect(await redirected(startPhoneVerify({}, form({ phone: phone(), channel: "sms", nonce: randomUUID() })))).toBe(`${PAGE}?verify=code`);
    }
    const typed = "050 000 1234";
    const state = await startPhoneVerify({ n: 2 }, form({ phone: typed, channel: "whatsapp", nonce: randomUUID() }));
    expect(state).toEqual({ error: "rate", phone: typed, channel: "whatsapp", n: 3 });
  });

  it("a double submit with the same nonce opens one verification (lesson a)", async () => {
    const m = await makeMember();
    signIn(m);
    const f = { phone: phone(), channel: "sms", nonce: randomUUID() };
    const [a, b] = await Promise.all([redirected(startPhoneVerify({}, form(f))), redirected(startPhoneVerify({}, form(f)))]);
    expect([a, b]).toEqual([`${PAGE}?verify=code`, `${PAGE}?verify=code`]);
    expect(await redirected(startPhoneVerify({}, form(f)))).toBe(`${PAGE}?verify=code`);
    const r = (await rows(m)).rows;
    expect(r).toHaveLength(1);
    expect(r[0].phone).toBe(f.phone);
  });

  it("a signed-out visitor is sent to sign in and nothing is written", async () => {
    const url = await redirected(startPhoneVerify({}, form({ phone: phone(), channel: "sms", nonce: randomUUID() })));
    expect(url).toMatch(/^\/ar\/login/);
  });
});

describe("startPhoneVerify channels with Twilio Verify (D48)", () => {
  const TWILIO = { TWILIO_ACCOUNT_SID: "ACfake", TWILIO_AUTH_TOKEN: "fake", TWILIO_VERIFY_SERVICE_SID: "VAfake" };
  const start = vi.fn<(to: string, channel: VerifyChannel, timeoutMs: number) => Promise<VerifyStart>>(async () => ({ ok: true }));
  const check = vi.fn<(to: string, code: string, timeoutMs: number) => Promise<VerifyCheck>>(async () => "approved");
  beforeEach(() => {
    start.mockClear();
    __setDriversForTest({ verify: { start, check } });
  });
  afterEach(() => {
    for (const k of [...Object.keys(TWILIO), "SEND_ALLOWLIST", "TWILIO_VERIFY_CHANNELS"]) delete process.env[k];
    __setDriversForTest();
  });

  it("a WhatsApp pick goes out by SMS unless TWILIO_VERIFY_CHANNELS lists WhatsApp", async () => {
    const m = await makeMember();
    signIn(m);
    const p = phone();
    Object.assign(process.env, TWILIO, { SEND_ALLOWLIST: p });
    expect(await redirected(startPhoneVerify({}, form({ phone: p, channel: "whatsapp", nonce: randomUUID() })))).toBe(`${PAGE}?verify=code`);
    expect(start).toHaveBeenLastCalledWith(p, "sms", expect.any(Number));
    process.env.TWILIO_VERIFY_CHANNELS = "sms,whatsapp";
    expect(await redirected(startPhoneVerify({}, form({ phone: p, channel: "whatsapp", nonce: randomUUID() })))).toBe(`${PAGE}?verify=code`);
    expect(start).toHaveBeenLastCalledWith(p, "whatsapp", expect.any(Number));
    expect(start).toHaveBeenCalledTimes(2);
  });
});

describe("confirmPhoneVerify (A3, CL-12)", () => {
  it("a wrong code keeps the code step and the code; the right one verifies and opens SMS", async () => {
    const m = await makeMember();
    signIn(m);
    const p = phone();
    await redirected(startPhoneVerify({}, form({ phone: p, channel: "sms", nonce: randomUUID() })));
    const code = (await rows(m)).rows[0].sim_code!;
    expect(code).toMatch(/^\d{6}$/);
    const wrong = code === "000000" ? "111111" : "000000";
    expect(await confirmPhoneVerify({}, form({ code: wrong }))).toEqual({ error: "bad", code: wrong, n: 1 });
    expect(await confirmPhoneVerify({ n: 1 }, form({ code: "12" }))).toEqual({ error: "bad", code: "12", n: 2 });

    // SMS refused before verification: the stored value stays off
    await redirected(saveNotificationPrefs(form({ notify_email: "on", notify_sms: "on", "events.sms": "on" })));
    expect((await service("select notify_sms from profiles where id = $1", [m])).rows[0].notify_sms).toBe(false);

    expect(await redirected(confirmPhoneVerify({ n: 2 }, form({ code: `${code.slice(0, 3)} ${code.slice(3)}` })))).toBe(`${PAGE}?verify=done`);
    const prof = (await service<{ phone: string; phone_verified_at: Date | null; phone_verified_via: string | null }>(
      "select phone, phone_verified_at, phone_verified_via from profiles where id = $1", [m])).rows[0];
    expect(prof.phone).toBe(p);
    expect(prof.phone_verified_at).not.toBeNull();
    expect(prof.phone_verified_via).toBe("simulated");

    // Once verified (SMS simulated, so a simulated verification counts), SMS can be switched on
    await redirected(saveNotificationPrefs(form({ notify_email: "on", notify_sms: "on", "events.sms": "on" })));
    const saved = (await service<{ notify_sms: boolean; notify_prefs: { events: { sms: boolean } } }>(
      "select notify_sms, notify_prefs from profiles where id = $1", [m])).rows[0];
    expect(saved.notify_sms).toBe(true);
    expect(saved.notify_prefs.events.sms).toBe(true);
  });

  it("five wrong codes lock it: the verification is closed and the page says locked", async () => {
    const m = await makeMember();
    signIn(m);
    await redirected(startPhoneVerify({}, form({ phone: phone(), channel: "whatsapp", nonce: randomUUID() })));
    const code = (await rows(m)).rows[0].sim_code!;
    const wrong = code === "000000" ? "111111" : "000000";
    let last: unknown = null;
    for (let i = 0; i < 6; i++) {
      last = await confirmPhoneVerify({}, form({ code: wrong })).catch((e: { url?: string }) => e.url);
      if (typeof last === "string") break;
    }
    expect(last).toBe(`${PAGE}?verify=locked`);
    expect((await rows(m)).rows[0].closed_at).not.toBeNull();
    expect((await service("select phone_verified_at from profiles where id = $1", [m])).rows[0].phone_verified_at).toBeNull();
  });

  it("without an open verification the page says expired; cancel closes the open one", async () => {
    const m = await makeMember();
    signIn(m);
    expect(await redirected(confirmPhoneVerify({}, form({ code: "123456" })))).toBe(`${PAGE}?verify=expired`);
    await redirected(startPhoneVerify({}, form({ phone: phone(), channel: "sms", nonce: randomUUID() })));
    expect(await redirected(cancelPhoneVerify(form({})))).toBe(PAGE);
    expect((await rows(m)).rows[0].closed_at).not.toBeNull();
  });
});
