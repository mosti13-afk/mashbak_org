import "server-only";
import type { Turn } from "@/lib/snake";
import { withViewer } from "@/server/db";

// The members' Snake scoreboard (migration 0057). Reads and writes go through the database functions, as the viewer.

/** Runs count until the evening before the conference (Thu 14 Jan 2027, 23:59 Jerusalem); the winner is named there. */
export const SNAKE_CLOSES_AT = new Date("2027-01-14T23:59:59+02:00");
export const snakeOpen = (now = new Date()) => now < SNAKE_CLOSES_AT;

export type BoardLine = {
  place: number;
  score: number;
  name: { ar: string; en: string };
  /** Admins only: the full name, to reach the winner. */
  fullName: { ar: string; en: string } | null;
  isMe: boolean;
};

type Row = { place: string; score: number; short_ar: string; short_en: string; full_ar: string | null; full_en: string | null; is_me: boolean };

export async function snakeBoard(viewerId: string | null, top = 10): Promise<BoardLine[]> {
  return withViewer(viewerId, async (c) =>
    (await c.query<Row>("select * from public.snake_board($1)", [top])).rows.map((r) => ({
      place: Number(r.place),
      score: r.score,
      name: { ar: r.short_ar || r.short_en, en: r.short_en || r.short_ar },
      fullName: r.full_ar !== null || r.full_en !== null ? { ar: r.full_ar || r.full_en || "", en: r.full_en || r.full_ar || "" } : null,
      isMe: r.is_me,
    })));
}

export async function snakeStart(viewerId: string, seed: number): Promise<string | null> {
  return withViewer(viewerId, async (c) => (await c.query<{ id: string | null }>("select public.snake_start($1) as id", [seed])).rows[0]?.id ?? null);
}

export async function snakeOpenRun(viewerId: string, runId: string): Promise<{ seed: number; startedAt: Date } | null> {
  return withViewer(viewerId, async (c) => {
    const r = (await c.query<{ seed: string; started_at: Date }>("select * from public.snake_open_run($1)", [runId])).rows[0];
    return r ? { seed: Number(r.seed), startedAt: new Date(r.started_at) } : null;
  });
}

export async function snakeFinish(viewerId: string, runId: string, score: number, ticks: number, turns: Turn[]): Promise<boolean> {
  return withViewer(viewerId, async (c) =>
    (await c.query<{ ok: boolean }>("select public.snake_finish($1, $2, $3, $4::jsonb) as ok", [runId, score, ticks, JSON.stringify(turns)])).rows[0]?.ok === true);
}
