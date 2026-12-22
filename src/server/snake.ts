import "server-only";
import type { Turn } from "@/lib/snake";
import { withViewer } from "@/server/db";

// The Snake scoreboard (migration 0057). Reads and writes go through the database functions, as the viewer.

/** Runs count until the evening before the conference (Thu 14 Jan 2027, 23:59 Jerusalem); the winner is named there. */
export const SNAKE_CLOSES_AT = new Date("2027-01-14T23:59:59+02:00");
export const snakeOpen = (now = new Date()) => now < SNAKE_CLOSES_AT;
/** Ranked runs a member may start on one Jerusalem day; after that the game is practice only. */
export const RANKED_PER_DAY = 25;

export type BoardLine = {
  place: number;
  score: number;
  name: { ar: string; en: string };
  /** Admins only: the full name, to reach the winner, and the run to replay. */
  fullName: { ar: string; en: string } | null;
  runId: string | null;
  isMe: boolean;
};

type Row = { place: string; score: number; short_ar: string; short_en: string; full_ar: string | null; full_en: string | null; is_me: boolean; run_id: string | null };

export async function snakeBoard(viewerId: string | null, top = 10): Promise<BoardLine[]> {
  return withViewer(viewerId, async (c) =>
    (await c.query<Row>("select * from public.snake_board($1)", [top])).rows.map((r) => ({
      place: Number(r.place),
      score: r.score,
      name: { ar: r.short_ar || r.short_en, en: r.short_en || r.short_ar },
      fullName: r.full_ar !== null || r.full_en !== null ? { ar: r.full_ar || r.full_en || "", en: r.full_en || r.full_ar || "" } : null,
      runId: r.run_id,
      isMe: r.is_me,
    })));
}

/** The event the viewer's registration opens the game for, or null. */
export async function snakeMyEvent(viewerId: string): Promise<string | null> {
  return withViewer(viewerId, async (c) => (await c.query<{ id: string | null }>("select public.snake_my_event() as id")).rows[0]?.id ?? null);
}

/** The event that has the game (for the way in), or null. */
export async function snakeEvent(): Promise<string | null> {
  return withViewer(null, async (c) => (await c.query<{ id: string | null }>("select public.snake_event() as id")).rows[0]?.id ?? null);
}

export async function snakeLeftToday(viewerId: string): Promise<number> {
  return withViewer(viewerId, async (c) => (await c.query<{ n: number }>("select public.snake_left_today($1) as n", [RANKED_PER_DAY])).rows[0]?.n ?? 0);
}

export async function snakeStart(viewerId: string, seed: number): Promise<{ id: string | null; reason: string }> {
  return withViewer(viewerId, async (c) => (await c.query<{ id: string | null; reason: string }>("select * from public.snake_start($1, $2)", [seed, RANKED_PER_DAY])).rows[0]);
}

export type OpenRun = { seed: number; startedAt: Date; revealed: number; turns: Turn[]; bites: [number, number][] };

export async function snakeOpenRun(viewerId: string, runId: string): Promise<OpenRun | null> {
  return withViewer(viewerId, async (c) => {
    const r = (await c.query<{ seed: string; started_at: Date; revealed: number; turns: Turn[]; bites: [number, number][] }>(
      "select * from public.snake_open_run($1)", [runId])).rows[0];
    return r ? { seed: Number(r.seed), startedAt: new Date(r.started_at), revealed: r.revealed, turns: r.turns, bites: r.bites } : null;
  });
}

export async function snakeBite(viewerId: string, runId: string, turns: Turn[], revealed: number, bite: [number, number]): Promise<boolean> {
  return withViewer(viewerId, async (c) =>
    (await c.query<{ ok: boolean }>("select public.snake_bite($1, $2::jsonb, $3, $4::jsonb) as ok", [runId, JSON.stringify(turns), revealed, JSON.stringify(bite)])).rows[0]?.ok === true);
}

export async function snakeFinish(viewerId: string, runId: string, score: number, ticks: number, turns: Turn[]): Promise<boolean> {
  return withViewer(viewerId, async (c) =>
    (await c.query<{ ok: boolean }>("select public.snake_finish($1, $2, $3, $4::jsonb) as ok", [runId, score, ticks, JSON.stringify(turns)])).rows[0]?.ok === true);
}

export type RunReview = { seed: number; turns: Turn[]; bites: [number, number][]; ticks: number | null; score: number | null; startedAt: string; finishedAt: string | null; runsTotal: number };

/** Admins only (the database checks): a run with its seed, to replay it. */
export async function snakeRunForReview(viewerId: string, runId: string): Promise<RunReview | null> {
  return withViewer(viewerId, async (c) => {
    const r = (await c.query<{ seed: string; turns: Turn[]; bites: [number, number][]; ticks: number | null; score: number | null; started_at: Date; finished_at: Date | null; runs_total: number }>(
      "select * from public.snake_run_for_review($1)", [runId])).rows[0];
    return r ? { seed: Number(r.seed), turns: r.turns, bites: r.bites, ticks: r.ticks, score: r.score, startedAt: new Date(r.started_at).toISOString(), finishedAt: r.finished_at ? new Date(r.finished_at).toISOString() : null, runsTotal: r.runs_total } : null;
  });
}
