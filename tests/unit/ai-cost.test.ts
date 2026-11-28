import { afterEach, describe, expect, it, vi } from "vitest";

// Decision 11: cost = input x in + output x out + cache reads x read + cache writes x write, USD per million tokens.
// The budget module's database calls are never reached here.
vi.mock("@/server/db", () => ({ withService: vi.fn() }));

async function load(env: Record<string, string> = {}) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return import("@/server/ai/budget");
}

describe("AI cost (decision 11)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the default Sonnet 5.5 prices: $2 in, $10 out, $0.20 cache read, $2.50 cache write", async () => {
    const { costUsd } = await load({ AI_PRICE_IN: "", AI_PRICE_OUT: "", AI_PRICE_CACHE_READ: "", AI_PRICE_CACHE_WRITE: "" });
    expect(costUsd({ input_tokens: 1_000_000, output_tokens: 0 })).toBeCloseTo(2, 10);
    expect(costUsd({ input_tokens: 0, output_tokens: 1_000_000 })).toBeCloseTo(10, 10);
    expect(costUsd({ input_tokens: 1200, output_tokens: 200, cache_read_input_tokens: 20_000, cache_creation_input_tokens: 4000 }))
      .toBeCloseTo((1200 * 2 + 200 * 10 + 20_000 * 0.2 + 4000 * 2.5) / 1e6, 12);
  });

  it("treats null and missing cache counts as zero", async () => {
    const { costUsd } = await load();
    expect(costUsd({ input_tokens: 500, output_tokens: 100, cache_read_input_tokens: null, cache_creation_input_tokens: null }))
      .toBeCloseTo((500 * 2 + 100 * 10) / 1e6, 12);
  });

  it("reads AI_PRICE_* overrides (regional Vertex or first-party prices)", async () => {
    const { costUsd } = await load({ AI_PRICE_IN: "2.2", AI_PRICE_OUT: "11", AI_PRICE_CACHE_READ: "0.22", AI_PRICE_CACHE_WRITE: "2.75" });
    expect(costUsd({ input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 1e6 })).toBeCloseTo(2.2 + 11 + 0.22 + 2.75, 10);
  });
});
