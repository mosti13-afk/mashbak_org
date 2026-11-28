import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closePools } from "@/server/db";
import { clearTemplateCache, memberRecipient, notify, sendTestMessage } from "@/server/notify";
import { __setDriversForTest } from "@/server/notify/providers/select";
import type { SendOutcome, SmsMessage, WhatsAppMessage } from "@/server/notify/providers/types";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// A3, CL-12 (docs/plans/M5.md decisions 1, 2, 9 and 18): notify() writes WhatsApp and SMS rows as pending when the
// channel is real for the recipient and sends them inline through the driver; without credentials they are simulated.
// Drivers are fakes (no real sends); credentials are fake strings.
const CREDS = {
  WHATSAPP_TOKEN: "fake-token", WHATSAPP_PHONE_NUMBER_ID: "100", TWILIO_ACCOUNT_SID: "ACfake", TWILIO_AUTH_TOKEN: "fake",
  TWILIO_MESSAGING_SERVICE_SID: "MGfake",
};
const wa = vi.fn<(m: WhatsAppMessage) => Promise<SendOutcome>>(async () => ({ status: "sent", providerMessageId: `wamid.${randomUUID()}` }));
const sms = vi.fn<(m: SmsMessage) => Promise<SendOutcome>>(async () => ({ status: "sent", providerMessageId: `SM${randomUUID().replace(/-/g, "")}` }));

let n = 0;
const phone = () => `+97250${String(Date.now() % 100000).padStart(5, "0")}${String(n++ % 100).padStart(2, "0")}`;
const rowsOf = async (memberId: string) =>
  (await service<{ channel: string; status: string; provider: string | null; payload: unknown; provider_message_id: string | null; recipient: string; attempts: number }>(
    "select channel, status, provider, payload, provider_message_id, recipient, attempts from message_log where member_id = $1 order by channel", [memberId],
  )).rows;

let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
beforeEach(() => {
  wa.mockClear();
  sms.mockClear();
  __setDriversForTest({ whatsapp: { name: "meta", send: wa }, sms: { name: "twilio", send: sms } });
  clearTemplateCache();
  vi.spyOn(console, "log").mockImplementation(() => {});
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

describe("notify on WhatsApp and SMS", () => {
  it("credentials set and the number allow-listed: a connection_request writes a pending WhatsApp row and sends it inline", async () => {
    const p = phone();
    Object.assign(process.env, CREDS, { SEND_ALLOWLIST: p });
    const m = await makeMember({ phone: p });
    expect(await notify("connection_request", (await memberRecipient(m))!, { from: "Lina", fromId: "x" })).toBe("queued");
    expect(wa).toHaveBeenCalledTimes(1);
    expect(wa.mock.calls[0][0]).toMatchObject({ to: p, name: "mashbak_connection_request", lang: "ar", params: [expect.any(String), "Lina"] });
    const w = (await rowsOf(m)).find((r) => r.channel === "whatsapp")!;
    expect(w).toMatchObject({ status: "sent", provider: "meta", recipient: p, attempts: 1 });
    expect(w.payload).toMatchObject({ name: "mashbak_connection_request", lang: "ar" });
    expect(w.provider_message_id).toBe((await wa.mock.results[0].value as { providerMessageId: string }).providerMessageId);
  });

  it("without credentials the WhatsApp row is simulated with its payload and no driver is called", async () => {
    const m = await makeMember({ phone: phone() });
    await notify("connection_request", (await memberRecipient(m))!, { from: "Lina" });
    expect(wa).not.toHaveBeenCalled();
    const w = (await rowsOf(m)).find((r) => r.channel === "whatsapp")!;
    expect(w).toMatchObject({ status: "simulated", provider: "simulated", provider_message_id: null });
    expect(w.payload).toMatchObject({ name: "mashbak_connection_request" });
  });

  it("credentials set but the number not allow-listed (staging): simulated", async () => {
    Object.assign(process.env, CREDS, { SEND_ALLOWLIST: "+15550000001" });
    const m = await makeMember({ phone: phone() });
    await notify("connection_request", (await memberRecipient(m))!, { from: "Lina" });
    expect(wa).not.toHaveBeenCalled();
    expect((await rowsOf(m)).find((r) => r.channel === "whatsapp")?.status).toBe("simulated");
  });

  it("SMS real: a row only for a member verified through Twilio, sent inline with the short text", async () => {
    const [p1, p2] = [phone(), phone()];
    Object.assign(process.env, CREDS, { SEND_ALLOWLIST: `${p1};${p2}` });
    const twilioVerified = await makeMember({ phone: p1 });
    const simVerified = await makeMember({ phone: p2 });
    for (const [id, via] of [[twilioVerified, "twilio"], [simVerified, "simulated"]]) {
      await service(
        `update profiles set notify_sms = true, notify_whatsapp = false, phone_verified_at = now(), phone_verified_via = $2,
                notify_prefs = '{"requests":{"sms":true}}'::jsonb where id = $1`,
        [id, via],
      );
    }
    await notify("connection_request", (await memberRecipient(twilioVerified))!, { from: "Lina" });
    await notify("connection_request", (await memberRecipient(simVerified))!, { from: "Lina" });
    expect(sms).toHaveBeenCalledTimes(1);
    expect(sms.mock.calls[0][0]).toMatchObject({ to: p1, body: expect.stringContaining("http") });
    expect((await rowsOf(twilioVerified)).map((r) => [r.channel, r.status, r.provider])).toEqual([["email", "simulated", "simulated"], ["sms", "sent", "twilio"]]);
    expect((await rowsOf(simVerified)).map((r) => r.channel)).toEqual(["email"]);
  });

  it("an event_reminder is deferred (defer) and stays pending for the cron", async () => {
    const p = phone();
    Object.assign(process.env, CREDS, { SEND_ALLOWLIST: p });
    const m = await makeMember({ phone: p });
    await notify("event_registered", (await memberRecipient(m))!, { event: "E", when: "W", eventId: "e" }, { defer: true });
    expect(wa).not.toHaveBeenCalled();
    expect((await rowsOf(m)).find((r) => r.channel === "whatsapp")).toMatchObject({ status: "pending", provider: "meta" });
    await service("update message_log set status = 'skipped' where member_id = $1 and status = 'pending'", [m]);
  });
});

describe("sendTestMessage (decision 18)", () => {
  const admin = randomUUID();
  it("WhatsApp: simulated without credentials, sent through the driver when allow-listed, one send per nonce", async () => {
    const p = phone();
    expect(await sendTestMessage("whatsapp", p, "en", "Nabil", randomUUID(), admin)).toBe("simulated");
    Object.assign(process.env, CREDS, { SEND_ALLOWLIST: p });
    const nonce = randomUUID();
    expect(await sendTestMessage("whatsapp", p, "en", "Nabil", nonce, admin)).toBe("sent");
    expect(await sendTestMessage("whatsapp", p, "en", "Nabil", nonce, admin)).toBe("duplicate");
    expect(wa).toHaveBeenCalledTimes(1);
    expect(wa.mock.calls[0][0]).toMatchObject({ to: p, name: "mashbak_broadcast", lang: "en", params: ["Nabil", "Test"] });
  });

  it("SMS through the driver; a failing driver answers failed; invalid input is invalid", async () => {
    const p = phone();
    Object.assign(process.env, CREDS, { SEND_ALLOWLIST: p });
    expect(await sendTestMessage("sms", p, "ar", "نبيل", randomUUID(), admin)).toBe("sent");
    sms.mockResolvedValueOnce({ status: "failed", error: "twilio 21211: invalid" });
    expect(await sendTestMessage("sms", p, "ar", "نبيل", randomUUID(), admin)).toBe("failed");
    expect(await sendTestMessage("sms", "abc", "ar", "نبيل", randomUUID(), admin)).toBe("invalid");
    expect(await sendTestMessage("email", "not-an-email", "ar", "نبيل", randomUUID(), admin)).toBe("invalid");
    expect(await sendTestMessage("fax" as never, p, "ar", "نبيل", randomUUID(), admin)).toBe("invalid");
    expect(await sendTestMessage("sms", p, "ar", "نبيل", "not-a-uuid", admin)).toBe("invalid");
    expect(await sendTestMessage("email", "a@mashbak.test", "ar", "نبيل", randomUUID(), admin)).toBe("simulated");
  });

  it("10 tests per admin per hour; the 11th is rate and writes nothing", async () => {
    const other = randomUUID();
    const p = phone();
    for (let i = 0; i < 10; i++) expect(await sendTestMessage("sms", p, "en", "A", randomUUID(), other)).toBe("simulated");
    const nonce = randomUUID();
    expect(await sendTestMessage("sms", p, "en", "A", nonce, other)).toBe("rate");
    expect((await service("select 1 from notify_once where key = $1", [`test:${nonce}`])).rowCount).toBe(0);
    expect((await service("select 1 from message_log where recipient = $1", [p])).rowCount).toBe(10);
  });
});
