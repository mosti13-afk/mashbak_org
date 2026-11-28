import { describe, expect, it, vi } from "vitest";
import { classifyMetaError, metaDriver } from "@/server/notify/providers/meta";

// D3, docs/plans/M5.md decision 3: the Meta Cloud API driver against an injected fetch (never the real API).
const cfg = { token: "test-token", phoneNumberId: "1234567890", version: "v27.0" };
const msg = { to: "+972500000001", name: "mashbak_connection_request", lang: "ar", params: ["يوسف", "Lina"], timeoutMs: 5000 };
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const graphError = (code: number, message = "Error") => ({ error: { code, message, type: "OAuthException" } });

describe("metaDriver request", () => {
  it("posts one template message with positional body parameters and captures the wamid", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(200, { messages: [{ id: "wamid.ABC" }] }));
    const r = await metaDriver({ ...cfg, fetchImpl }).send(msg);
    expect(r).toEqual({ status: "sent", providerMessageId: "wamid.ABC" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v27.0/1234567890/messages");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer test-token");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body as string)).toEqual({
      messaging_product: "whatsapp", to: "972500000001", type: "template",
      template: {
        name: "mashbak_connection_request", language: { code: "ar" },
        components: [{ type: "body", parameters: [{ type: "text", text: "يوسف" }, { type: "text", text: "Lina" }] }],
      },
    });
  });

  it("sends the same Graph call to Dualhook's runtime when the host says so (D90)", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(200, { messages: [{ id: "wamid.DH" }] }));
    const r = await metaDriver({ ...cfg, token: "dh_live_test", version: "v25.0", host: "api.dualhook.com", fetchImpl }).send(msg);
    expect(r).toEqual({ status: "sent", providerMessageId: "wamid.DH" });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.dualhook.com/v25.0/1234567890/messages");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer dh_live_test");
  });

  it("leaves components out for a template without parameters and keeps the language code", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(200, { messages: [{ id: "wamid.X" }] }));
    await metaDriver({ ...cfg, fetchImpl }).send({ ...msg, name: "mashbak_custom", lang: "he", params: [] });
    const body = JSON.parse((fetchImpl.mock.calls[0][1] as RequestInit).body as string);
    expect(body.template).toEqual({ name: "mashbak_custom", language: { code: "he" } });
  });

  it("a 2xx without a readable body is still sent (no id)", async () => {
    const fetchImpl = vi.fn(async () => new Response("not json", { status: 200 }));
    expect(await metaDriver({ ...cfg, fetchImpl }).send(msg)).toEqual({ status: "sent" });
  });
});

describe("metaDriver outcomes (decision 3)", () => {
  const send = (res: Response | (() => Promise<Response>)) =>
    metaDriver({ ...cfg, fetchImpl: vi.fn(async () => (typeof res === "function" ? res() : res)) }).send(msg);

  it("HTTP 429 with Retry-After is throttled with the wait", async () => {
    expect(await send(json(429, graphError(80007, "Rate limit"), { "retry-after": "120" }))).toMatchObject({ status: "throttled", retryAfterSec: 120 });
  });
  it.each([130429, 131056, 80007, 4])("Meta throughput code %i is throttled", async (code) => {
    expect((await send(json(400, graphError(code)))).status).toBe("throttled");
  });
  it.each([132001, 131026, 131051, 100, 190, 132015])("permanent code %i is failed at once", async (code) => {
    const r = await send(json(400, graphError(code, "Template name does not exist in the translation")));
    expect(r.status).toBe("failed");
    expect(r).toMatchObject({ error: expect.stringMatching(new RegExp(`^meta ${code}: `)) });
  });
  it("HTTP 500 is retry", async () => {
    expect((await send(json(500, graphError(131000, "Something went wrong")))).status).toBe("retry");
  });
  it("a fetch that rejects before sending (connection refused, DNS) is retry", async () => {
    const refused = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    expect((await send(() => Promise.reject(refused))).status).toBe("retry");
    const dns = Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
    expect((await send(() => Promise.reject(dns))).status).toBe("retry");
  });
  it("a fetch aborted or reset after the request left is unknown (never retried, decision 3)", async () => {
    const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    expect((await send(() => Promise.reject(timeout))).status).toBe("unknown");
    const reset = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
    expect((await send(() => Promise.reject(reset))).status).toBe("unknown");
  });
  it("errors carry no phone numbers (lesson j)", async () => {
    const r = await send(json(400, graphError(131026, "Message undeliverable to 972500000001")));
    expect(JSON.stringify(r)).not.toMatch(/972500000001/);
  });
});

describe("classifyMetaError (pure)", () => {
  it("an unknown 4xx is failed and a body that is not an object is classified by status", () => {
    expect(classifyMetaError(400, graphError(131009), null).status).toBe("failed");
    expect(classifyMetaError(503, "oops", null).status).toBe("retry");
    expect(classifyMetaError(429, null, null)).toMatchObject({ status: "throttled", retryAfterSec: undefined });
  });
});
