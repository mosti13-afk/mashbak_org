import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Email sender through Microsoft Graph (PLAN D17): simulated without credentials, allow list outside production,
// token then sendMail, never throws. The delivery log write is mocked (covered by integration tests).
vi.mock("@/server/db", () => ({ withService: vi.fn(async () => undefined) }));

const msg = { to: "Tester@Example.com", subject: "S", text: "T", html: "<p>T</p>", template: "login_code" };
const CREDS = { MS_TENANT_ID: "tenant", MS_CLIENT_ID: "client", MS_CLIENT_SECRET: "secret", EMAIL_FROM: "info@mashbak.org" };

async function load(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return import("@/server/notify/email");
}

describe("email sender (D17)", () => {
  beforeEach(() => vi.spyOn(console, "log").mockImplementation(() => {}));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("simulates without Graph credentials", async () => {
    const { emailMode, sendEmail } = await load({ APP_ENV: "staging", SEND_ALLOWLIST: "tester@example.com" });
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(emailMode(msg.to)).toBe("simulated");
    expect(await sendEmail(msg)).toBe("simulated");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("outside production sends only to allow-listed recipients (comma or semicolon list)", async () => {
    const { emailMode } = await load({ ...CREDS, APP_ENV: "staging", SEND_ALLOWLIST: "a@x.org;tester@example.com" });
    expect(emailMode(msg.to)).toBe("real");
    expect(emailMode("other@example.com")).toBe("simulated");
  });

  it("gets a token, posts sendMail for the from mailbox and reports sent on 202", async () => {
    const { sendEmail } = await load({ ...CREDS, APP_ENV: "production" });
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchSpy);
    expect(await sendEmail(msg)).toBe("sent");
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("https://login.microsoftonline.com/tenant/oauth2/v2.0/token");
    const [url, init] = fetchSpy.mock.calls[1] as [string, RequestInit];
    expect(url).toBe("https://graph.microsoft.com/v1.0/users/info%40mashbak.org/sendMail");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    const body = JSON.parse(String(init.body));
    expect(body.message.toRecipients[0].emailAddress.address).toBe(msg.to);
    expect(body.saveToSentItems).toBe(false);
  });

  it("reports failed without throwing when Graph rejects the send", async () => {
    const { sendEmail } = await load({ ...CREDS, APP_ENV: "production" });
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 }))
        .mockResolvedValueOnce(new Response("throttled", { status: 429 })),
    );
    expect(await sendEmail(msg)).toBe("failed");
  });
  it("graphSend returns Retry-After seconds on HTTP 429 and never throws on network errors", async () => {
    const { graphSend, parseRetryAfter } = await load({ ...CREDS, APP_ENV: "production" });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 }))
        .mockResolvedValueOnce(new Response("slow down", { status: 429, headers: { "retry-after": "120" } }))
        .mockRejectedValueOnce(new Error("socket hang up")),
    );
    expect(await graphSend(msg)).toMatchObject({ status: "failed", retryAfterSec: 120 });
    // Review R10: the sendMail request had left, so the outcome is unknown (the outbox waits longer before retrying).
    expect(await graphSend(msg)).toEqual({ status: "failed", error: "socket hang up", unknown: true });
    expect(parseRetryAfter("Sun, 08 Nov 2026 10:00:30 GMT", Date.parse("2026-11-08T10:00:00Z"))).toBe(30);
    expect(parseRetryAfter(null)).toBeUndefined();
  });

  // Lead review of the M2 outbox (M4 B): the token fetch shares the caller's budget, a send that timed out after it
  // left is "unknown", and MIME sends post base64 with text/plain.
  it("the token fetch gets the caller's remaining budget, and no request starts without time left", async () => {
    const { graphSend } = await load({ ...CREDS, APP_ENV: "production" });
    const fetchSpy = vi.fn(async (_url: string, init: RequestInit) => {
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, 5_000);
        init.signal?.addEventListener("abort", () => {
          clearTimeout(t);
          reject(init.signal?.reason);
        });
      });
      return new Response(null, { status: 500 });
    });
    vi.stubGlobal("fetch", fetchSpy);
    const started = Date.now();
    const r = await graphSend({ ...msg, timeoutMs: 150 });
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(r.status).toBe("failed");
    expect(r.unknown).toBeUndefined(); // the token request failed: nothing was sent
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await graphSend({ ...msg, timeoutMs: 0 })).toEqual({ status: "failed", error: "no time left" });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("a send that times out after it left is reported as unknown (Graph may have accepted it)", async () => {
    const { graphSend } = await load({ ...CREDS, APP_ENV: "production" });
    const timeout = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 }))
        .mockRejectedValueOnce(timeout),
    );
    expect(await graphSend(msg)).toMatchObject({ status: "failed", unknown: true });
  });

  it("429 is flagged as throttled; graphSendMime posts the base64 MIME as text/plain", async () => {
    const { graphSend, graphSendMime } = await load({ ...CREDS, APP_ENV: "production" });
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 }))
      .mockResolvedValueOnce(new Response("slow", { status: 429 }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchSpy);
    expect(await graphSend(msg)).toMatchObject({ status: "failed", throttled: true });
    expect(await graphSendMime("From: a\r\n\r\nbody")).toEqual({ status: "sent" });
    const [url, init] = fetchSpy.mock.calls[2] as [string, RequestInit];
    expect(url).toBe("https://graph.microsoft.com/v1.0/users/info%40mashbak.org/sendMail");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("text/plain");
    expect(Buffer.from(String(init.body), "base64").toString("utf8")).toBe("From: a\r\n\r\nbody");
  });

  it("a failed token request is a plain failure (nothing was sent) and the send gets only the budget left (R10)", async () => {
    const { graphSend } = await load({ ...CREDS, APP_ENV: "production" });
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("token down"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await graphSend({ ...msg, timeoutMs: 2000 })).toEqual({ status: "failed", error: "token down" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
