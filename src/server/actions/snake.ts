"use server";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { getViewer } from "@/lib/session";
import { MAX_TICKS, MAX_TURNS, replay, type Turn } from "@/lib/snake";
import { hit } from "@/server/auth/rate-limit";
import { snakeBoard, snakeFinish, snakeOpen, snakeOpenRun, snakeStart, type BoardLine } from "@/server/snake";

// Snake on the old phone (migration 0057). A run counts for the scoreboard only for an active member: the server gives
// it a seed, and at the end replays the recorded turns from that seed (lib/snake.ts), so the score is the server's own.
// The run must also have taken at least as long as the game's speed allows (not a sped-up clock), and end within
// three hours of its start. Pauses are allowed (the game pauses by itself when the tab is hidden). The turns are kept
// with the run, so an admin can replay the top runs before the winner is named: the seed is known to the browser, so
// a script could plan a run offline, and only a person can tell such a run from real play.

export type SnakeStart =
  | { ok: true; runId: string; seed: number }
  | { ok: false; reason: "guest" | "pending" | "closed" | "busy" };

export type SnakeEnd =
  | { ok: true; score: number; best: number | null; place: number | null; board: BoardLine[] }
  | { ok: false; reason: "guest" | "closed" | "invalid" | "time" };

const MAX_RUN_MS = 3 * 60 * 60_000;

export async function startSnake(): Promise<SnakeStart> {
  const v = await getViewer();
  if (!v) return { ok: false, reason: "guest" };
  if (v.status !== "active") return { ok: false, reason: "pending" };
  if (!snakeOpen()) return { ok: false, reason: "closed" };
  if (!(await hit(`snake:${v.id}`, 150, 3600))) return { ok: false, reason: "busy" };
  const seed = randomInt(1, 2 ** 31);
  const runId = await snakeStart(v.id, seed);
  return runId ? { ok: true, runId, seed } : { ok: false, reason: "pending" };
}

const Finish = z.object({
  runId: z.uuid(),
  ticks: z.number().int().min(1).max(MAX_TICKS),
  turns: z.array(z.tuple([z.number().int().min(1).max(MAX_TICKS), z.number().int().min(0).max(3)])).max(MAX_TURNS),
  pausedMs: z.number().int().min(0).max(MAX_RUN_MS).default(0),
});

export async function finishSnake(input: { runId: string; ticks: number; turns: Turn[]; pausedMs?: number }): Promise<SnakeEnd> {
  const p = Finish.safeParse(input);
  if (!p.success) return { ok: false, reason: "invalid" };
  const v = await getViewer();
  if (!v || v.status !== "active") return { ok: false, reason: "guest" };
  if (!snakeOpen()) return { ok: false, reason: "closed" };
  const run = await snakeOpenRun(v.id, p.data.runId);
  if (!run) return { ok: false, reason: "invalid" };
  const r = replay(run.seed, p.data.turns as Turn[], p.data.ticks);
  if (!r || !r.ended) return { ok: false, reason: "invalid" };
  const took = Date.now() - run.startedAt.getTime();
  // Played time is the time since the start less the pauses; a little slack for the clock of a busy phone.
  const fair = took - p.data.pausedMs >= r.minMs * 0.95 && took <= MAX_RUN_MS;
  // A run outside the time limits is closed with no score, so the same record cannot be sent again.
  await snakeFinish(v.id, p.data.runId, fair ? r.score : 0, r.ticks, p.data.turns as Turn[]);
  if (!fair) return { ok: false, reason: "time" };
  const board = await snakeBoard(v.id);
  const me = board.find((l) => l.isMe) ?? null;
  return { ok: true, score: r.score, best: me?.score ?? null, place: me?.place ?? null, board };
}
