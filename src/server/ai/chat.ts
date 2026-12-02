import "server-only";
import type { MessageParam, Usage } from "@anthropic-ai/sdk/resources/messages";
import { locales, type Locale } from "@/i18n/config";
import { assistantDict } from "@/i18n/member";
import { repo } from "@/lib/data";
import { ANTHROPIC_MODEL } from "@/lib/env";
import guidance from "@/i18n/messages/guidance.json";
import jobPage from "@/i18n/messages/job-page.json";
import { encodePrefs, fromTemplate, prefsBefore, prefsChange, prefsFromText, prefsOf, type JobPrefsPatch } from "@/lib/job-prefs";
import type { ChatRequest } from "@/lib/schemas/ai";
import type { Profile } from "@/lib/types";
import { costUsd, finishAiCall, reserveAiCall, type AiUsage } from "./budget";
import { countTopic } from "./topics";
import { aiClient, aiMode } from "./client";
import { FAKE_USAGE, fakeChatStream } from "./fake";
import { errorCode, logCall, NO_STORE } from "./http";
import { linkFilterStream } from "./links";
import { buildAssistantContext, conversationTexts, type AssistantContext } from "./prompt";

// POST /api/mashbakni after the guards (docs/plans/M5.md section 2 "Routes", decisions 10 to 13): reserve, build the
// grounded context, stream the answer as text through the link filter, settle in finally. Text deltas only; stop_reason
// is checked before anything else is read; refusal appends chat.refused; max_tokens and model_context_window_exceeded
// keep what streamed.
// PLAN D95 (Mostafa, 22 Nov 2026: "Mashbakni should learn about your preferences"; he chose "save by itself"): a work
// preference the member states in their newest message (region, work mode, job type, managing people) is saved to their
// own profile before the answer is built, so the answer already follows it. The server reads the member's own words
// (lib/job-prefs.ts, plain word matching); the model never writes to a profile, so nothing another member, a job or a
// company wrote can save anything: a question the app filled in for the member (it holds a job's title or a member's
// name) is never read for preferences, text inside quotation marks and long (pasted) messages are not read either.
// The header X-Mashbakni-Saved tells the page what was saved and what those kinds held before; it shows a note with
// "Undo" and a link to change it.

export const CHAT_TIMEOUT_MS = 90_000;
export type ChatLimit = "off" | "daily" | "cap" | "duplicate";

const TEXT = { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } as const;
/** Fake mode only: a question that asks for an About me gets the fake About me draft (e2e). */
const ABOUT_ASK = /نبذة|about me|תיאור/i;

/** The localized reply when the reservation is refused (header X-Mashbakni-Limit tells the page which). */
export function limitText(reason: ChatLimit, locale: Locale): string {
  const C = assistantDict[locale].chat;
  return { off: C.unavailable, daily: C.daily, cap: C.paused, duplicate: C.error }[reason];
}

/** Every notice text the chat can show, in the three languages (review 16 Nov 2026, AI-09). */
const NOTICES = locales.flatMap((l) => {
  const C = assistantDict[l].chat;
  return [C.error, C.refused, C.connection, C.daily, C.paused, C.unavailable];
}).filter((t) => t.trim().length > 0);

/**
 * The conversation as the model gets it (AI-09): an error or a refusal the page showed as answer text is taken out of
 * the assistant turns, so the model never reads its own error notice as something it said; a turn left empty is dropped
 * and two turns of the same speaker that then meet are joined.
 */
export function modelMessages(messages: { role: "user" | "assistant"; content: string }[]): MessageParam[] {
  const out: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of messages) {
    let content = m.content;
    if (m.role === "assistant") for (const n of NOTICES) content = content.split(n).join("");
    content = content.trim();
    if (!content) continue;
    const last = out[out.length - 1];
    if (last?.role === m.role) last.content = `${last.content}\n\n${content}`;
    else out.push({ role: m.role, content });
  }
  return out;
}

type Outcome = { stop: string | null; usage?: AiUsage; refused: boolean };

/** The provider's text deltas; resolves the outcome when the stream ends. Throws on abort or API errors. */
async function* modelText(ctx: AssistantContext, messages: MessageParam[], signal: AbortSignal, out: { result?: Outcome; partial?: () => AiUsage | undefined }) {
  const stream = aiClient().messages.stream({
    model: ANTHROPIC_MODEL,
    max_tokens: 4000,
    system: [{ type: "text", text: ctx.stable, cache_control: { type: "ephemeral" } }, { type: "text", text: ctx.member }],
    cache_control: { type: "ephemeral" }, // automatic caching of the conversation turns (decision 12)
    output_config: { effort: "low" },
    messages,
  }, { signal });
  out.partial = () => usageOf(stream.currentMessage?.usage);
  for await (const ev of stream) {
    if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
  }
  const final = await stream.finalMessage();
  out.result = { stop: final.stop_reason, usage: usageOf(final.usage), refused: final.stop_reason === "refusal" };
  if (final.stop_reason === "refusal") out.result.stop = `refusal:${final.stop_details?.category ?? "none"}`;
}

function usageOf(u: Usage | undefined): AiUsage | undefined {
  if (!u) return undefined;
  return { input_tokens: u.input_tokens, output_tokens: u.output_tokens, cache_read_input_tokens: u.cache_read_input_tokens, cache_creation_input_tokens: u.cache_creation_input_tokens };
}

async function* fakeText(ctx: AssistantContext, locale: Locale, about: boolean, signal: AbortSignal, out: { result?: Outcome }) {
  for await (const part of fakeChatStream(ctx, locale, { about })) {
    if (signal.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
    yield part;
  }
  out.result = { stop: "end_turn", usage: FAKE_USAGE, refused: false };
}

/** The app's own prefilled questions, in the three languages: they carry a job's title and company, or a member's name. */
const TEMPLATES = locales.flatMap((l) => [jobPage[l].ask, guidance[l].next.introAsk]);

/**
 * Saves the work preferences the member states in `message` when they differ from the profile, and returns what was
 * saved and what those kinds held before (null when nothing was saved). `prefilled`: the page says the message came
 * from a question the app filled in; such a message, or one that starts like one of those questions, saves nothing.
 * A failed save is logged by code and never stops the answer.
 */
export async function learnPrefs(viewer: Profile, message: string, prefilled = false): Promise<{ saved: JobPrefsPatch; before: JobPrefsPatch } | null> {
  if (prefilled || fromTemplate(message, TEMPLATES)) return null;
  const found = prefsFromText(message);
  const now = prefsOf(viewer);
  const change = found && prefsChange(now, found);
  if (!change) return null;
  try {
    await repo.updateProfile(viewer.id, change);
    return { saved: change, before: prefsBefore(now, change) };
  } catch (e) {
    console.warn(JSON.stringify({ severity: "WARNING", message: "ai.prefs_not_saved", error: errorCode(e) }));
    return null;
  }
}

export async function chatResponse(member: Profile, body: ChatRequest, reqSignal: AbortSignal): Promise<Response> {
  let viewer = member;
  const { locale } = body;
  const r = await reserveAiCall(viewer.id, "chat", body.requestId);
  if (!r.ok) return new Response(limitText(r.reason, locale), { status: 200, headers: { ...TEXT, "X-Mashbakni-Limit": r.reason } });
  const callId = r.callId;
  const mode = aiMode();
  const started = Date.now();
  const C = assistantDict[locale].chat;

  // The member's newest message (the schema makes the last one theirs)
  const asked = body.messages[body.messages.length - 1]?.content ?? "";
  // PLAN D113: the topic of the question is counted for the team (a word and a number; no text, no member)
  void countTopic(asked);
  const learned = await learnPrefs(viewer, asked, body.prefilled === true);
  const saved = learned?.saved ?? null;
  if (saved) viewer = { ...viewer, ...saved };
  const savedHeader: Record<string, string> = learned ? { "X-Mashbakni-Saved": `${encodePrefs(learned.saved)}|${encodePrefs(learned.before)}` } : {};

  let ctx: AssistantContext;
  try {
    // Ranked by every member message of the window, newest first (AI-04)
    ctx = await buildAssistantContext(viewer, locale, conversationTexts(body.messages), saved);
  } catch (e) {
    const error = errorCode(e);
    await finishAiCall(callId, { status: "failed", latencyMs: Date.now() - started, error: `context_${error}` });
    logCall({ callId, kind: "chat", mode, status: "failed", latencyMs: Date.now() - started, error: `context_${error}` });
    // AI-09: a notice, not an answer. The page shows any X-Mashbakni-Limit reply as a notice and keeps it out of the
    // history; "error" is not a limit, so the chat stays open. X-Mashbakni-Notice names it for the page.
    return new Response(C.error, { status: 200, headers: { ...TEXT, "X-Mashbakni-Limit": "error", "X-Mashbakni-Notice": "error", ...savedHeader } });
  }

  // One controller for the member's stop (request aborted or body cancelled) and the 90 s cap.
  const ac = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ac.abort(); }, CHAT_TIMEOUT_MS);
  const onAbort = () => ac.abort();
  reqSignal.addEventListener("abort", onAbort, { once: true });

  const out: { result?: Outcome; partial?: () => AiUsage | undefined } = {};
  const messages = modelMessages(body.messages);
  const source = mode === "fake" ? fakeText(ctx, locale, ABOUT_ASK.test(asked), ac.signal, out) : modelText(ctx, messages, ac.signal, out);
  let streamed = false;
  let settled = false;

  async function settle(error?: string) {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    reqSignal.removeEventListener("abort", onAbort);
    const res = out.result;
    const usage = res?.usage ?? out.partial?.();
    // A call that produced output (or was stopped by the member) counts; one that failed before any output does not (lesson e).
    const status = res?.refused ? "refused" : res || streamed || error === "aborted" ? "done" : "failed";
    const latencyMs = Date.now() - started;
    await finishAiCall(callId, { status, usage, latencyMs, error: res?.refused ? res.stop ?? "refusal" : error });
    logCall({ callId, kind: "chat", mode, provider: mode === "on" ? aiClient().provider : undefined, stop: res?.stop, usage, latencyMs,
      costUsd: usage ? Math.round(costUsd(usage) * 10_000) / 10_000 : undefined, error: res?.refused ? undefined : error, status });
  }

  const text = new ReadableStream<string>({
    async pull(controller) {
      try {
        const { done, value } = await source.next();
        if (!done) {
          if (value) { streamed = true; controller.enqueue(value); }
          return;
        }
        if (out.result?.refused) controller.enqueue(`${streamed ? "\n\n" : ""}${C.refused}`);
        await settle();
        controller.close();
      } catch (e) {
        const error = timedOut ? "timeout" : errorCode(e);
        if (error !== "aborted" || timedOut) controller.enqueue(`${streamed ? "\n\n" : ""}${C.error}`);
        await settle(error);
        controller.close();
      }
    },
    async cancel() {
      ac.abort();
      await source.return(undefined).catch(() => undefined);
      await settle("aborted");
    },
  });

  return new Response(text.pipeThrough(linkFilterStream(ctx.allowedLinks)).pipeThrough(new TextEncoderStream()), {
    status: 200, headers: { ...TEXT, "X-Accel-Buffering": "no", ...savedHeader },
  });
}
