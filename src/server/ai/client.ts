import "server-only";
import Anthropic, { betaRefusalFallbackMiddleware } from "@anthropic-ai/sdk";
import type { Messages } from "@anthropic-ai/sdk/resources/messages";
import { AnthropicVertex } from "@anthropic-ai/vertex-sdk";
import { AI_FAKE, AI_PROVIDER, ANTHROPIC_API_KEY, ANTHROPIC_FALLBACK_MODEL, APP_ENV, GOOGLE_CLOUD_PROJECT, VERTEX_REGION } from "@/lib/env";

// Claude for Mashbakni (docs/plans/M5.md decision 10). Two providers behind one interface, chosen by AI_PROVIDER:
// - "vertex" (default, D12): Claude on Vertex AI, auth by Application Default Credentials (the Cloud Run service account
//   with Vertex AI User), no key; configured when GOOGLE_CLOUD_PROJECT is set.
// - "anthropic": the Anthropic API directly with ANTHROPIC_API_KEY (Secret Manager), the fallback while Google denies
//   Vertex quota for Claude on this project; configured when the key is set.
// Same model id (ANTHROPIC_MODEL, bare "claude-sonnet-5-5" on both), same request shape, same budget and cost accounting
// (AI_PRICES; first-party prices may differ from Vertex's, set the AI_PRICE_* variables if they do).
// aiMode() is frozen: B's channelStatus imports it.

export type AiMode = "on" | "fake" | "off";
export type AiProvider = "vertex" | "anthropic";

/** The selected provider has its configuration (Vertex: GOOGLE_CLOUD_PROJECT; Anthropic: ANTHROPIC_API_KEY). */
export function aiConfigured(): boolean {
  return AI_PROVIDER === "anthropic" ? ANTHROPIC_API_KEY !== "" : GOOGLE_CLOUD_PROJECT !== "";
}

/** fake when AI_FAKE=1 in test or local (env.ts guards the environment); on when the selected provider is configured;
 *  else off. */
export function aiMode(): AiMode {
  if (AI_FAKE) return "fake";
  return aiConfigured() ? "on" : "off";
}

/** The part of the SDK both providers share and Mashbakni uses (AnthropicVertex has no batches; we need none). */
export interface AiClient {
  readonly provider: AiProvider;
  readonly messages: Pick<Messages, "create" | "stream">;
}

let client: AiClient | null = null;
let testClient: AiClient | null = null;

/** Refusal fallback only when a second model is enabled (decision 10; ANTHROPIC_FALLBACK_MODEL empty by default). */
const middleware = () => (ANTHROPIC_FALLBACK_MODEL ? [betaRefusalFallbackMiddleware([{ model: ANTHROPIC_FALLBACK_MODEL }])] : []);

/** The shared client for the selected provider; throws when aiMode() !== "on". The SDK's own retries stay at 2
 *  (429 and 5xx); callers pass a signal for their time cap. */
export function aiClient(): AiClient {
  if (testClient) return testClient;
  if (aiMode() !== "on") throw new Error(`ai: ${AI_PROVIDER} is not configured`);
  if (!client) {
    if (AI_PROVIDER === "anthropic") {
      // apiKey given explicitly so no other credential source (ANTHROPIC_AUTH_TOKEN, a CLI profile) is ever picked up.
      const sdk = new Anthropic({ apiKey: ANTHROPIC_API_KEY, middleware: middleware() });
      client = { provider: "anthropic", messages: sdk.messages };
    } else {
      const sdk = new AnthropicVertex({ projectId: GOOGLE_CLOUD_PROJECT, region: VERTEX_REGION, middleware: middleware() });
      client = { provider: "vertex", messages: sdk.messages };
    }
  }
  return client;
}

/** Tests only (APP_ENV=test): replace the client with a stub (the real call path without network); undefined restores. */
export function __setAiClientForTest(c?: AiClient): void {
  if (APP_ENV !== "test") throw new Error("__setAiClientForTest outside APP_ENV=test");
  testClient = c ?? null;
}
