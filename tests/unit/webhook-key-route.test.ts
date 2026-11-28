import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/notify/webhook", () => ({ handleMetaWebhook: vi.fn() }));

import { GET } from "@/app/api/webhooks/whatsapp/[key]/route";

// PLAN D90: the Dualhook webhook route answers Meta's subscription check only with the right path key and verify token.
const KEY = "k".repeat(48);
const ctx = (key: string) => ({ params: Promise.resolve({ key }) });
const req = (q: Record<string, string>) => new Request(`https://mashbak.org/api/webhooks/whatsapp/x?${new URLSearchParams(q)}`);
const check = (o: Partial<Record<"token" | "challenge", string>> = {}) =>
  req({ "hub.mode": "subscribe", "hub.verify_token": o.token ?? "verify-me", "hub.challenge": o.challenge ?? "1158201444" });

describe("GET /api/webhooks/whatsapp/[key]", () => {
  beforeEach(() => {
    vi.stubEnv("WHATSAPP_VIA", "dualhook");
    vi.stubEnv("WHATSAPP_WEBHOOK_PATH_KEY", KEY);
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "verify-me");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("echoes the check code with the right key and token, digits or a relay's letters", async () => {
    const r = await GET(check(), ctx(KEY));
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("1158201444");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await (await GET(check({ challenge: "aB3_x-9.Z" }), ctx(KEY))).text()).toBe("aB3_x-9.Z");
  });
  it("403 for a wrong token or a check code that is not plain", async () => {
    expect((await GET(check({ token: "nope" }), ctx(KEY))).status).toBe(403);
    expect((await GET(check({ challenge: "<script>" }), ctx(KEY))).status).toBe(403);
  });
  it("404 for a wrong key, or when the route is off", async () => {
    expect((await GET(check(), ctx("k".repeat(47)))).status).toBe(404);
    vi.stubEnv("WHATSAPP_VIA", "");
    expect((await GET(check(), ctx(KEY))).status).toBe(404);
  });
});
