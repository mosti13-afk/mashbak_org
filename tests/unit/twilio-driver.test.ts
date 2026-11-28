import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classifyTwilioError, cutCodePoints, SMS_MAX, twilioSmsDriver, twilioVerifyCheck, twilioVerifyStart } from "@/server/notify/providers/twilio";

// docs/plans/M5.md decisions 1, 3 and 9: Twilio SMS and Verify against injected fetches (never the real API).
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const formOf = (init: RequestInit) => new URLSearchParams(init.body as string);
const msg = { to: "+972500000001", body: "Mashbak: hello", timeoutMs: 5000 };

describe("twilioSmsDriver", () => {
  it("uses the messaging service when set, Basic auth, and captures the SID", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(201, { sid: "SM123" }));
    const r = await twilioSmsDriver({ sid: "AC1", token: "tok", messagingServiceSid: "MG1", from: "+15550000001", fetchImpl }).send(msg);
    expect(r).toEqual({ status: "sent", providerMessageId: "SM123" });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json");
    expect((init.headers as Record<string, string>).authorization).toBe(`Basic ${Buffer.from("AC1:tok").toString("base64")}`);
    const f = formOf(init);
    expect(f.get("MessagingServiceSid")).toBe("MG1");
    expect(f.get("From")).toBeNull();
    expect(f.get("To")).toBe("+972500000001");
    expect(f.get("Body")).toBe("Mashbak: hello");
  });

  it("uses From without a messaging service", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(201, { sid: "SM9" }));
    await twilioSmsDriver({ sid: "AC1", token: "tok", from: "+15550000001", fetchImpl }).send(msg);
    const f = formOf(fetchImpl.mock.calls[0][1] as RequestInit);
    expect(f.get("From")).toBe("+15550000001");
    expect(f.get("MessagingServiceSid")).toBeNull();
  });

  it("cuts the body at 320 code points without splitting surrogate pairs (Arabic, Hebrew, emoji)", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(201, { sid: "SM1" }));
    const body = "مشبك ".repeat(40) + "שלום ".repeat(20) + "👍".repeat(100);
    await twilioSmsDriver({ sid: "AC1", token: "tok", messagingServiceSid: "MG1", fetchImpl }).send({ ...msg, body });
    const sent = formOf(fetchImpl.mock.calls[0][1] as RequestInit).get("Body")!;
    expect([...sent]).toHaveLength(SMS_MAX);
    expect(sent.endsWith("👍")).toBe(true);
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(sent)).toBe(false); // no lone high surrogate
    expect(cutCodePoints("👍👍", 1)).toBe("👍");
  });

  it("20429 and HTTP 429 are throttled, 21610 failed, 5xx retry, network before send retry", async () => {
    const run = (res: () => Promise<Response>) => twilioSmsDriver({ sid: "AC1", token: "t", messagingServiceSid: "MG", fetchImpl: vi.fn(res) }).send(msg);
    expect((await run(async () => json(400, { code: 20429, message: "Too Many Requests" }))).status).toBe("throttled");
    expect((await run(async () => json(429, {}))).status).toBe("throttled");
    expect(await run(async () => json(400, { code: 21610, message: "Attempt to send to unsubscribed recipient" }))).toMatchObject({
      status: "failed", error: "twilio 21610: Attempt to send to unsubscribed recipient",
    });
    expect((await run(async () => json(503, { code: 20500 }))).status).toBe("retry");
    const refused = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    expect((await run(() => Promise.reject(refused))).status).toBe("retry");
    expect((await run(() => Promise.reject(new DOMException("timeout", "TimeoutError")))).status).toBe("unknown");
  });

  it.each([21211, 21408, 21614, 60200, 60203])("classifyTwilioError: %i is permanent", (code) => {
    expect(classifyTwilioError(400, { code, message: "x" }, null).status).toBe("failed");
  });
});

describe("Twilio Verify", () => {
  const env = { TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "tok", TWILIO_VERIFY_SERVICE_SID: "VA1" };
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    Object.assign(process.env, env);
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    for (const k of Object.keys(env)) delete process.env[k];
  });

  it("start posts To and Channel to the Verify service", async () => {
    fetchMock.mockResolvedValueOnce(json(201, { status: "pending" }));
    expect(await twilioVerifyStart("+972500000001", "whatsapp", 5000)).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://verify.twilio.com/v2/Services/VA1/Verifications");
    expect(formOf(init).get("Channel")).toBe("whatsapp");
    expect(formOf(init).get("To")).toBe("+972500000001");
  });

  it("start: 60203 or 429 is rate, 60200 invalid, a network error failed, missing config failed", async () => {
    fetchMock.mockResolvedValueOnce(json(429, { code: 60203 }));
    expect(await twilioVerifyStart("+972500000001", "sms", 5000)).toEqual({ ok: false, error: "rate" });
    fetchMock.mockResolvedValueOnce(json(400, { code: 60200 }));
    expect(await twilioVerifyStart("+972500000001", "sms", 5000)).toEqual({ ok: false, error: "invalid" });
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await twilioVerifyStart("+972500000001", "sms", 5000)).toEqual({ ok: false, error: "failed" });
    delete process.env.TWILIO_VERIFY_SERVICE_SID;
    expect(await twilioVerifyStart("+972500000001", "sms", 5000)).toEqual({ ok: false, error: "failed" });
  });

  it("check: approved, wrong (still pending), expired (404), failed (5xx)", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { status: "approved" }));
    expect(await twilioVerifyCheck("+972500000001", "123456", 5000)).toBe("approved");
    expect(formOf(fetchMock.mock.calls[0][1] as RequestInit).get("Code")).toBe("123456");
    expect(fetchMock.mock.calls[0][0]).toBe("https://verify.twilio.com/v2/Services/VA1/VerificationCheck");
    fetchMock.mockResolvedValueOnce(json(200, { status: "pending" }));
    expect(await twilioVerifyCheck("+972500000001", "000000", 5000)).toBe("wrong");
    fetchMock.mockResolvedValueOnce(json(404, { code: 20404, message: "not found" }));
    expect(await twilioVerifyCheck("+972500000001", "000000", 5000)).toBe("expired");
    fetchMock.mockResolvedValueOnce(json(500, {}));
    expect(await twilioVerifyCheck("+972500000001", "000000", 5000)).toBe("failed");
  });
});
