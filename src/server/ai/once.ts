import "server-only";
import type { Message, MessageCreateParamsNonStreaming } from "@anthropic-ai/sdk/resources/messages";
import { costUsd, finishAiCall, reserveAiCall, type AiKind, type AiUsage } from "./budget";
import { aiClient, aiMode } from "./client";
import { FAKE_USAGE } from "./fake";
import { errorCode, logCall } from "./http";

// One-shot AI calls (referral draft and profile writer, decision 16): reserve, call within 20 s, settle, never throw.
// null means "use the template": AI off, a refused reservation (daily, cap, duplicate), timeout, error or refusal.

export const ONCE_TIMEOUT_MS = 20_000;

export type OnceResult<T> = { value: T } | null;

/** In fake mode `fake()` stands in for the model. `read` turns the message into a value, or null (bad output; settled
 *  as failed with `badCode`). */
export async function aiOnce<T>(o: {
  kind: Exclude<AiKind, "chat">; memberId: string; requestId: string;
  params: () => MessageCreateParamsNonStreaming; read: (m: Message) => T | null; fake: () => T; badCode?: (m: Message) => string;
}): Promise<OnceResult<T>> {
  const mode = aiMode();
  if (mode === "off") return null;
  const r = await reserveAiCall(o.memberId, o.kind, o.requestId);
  if (!r.ok) return null;
  const started = Date.now();
  let status: "done" | "refused" | "failed" = "failed";
  let usage: AiUsage | undefined;
  let error: string | undefined;
  let stop: string | null = null;
  try {
    if (mode === "fake") {
      usage = FAKE_USAGE;
      status = "done";
      stop = "end_turn";
      return { value: o.fake() };
    }
    const m = await aiClient().messages.create(o.params(), { signal: AbortSignal.timeout(ONCE_TIMEOUT_MS) });
    usage = m.usage;
    stop = m.stop_reason;
    if (m.stop_reason === "refusal") {
      status = "refused";
      error = `refusal:${m.stop_details?.category ?? "none"}`;
      return null;
    }
    const value = o.read(m);
    // Tokens were spent: a bad answer still counts (status done) but carries a code the admin card can show.
    status = "done";
    if (value === null) {
      error = o.badCode?.(m) ?? "bad_output";
      return null;
    }
    return { value };
  } catch (e) {
    error = errorCode(e) === "aborted" ? "timeout" : errorCode(e);
    return null;
  } finally {
    const latencyMs = Date.now() - started;
    await finishAiCall(r.callId, { status, usage, latencyMs, error });
    logCall({ callId: r.callId, kind: o.kind, mode, provider: mode === "on" ? aiClient().provider : undefined, stop, usage, latencyMs,
      costUsd: usage ? Math.round(costUsd(usage) * 10_000) / 10_000 : undefined, error, status });
  }
}

/** The text blocks of a message, joined and trimmed. */
export const textOf = (m: Message) => m.content.map((c) => (c.type === "text" ? c.text : "")).join("").trim();
