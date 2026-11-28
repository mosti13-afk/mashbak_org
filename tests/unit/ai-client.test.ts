import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Decision 10 and the direct-provider addition: AI_PROVIDER picks Vertex (default) or the Anthropic API; aiMode() is "on"
// when the selected provider is configured, "fake" with AI_FAKE in test or local, else "off". The SDK constructors are
// replaced by fakes that record their options: no network.
const made = vi.hoisted(() => ({ anthropic: [] as unknown[], vertex: [] as unknown[] }));
vi.mock("@anthropic-ai/sdk", () => {
  class Anthropic { messages = { create: vi.fn(), stream: vi.fn() }; constructor(o: unknown) { made.anthropic.push(o); } }
  return { default: Anthropic, betaRefusalFallbackMiddleware: vi.fn(() => "fallback-mw") };
});
vi.mock("@anthropic-ai/vertex-sdk", () => ({
  AnthropicVertex: class { messages = { create: vi.fn(), stream: vi.fn() }; constructor(o: unknown) { made.vertex.push(o); } },
}));

const CLEAR = { AI_FAKE: "", AI_PROVIDER: "", ANTHROPIC_API_KEY: "", GOOGLE_CLOUD_PROJECT: "", ANTHROPIC_FALLBACK_MODEL: "", APP_ENV: "test" };
async function load(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries({ ...CLEAR, ...env })) vi.stubEnv(k, v);
  return import("@/server/ai/client");
}

describe("AI client selection (decision 10)", () => {
  beforeEach(() => { made.anthropic.length = 0; made.vertex.length = 0; });
  afterEach(() => vi.unstubAllEnvs());

  it("is off with nothing configured, and aiClient() throws", async () => {
    const c = await load({});
    expect(c.aiMode()).toBe("off");
    expect(() => c.aiClient()).toThrow(/not configured/);
  });

  it("Vertex by default: on with GOOGLE_CLOUD_PROJECT, ADC (no key), region global", async () => {
    const c = await load({ GOOGLE_CLOUD_PROJECT: "proj-1" });
    expect(c.aiMode()).toBe("on");
    const client = c.aiClient();
    expect(client.provider).toBe("vertex");
    expect(made.vertex).toEqual([{ projectId: "proj-1", region: "global", middleware: [] }]);
    expect(made.anthropic).toHaveLength(0);
    expect(c.aiClient()).toBe(client); // one shared client
  });

  it("an Anthropic key alone does not switch Vertex on", async () => {
    const c = await load({ ANTHROPIC_API_KEY: "sk-test" });
    expect(c.aiMode()).toBe("off");
  });

  it("AI_PROVIDER=anthropic: on with ANTHROPIC_API_KEY, the key passed explicitly", async () => {
    const c = await load({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-test", GOOGLE_CLOUD_PROJECT: "proj-1" });
    expect(c.aiMode()).toBe("on");
    expect(c.aiClient().provider).toBe("anthropic");
    expect(made.anthropic).toEqual([{ apiKey: "sk-test", middleware: [] }]);
    expect(made.vertex).toHaveLength(0);
  });

  it("AI_PROVIDER=anthropic without a key is off, even with a Vertex project", async () => {
    const c = await load({ AI_PROVIDER: "anthropic", GOOGLE_CLOUD_PROJECT: "proj-1" });
    expect(c.aiMode()).toBe("off");
  });

  it("an unknown AI_PROVIDER means Vertex", async () => {
    const c = await load({ AI_PROVIDER: "openai", GOOGLE_CLOUD_PROJECT: "proj-1" });
    expect(c.aiClient().provider).toBe("vertex");
  });

  it("fake wins in test and local, never in staging or production", async () => {
    expect((await load({ AI_FAKE: "1" })).aiMode()).toBe("fake");
    expect((await load({ AI_FAKE: "1", APP_ENV: "local", GOOGLE_CLOUD_PROJECT: "p" })).aiMode()).toBe("fake");
    expect((await load({ AI_FAKE: "1", APP_ENV: "staging" })).aiMode()).toBe("off");
    expect((await load({ AI_FAKE: "1", APP_ENV: "production", AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k" })).aiMode()).toBe("on");
  });

  it("wires the refusal fallback middleware only when ANTHROPIC_FALLBACK_MODEL is set, on both providers", async () => {
    (await load({ GOOGLE_CLOUD_PROJECT: "p", ANTHROPIC_FALLBACK_MODEL: "claude-opus-5-5" })).aiClient();
    (await load({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k", ANTHROPIC_FALLBACK_MODEL: "claude-opus-5-5" })).aiClient();
    expect(made.vertex[0]).toMatchObject({ middleware: ["fallback-mw"] });
    expect(made.anthropic[0]).toMatchObject({ middleware: ["fallback-mw"] });
  });

  it("__setAiClientForTest only in APP_ENV=test", async () => {
    const c = await load({});
    const stub = { provider: "anthropic" as const, messages: { create: vi.fn(), stream: vi.fn() } as never };
    c.__setAiClientForTest(stub);
    expect(c.aiClient()).toBe(stub);
    c.__setAiClientForTest();
    await expect((async () => (await load({ APP_ENV: "staging" })).__setAiClientForTest(stub))()).rejects.toThrow(/APP_ENV=test/);
  });
});
