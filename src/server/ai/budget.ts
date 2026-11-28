import "server-only";
import { AI_DAILY_LIMIT, AI_MONTHLY_CAP_USD, AI_PRICES } from "@/lib/env";
import { withService } from "@/server/db";
import { aiMode, type AiMode } from "./client";

// Mashbakni limits and the monthly budget (a warning since 28 Nov 2026, not a stop), kept in the app
// (docs/plans/M5.md decision 11, Q21). Every AI call reserves first under an advisory lock per month, then settles. ai_calls is service-only for writes (rls-m5); admins read it.
// No conversation content is stored (Q22 B): ids, counts, cost, latency and an error code only.

export type AiKind = "chat" | "pitch" | "profile";
export interface AiUsage { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }
export type ReserveResult = { ok: true; callId: string } | { ok: false; reason: "off" | "duplicate" | "daily" };

/** USD held per call until it settles (decision 11). */
export const RESERVE_USD: Record<AiKind, number> = { chat: 0.06, pitch: 0.02, profile: 0.02 };
const KINDS = new Set<string>(["chat", "pitch", "profile"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Jerusalem day and month of `now` (default the database clock), computed in SQL (decision 11). */
const CLOCK = `with t as (select (coalesce($1::timestamptz, now()) at time zone 'Asia/Jerusalem') as l)
  select (select l from t)::date::text as day, date_trunc('month', (select l from t))::date::text as month`;
/** Month spend: settled cost plus open reservations at their reserved amount (stale ones included, decision 11). */
const SPENT = `coalesce(sum(case when status = 'reserved' then reserved_usd else coalesce(cost_usd, 0) end), 0)::float8`;

let overWarned = "";
let nearWarned = "";

/** One WARNING a day once a month's spend reaches 80% of the cap (AI-17). */
function warnNearCap(month: string, spent: number): void {
  const today = new Date().toISOString().slice(0, 10);
  if (nearWarned === today) return;
  nearWarned = today;
  console.warn(JSON.stringify({ severity: "WARNING", message: "ai.cap 80%", month, spentUsd: Math.round(spent * 100) / 100, capUsd: AI_MONTHLY_CAP_USD }));
}

export async function reserveAiCall(memberId: string, kind: AiKind, requestId: string, now?: Date): Promise<ReserveResult> {
  if (!KINDS.has(kind)) throw new Error(`ai: unknown kind ${String(kind)}`); // lesson k
  if (aiMode() === "off") return { ok: false, reason: "off" };
  if (!UUID.test(requestId)) throw new Error("ai: requestId must be a uuid");
  const reserve = RESERVE_USD[kind];
  const r = await withService(async (c) => {
    const { day, month } = (await c.query<{ day: string; month: string }>(CLOCK, [now ?? null])).rows[0];
    // One reservation at a time per month, so concurrent calls never overshoot the cap (decision 11).
    await c.query("select pg_advisory_xact_lock(hashtext('ai:' || $1))", [month]);
    if ((await c.query("select 1 from ai_calls where id = $1", [requestId])).rowCount) return { ok: false as const, reason: "duplicate" as const };
    // Failed calls do not count against the day (lesson e); refused ones do.
    const used = (await c.query<{ n: number }>(
      "select count(*)::int as n from ai_calls where member_id = $1 and day = $2 and kind = $3 and status <> 'failed'",
      [memberId, day, kind],
    )).rows[0].n;
    if (used >= AI_DAILY_LIMIT[kind]) return { ok: false as const, reason: "daily" as const };
    const spent = (await c.query<{ usd: number }>(`select ${SPENT} as usd from ai_calls where month = $1`, [month])).rows[0].usd;
    // Product decision 28 Nov 2026 (Mostafa): the monthly cap is a budget line, not a switch. Past it Mashbakni keeps
    // answering and the team is warned (one ERROR a day, which the production alert emails); the per-member day limit
    // above still holds. The only hard ceiling left is a spend limit on the Claude key, if one is set in the Claude Console.
    const over = spent + reserve > AI_MONTHLY_CAP_USD + 1e-9;
    if (!over && spent + reserve >= AI_MONTHLY_CAP_USD * 0.8) warnNearCap(month, spent);
    const ins = await c.query(
      `insert into ai_calls (id, member_id, kind, day, month, reserved_usd, created_at)
       values ($1, $2, $3, $4, $5, $6, coalesce($7::timestamptz, now())) on conflict (id) do nothing`,
      [requestId, memberId, kind, day, month, reserve, now ?? null],
    );
    if (!ins.rowCount) return { ok: false as const, reason: "duplicate" as const };
    return { ok: true as const, callId: requestId, over, month, spent };
  });
  if (r.ok && r.over) {
    // One ERROR a day while the month is over budget (review 16 Nov 2026, AI-17: the production alert fires on error
    // logs, so Mohammad and the team mailbox hear of it).
    const today = new Date().toISOString().slice(0, 10);
    if (overWarned !== today) {
      overWarned = today;
      console.error(JSON.stringify({ severity: "ERROR", message: "ai.cap reached, still answering", month: r.month, spentUsd: Math.round(r.spent * 100) / 100, capUsd: AI_MONTHLY_CAP_USD }));
    }
  }
  return r.ok ? { ok: true, callId: r.callId } : { ok: false, reason: r.reason };
}

/** Error codes only (lesson j): lowercase letters, digits and ":_.-", at most 64 characters. */
const safeCode = (e: string | undefined) => (e === undefined ? null : /^[a-z0-9_:.-]{1,64}$/.test(e) ? e : "other");
const int = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.round(n)) : null);

/** Settles a reservation: done or refused with tokens and cost, or failed. Never throws (called from finally blocks). */
export async function finishAiCall(
  callId: string, r: { status: "done" | "refused" | "failed"; usage?: AiUsage; latencyMs: number; error?: string },
): Promise<void> {
  if (!["done", "refused", "failed"].includes(r.status)) throw new Error(`ai: unknown status ${String(r.status)}`); // lesson k
  const u = r.usage;
  try {
    await withService((c) =>
      c.query(
        `update ai_calls set status = $2, cost_usd = $3, input_tokens = $4, output_tokens = $5, cache_read_tokens = $6,
                cache_write_tokens = $7, latency_ms = $8, error = $9, finished_at = now()
          where id = $1 and status = 'reserved'`,
        [callId, r.status, u ? Math.round(costUsd(u) * 10_000) / 10_000 : null, int(u?.input_tokens), int(u?.output_tokens),
          int(u?.cache_read_input_tokens), int(u?.cache_creation_input_tokens), int(r.latencyMs), safeCode(r.error)],
      ),
    );
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "ai.finish failed", callId, error: (e as { code?: string }).code ?? "db" }));
  }
}

/** Pure, AI_PRICES (USD per million tokens). input_tokens excludes cache reads and writes (they are billed apart). */
export function costUsd(u: AiUsage): number {
  const n = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
  return (n(u.input_tokens) * AI_PRICES.in + n(u.output_tokens) * AI_PRICES.out
    + n(u.cache_read_input_tokens) * AI_PRICES.cacheRead + n(u.cache_creation_input_tokens) * AI_PRICES.cacheWrite) / 1_000_000;
}

/** The admin AI card (D8, CL-15): mode, paused (a chat reservation no longer fits under the cap), month-to-date cost,
 *  chat messages today, and this month's refused and failed calls (flagged issues; codes are in ai_calls.error). */
export async function aiStatus(): Promise<{ mode: AiMode; paused: boolean; monthUsd: number; capUsd: number; today: number; refused: number; failed: number }> {
  const mode = aiMode();
  const s = await withService(async (c) => {
    const { day, month } = (await c.query<{ day: string; month: string }>(CLOCK, [null])).rows[0];
    return (await c.query<{ usd: number; today: number; refused: number; failed: number }>(
      `select ${SPENT} as usd,
              (count(*) filter (where day = $2 and kind = 'chat' and status <> 'failed'))::int as today,
              (count(*) filter (where status = 'refused'))::int as refused,
              (count(*) filter (where status = 'failed'))::int as failed
         from ai_calls where month = $1`,
      [month, day],
    )).rows[0];
  });
  const monthUsd = Math.round(s.usd * 10_000) / 10_000;
  return {
    mode, paused: mode !== "off" && monthUsd + RESERVE_USD.chat > AI_MONTHLY_CAP_USD + 1e-9, monthUsd, capUsd: AI_MONTHLY_CAP_USD,
    today: s.today, refused: s.refused, failed: s.failed,
  };
}
