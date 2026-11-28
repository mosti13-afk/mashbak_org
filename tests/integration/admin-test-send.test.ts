import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Admin test send on every channel (D3, CL-15; docs/plans/M5.md task A2.4, decision 18, lessons a and f), against the
// real database with no Meta, Twilio or Graph credentials (every row simulated). requireAdmin runs for real: the session
// claims and request headers are the only mocks.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()), cookies: vi.fn(async () => ({ get: () => undefined })) }));
vi.mock("@/server/auth/session", () => ({ readSessionClaims: vi.fn(async () => null) }));

import { readSessionClaims } from "@/server/auth/session";
import { sendTestMessage } from "@/server/actions/admin";
import { closePools } from "@/server/db";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

const claims = vi.mocked(readSessionClaims);
const signIn = (id: string) => claims.mockResolvedValue({ sub: id, sv: 1 } as Awaited<ReturnType<typeof readSessionClaims>>);
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ locale: "ar", lang: "ar", ...o })) f.set(k, v);
  return f;
};
async function redirected(p: Promise<unknown>): Promise<string> {
  const e = (await p.then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url, "expected a redirect").toBeTruthy();
  return e!.url!;
}
const phone = () => `+97250000${String(randomInt(0, 10_000)).padStart(4, "0")}`;
type LogRow = { channel: string; status: string; provider: string | null; template: string; payload: { name: string; lang: string; params: string[] } | null; subject: string | null };
const logFor = (to: string) => service<LogRow>("select channel, status, provider, template, payload, subject from message_log where recipient = $1", [to]);
const audits = (actor: string) => service<{ detail: Record<string, unknown> }>("select detail from audit_log where actor = $1 and action = 'notify.test' order by created_at, id", [actor]);
const TESTED = "/ar/admin/notifications?tested=1";

let t0: Date;
beforeAll(async () => { t0 = await dbNow(); });
beforeEach(() => { claims.mockReset(); vi.spyOn(console, "log").mockImplementation(() => {}); });
afterAll(async () => { await cleanupSince(t0); await closePools(); });

describe("sendTestMessage (D3, CL-15)", () => {
  it("a member cannot call it: sent back to the member app, nothing written", async () => {
    const m = await makeMember();
    signIn(m);
    const to = phone();
    expect(await redirected(sendTestMessage({}, form({ channel: "whatsapp", to, nonce: randomUUID() })))).toBe("/ar/app");
    expect((await logFor(to)).rows).toHaveLength(0);
  });

  it("a WhatsApp test writes a simulated row with the broadcast template payload, audited with its channel", async () => {
    const admin = await makeMember({ role: "admin", name: "Test Admin" });
    signIn(admin);
    const to = phone();
    expect(await redirected(sendTestMessage({}, form({ channel: "whatsapp", to: `0${to.slice(4)}`, nonce: randomUUID() })))).toBe(TESTED);
    const [row] = (await logFor(to)).rows;
    expect(row).toMatchObject({ channel: "whatsapp", status: "simulated", provider: "simulated", template: "broadcast" });
    expect(row.payload?.name).toBe("mashbak_broadcast");
    expect(row.payload?.lang).toBe("ar");
    expect(row.payload?.params.length).toBeGreaterThan(0);
    expect((await audits(admin)).rows.at(-1)?.detail).toMatchObject({ channel: "whatsapp" });
  });

  it("an SMS test writes a simulated sms row", async () => {
    const admin = await makeMember({ role: "admin" });
    signIn(admin);
    const to = phone();
    expect(await redirected(sendTestMessage({}, form({ channel: "sms", to, nonce: randomUUID() })))).toBe(TESTED);
    expect((await logFor(to)).rows).toMatchObject([{ channel: "sms", status: "simulated" }]);
  });

  it("an invalid phone or channel is refused with what was typed, and nothing is written (lesson f)", async () => {
    const admin = await makeMember({ role: "admin" });
    signIn(admin);
    const state = await sendTestMessage({}, form({ channel: "whatsapp", to: "05 not a phone", nonce: randomUUID(), lang: "he" }));
    expect(state).toEqual({ result: "invalid", values: { channel: "whatsapp", to: "05 not a phone", template: "", lang: "he" }, n: 1 });
    expect((await sendTestMessage(state, form({ channel: "push", to: phone(), nonce: randomUUID() }))).result).toBe("invalid");
    expect((await sendTestMessage(state, form({ channel: "sms", to: phone(), nonce: "not-a-uuid" }))).result).toBe("invalid");
    expect((await audits(admin)).rows).toHaveLength(0);
  });

  it("the same nonce twice sends once, on WhatsApp and on email (lesson a)", async () => {
    const admin = await makeMember({ role: "admin" });
    signIn(admin);
    const to = phone();
    const wa = { channel: "whatsapp", to, nonce: randomUUID() };
    expect(await redirected(sendTestMessage({}, form(wa)))).toBe(TESTED);
    expect(await redirected(sendTestMessage({}, form(wa)))).toBe(TESTED);
    expect((await logFor(to)).rows).toHaveLength(1);

    const email = `test-${randomUUID()}@mashbak.test`;
    const em = { channel: "email", to: email, template: "application_approved", nonce: randomUUID() };
    expect(await redirected(sendTestMessage({}, form(em)))).toBe(TESTED);
    expect(await redirected(sendTestMessage({}, form(em)))).toBe(TESTED);
    const rows = (await logFor(email)).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ channel: "email", template: "application_approved" });
    expect((await audits(admin)).rows.map((r) => r.detail.channel)).toEqual(["whatsapp", "email"]);
  });

  it("an email test needs a known template", async () => {
    const admin = await makeMember({ role: "admin" });
    signIn(admin);
    const state = await sendTestMessage({}, form({ channel: "email", to: "x@mashbak.test", template: "nope", nonce: randomUUID() }));
    expect(state.result).toBe("invalid");
    expect(state.values?.template).toBe("nope");
  });

  it("over 10 phone tests an hour the state is rate, with the number kept", async () => {
    const admin = await makeMember({ role: "admin" });
    signIn(admin);
    for (let i = 0; i < 10; i++) await redirected(sendTestMessage({}, form({ channel: "sms", to: phone(), nonce: randomUUID() })));
    const to = phone();
    const state = await sendTestMessage({}, form({ channel: "sms", to, nonce: randomUUID() }));
    expect(state).toMatchObject({ result: "rate", values: { channel: "sms", to } });
  });
});
