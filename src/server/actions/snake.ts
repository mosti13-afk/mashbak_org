"use server";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { getViewer } from "@/lib/session";
import { LOOKAHEAD, MAX_TICKS, MAX_TURNS, W, H, replay, spawnCells, type Turn } from "@/lib/snake";
import { hit } from "@/server/auth/rate-limit";
import { snakeBite, snakeBoard, snakeFinish, snakeOpen, snakeOpenRun, snakeStart, type BoardLine, type OpenRun } from "@/server/snake";

// Snake on the old phone (migration 0057). A ranked run is for an active member registered for the event that has the
// game. The server keeps the run's seed and hands out where the next people appear (spawn cells) a few at a time: on
// each person collected the browser sends the turns so far, the server replays them, checks the time it took and
// hands out the next cells. Those turns are then fixed: the end must continue them, and every person collected must
// have been checked as it happened. So a run cannot be planned offline or sped up; it has to be played live.

export type SnakeStart =
  | { ok: true; runId: string; spawns: number[] }
  | { ok: false; reason: "guest" | "pending" | "not_registered" | "limit" | "closed" | "busy" };

export type SnakeBite = { ok: true; spawns: number[] } | { ok: false; reason: "invalid" | "time" | "closed" };

export type SnakeEnd =
  | { ok: true; score: number; best: number | null; place: number | null; board: BoardLine[] }
  | { ok: false; reason: "guest" | "closed" | "invalid" | "time" };

/** Enough spawn cells for any run: one per person and one per bonus, and the field holds W x H. */
const ALL_SPAWNS = 2 * W * H + 2 * LOOKAHEAD;
const MAX_RUN_MS = 3 * 60 * 60_000;
/** A busy phone's clock may run a little ahead of the server's: 5% slack below the game's own pace. */
const PACE = 0.95;

export async function startSnake(): Promise<SnakeStart> {
  const v = await getViewer();
  if (!v) return { ok: false, reason: "guest" };
  if (v.status !== "active") return { ok: false, reason: "pending" };
  if (!snakeOpen()) return { ok: false, reason: "closed" };
  if (!(await hit(`snake:${v.id}`, 120, 3600))) return { ok: false, reason: "busy" };
  const seed = randomInt(1, 2 ** 31);
  const r = await snakeStart(v.id, seed);
  if (!r.id) return { ok: false, reason: r.reason === "limit" ? "limit" : "not_registered" };
  return { ok: true, runId: r.id, spawns: spawnCells(seed, 1 + LOOKAHEAD) };
}

const TurnsSchema = z.array(z.tuple([z.number().int().min(1).max(MAX_TICKS), z.number().int().min(0).max(3)])).max(MAX_TURNS);
const Step = z.object({ runId: z.uuid(), ticks: z.number().int().min(0).max(MAX_TICKS), turns: TurnsSchema });

/** The new turns continue the ones already fixed at the last bite. */
const continues = (fixed: Turn[], turns: Turn[]) => fixed.length <= turns.length && fixed.every(([t, d], i) => turns[i][0] === t && turns[i][1] === d);

type Checked = { vId: string; run: OpenRun; turns: Turn[]; ticks: number; runId: string; repeat: boolean };

/**
 * The shared checks of a bite and an end. `repeat` marks a bite sent again for the step already checked (its answer
 * was lost on the way), so the browser can retry a bite on a weak connection.
 */
async function check(input: unknown, kind: "bite" | "end"): Promise<Checked | { error: "guest" | "invalid" | "closed" }> {
  const p = Step.safeParse(input);
  if (!p.success) return { error: "invalid" };
  const v = await getViewer();
  if (!v || v.status !== "active") return { error: "guest" };
  if (!snakeOpen()) return { error: "closed" };
  const run = await snakeOpenRun(v.id, p.data.runId);
  if (!run) return { error: "invalid" };
  const turns = p.data.turns as Turn[];
  if (!continues(run.turns, turns)) return { error: "invalid" };
  const lastBite = run.bites.at(-1)?.[0] ?? 0;
  const repeat = kind === "bite" && run.bites.length > 0 && p.data.ticks === lastBite && turns.length === run.turns.length;
  // A bite comes after the last one checked; an end may come on the same step (quitting right after a bite).
  if (!repeat && (kind === "bite" ? p.data.ticks <= lastBite : p.data.ticks < lastBite)) return { error: "invalid" };
  return { vId: v.id, run, turns, ticks: p.data.ticks, runId: p.data.runId, repeat };
}

/** A person collected: replay to this step, check the pace, fix the turns and hand out the next spawn cells. */
export async function biteSnake(input: { runId: string; ticks: number; turns: Turn[] }): Promise<SnakeBite> {
  const c = await check(input, "bite");
  if ("error" in c) return { ok: false, reason: c.error === "closed" ? "closed" : "invalid" };
  const { run } = c;
  if (c.repeat) return { ok: true, spawns: spawnCells(run.seed, Math.max(run.revealed, 1 + LOOKAHEAD)) };
  const allowed = Math.max(run.revealed, 1 + LOOKAHEAD);
  const r = replay(spawnCells(run.seed, ALL_SPAWNS), c.turns, c.ticks);
  if (!r || r.ended || !r.ate || r.eaten !== run.bites.length + 1 || r.used > allowed) return { ok: false, reason: "invalid" };
  const took = Date.now() - run.startedAt.getTime();
  if (took < r.minMs * PACE || took > MAX_RUN_MS) return { ok: false, reason: "time" };
  const revealed = Math.max(allowed, r.used + LOOKAHEAD);
  if (!(await snakeBite(c.vId, c.runId, c.turns, revealed, [c.ticks, took]))) return { ok: false, reason: "invalid" };
  return { ok: true, spawns: spawnCells(run.seed, revealed) };
}

/**
 * The end of a run: replay it all; it counts when every person in it was checked live and the pace holds. A run may
 * end with the snake still alive (the player quit): stopping early never adds points, so it scores as it stands.
 */
export async function finishSnake(input: { runId: string; ticks: number; turns: Turn[] }): Promise<SnakeEnd> {
  const c = await check(input, "end");
  if ("error" in c) return { ok: false, reason: c.error };
  const { run } = c;
  const allowed = Math.max(run.revealed, 1 + LOOKAHEAD);
  const r = replay(spawnCells(run.seed, ALL_SPAWNS), c.turns, c.ticks);
  if (!r || r.eaten !== run.bites.length || r.used > allowed) {
    await snakeFinish(c.vId, c.runId, 0, c.ticks, c.turns);
    return { ok: false, reason: "invalid" };
  }
  const took = Date.now() - run.startedAt.getTime();
  const fair = took >= r.minMs * PACE && took <= MAX_RUN_MS;
  // A run outside the limits is closed with no score, so the same record cannot be sent again.
  await snakeFinish(c.vId, c.runId, fair ? r.score : 0, r.ticks, c.turns);
  if (!fair) return { ok: false, reason: "time" };
  const board = await snakeBoard(c.vId);
  const me = board.find((l) => l.isMe) ?? null;
  return { ok: true, score: r.score, best: me?.score ?? null, place: me?.place ?? null, board };
}
