import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
// The contest closes on 14 Jan 2027; the tests set it open or closed themselves, so they keep passing after that date.
const contest = vi.hoisted(() => ({ open: true }));
vi.mock("@/server/snake", async (orig) => ({ ...(await orig<typeof import("@/server/snake")>()), snakeOpen: () => contest.open }));

import { getViewer } from "@/lib/session";
import type { Profile } from "@/lib/types";
import { H, W, canTurn, newSnake, step, type Dir, type Turn } from "@/lib/snake";
import { finishSnake, startSnake } from "@/server/actions/snake";
import { closePools } from "@/server/db";
import { snakeBoard } from "@/server/snake";
import { as, cleanupSince, dbNow, makeMember, service } from "./helpers";

// Snake with the members' scoreboard (/snake, Mustafa 21 Dec 2026, migration 0057): only active members' runs are
// recorded, the server replays the turns to find the score, and the public board shows short names.

const viewer = vi.mocked(getViewer);
const signIn = (id: string, status = "active", role = "member") => viewer.mockResolvedValue({ id, role, status } as Profile);
let start: Date;

beforeAll(async () => { start = await dbNow(); });
afterAll(async () => { await cleanupSince(start); await closePools(); });

/** Plays a seed to the end with a player that heads for the food, as the browser would record it. */
function play(seed: number) {
  const s = newSnake(seed);
  const turns: Turn[] = [];
  while (s.alive && s.tick < 3000) {
    const hx = s.body[0] % W, hy = Math.floor(s.body[0] / W), tx = s.food % W, ty = Math.floor(s.food / W);
    const want: Dir[] = [];
    if (tx > hx) want.push(1); if (tx < hx) want.push(3); if (ty > hy) want.push(2); if (ty < hy) want.push(0);
    const safe = (d: Dir) => {
      const x = hx + [0, 1, 0, -1][d], y = hy + [-1, 0, 1, 0][d];
      return x >= 0 && x < W && y >= 0 && y < H && !s.body.slice(0, -1).includes(y * W + x);
    };
    const pick = ([...want, 0, 1, 2, 3] as Dir[]).find((d) => (d === s.dir || canTurn(s, d)) && safe(d));
    const turn = pick !== undefined && pick !== s.dir ? pick : undefined;
    step(s, turn);
    if (turn !== undefined) turns.push([s.tick, turn]);
  }
  return { score: s.score, ticks: s.tick, turns };
}

/** Moves a run's start back, as if the game had been played for `ms`. */
const playedFor = (runId: string, ms: number) => service("update snake_runs set started_at = now() - make_interval(secs => $2::float / 1000) where id = $1", [runId, ms]);

describe("snake runs", () => {
  it("records a member's run with the score the server finds by replaying it", async () => {
    const m = await makeMember({ name: "Rana Haddad Khoury" });
    signIn(m);
    const st = await startSnake();
    expect(st.ok).toBe(true);
    if (!st.ok) return;
    const game = play(st.seed);
    expect(game.score).toBeGreaterThan(0);
    await playedFor(st.runId, game.ticks * 140);
    const end = await finishSnake({ runId: st.runId, ticks: game.ticks, turns: game.turns });
    expect(end).toMatchObject({ ok: true, score: game.score, best: game.score });
    if (!end.ok) return;
    const line = end.board.find((l) => l.isMe);
    expect(line).toMatchObject({ score: game.score, name: { en: "Rana K." }, fullName: null });
    // The same record cannot be sent twice.
    expect(await finishSnake({ runId: st.runId, ticks: game.ticks, turns: game.turns })).toEqual({ ok: false, reason: "invalid" });
  });

  it("does not count a run played faster than the game allows, pauses included, or one older than three hours", async () => {
    const m = await makeMember();
    signIn(m);
    for (const [ms, pausedMs] of [[100, 0], [60 * 60_000, 60 * 60_000 - 1000], [4 * 60 * 60_000, 0]]) {
      const st = await startSnake();
      if (!st.ok) throw new Error("start");
      const game = play(st.seed);
      await playedFor(st.runId, ms);
      expect(await finishSnake({ runId: st.runId, ticks: game.ticks, turns: game.turns, pausedMs })).toEqual({ ok: false, reason: "time" });
    }
    expect((await snakeBoard(m)).some((l) => l.isMe)).toBe(false);
  });

  it("counts an honest run with a long pause, and keeps its turns for an admin to replay", async () => {
    const m = await makeMember();
    signIn(m);
    const st = await startSnake();
    if (!st.ok) throw new Error("start");
    const game = play(st.seed);
    await playedFor(st.runId, game.ticks * 140 + 20 * 60_000);
    expect(await finishSnake({ runId: st.runId, ticks: game.ticks, turns: game.turns, pausedMs: 20 * 60_000 })).toMatchObject({ ok: true, score: game.score });
    const row = (await service<{ turns: unknown }>("select turns from snake_runs where id = $1", [st.runId])).rows[0];
    expect(row.turns).toEqual(game.turns);
  });

  it("after the contest closes no run starts or finishes", async () => {
    const m = await makeMember();
    signIn(m);
    const st = await startSnake();
    if (!st.ok) throw new Error("start");
    contest.open = false;
    try {
      expect(await startSnake()).toEqual({ ok: false, reason: "closed" });
      const game = play(st.seed);
      expect(await finishSnake({ runId: st.runId, ticks: game.ticks, turns: game.turns })).toEqual({ ok: false, reason: "closed" });
    } finally {
      contest.open = true;
    }
  });

  it("rejects a record that does not end the game, and another member's run", async () => {
    const a = await makeMember(), b = await makeMember();
    signIn(a);
    const st = await startSnake();
    if (!st.ok) throw new Error("start");
    const game = play(st.seed);
    await playedFor(st.runId, game.ticks * 140);
    expect(await finishSnake({ runId: st.runId, ticks: 3, turns: [] })).toEqual({ ok: false, reason: "invalid" });
    signIn(b);
    expect(await finishSnake({ runId: st.runId, ticks: game.ticks, turns: game.turns })).toEqual({ ok: false, reason: "invalid" });
  });

  it("starts runs only for active members", async () => {
    viewer.mockResolvedValue(null);
    expect(await startSnake()).toEqual({ ok: false, reason: "guest" });
    signIn(await makeMember({ status: "pending" }), "pending");
    expect(await startSnake()).toEqual({ ok: false, reason: "pending" });
    // The database refuses too, whatever the app thinks.
    const p = await makeMember({ status: "pending" });
    expect((await as<{ id: string | null }>(p, "select public.snake_start(5) as id")).rows[0].id).toBeNull();
    expect((await as<{ id: string | null }>(null, "select public.snake_start(5) as id")).rows[0].id).toBeNull();
  });

  it("the board: best run per member, short names for everyone, full names for admins, nothing readable directly", async () => {
    const m = await makeMember({ name: "Sami Odeh" });
    const r1 = (await service<{ id: string }>("insert into snake_runs (member_id, seed, finished_at, score, ticks) values ($1, 1, now(), 90000, 10) returning id", [m])).rows[0].id;
    await service("insert into snake_runs (member_id, seed, finished_at, score, ticks) values ($1, 2, now(), 50, 10)", [m]);
    expect(r1).toBeTruthy();
    const pub = await snakeBoard(null);
    const mine = pub.filter((l) => l.score === 90000);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ place: 1, name: { en: "Sami O." }, fullName: null, isMe: false });
    expect(pub.some((l) => l.score === 50 && l.name.en === "Sami O.")).toBe(false);
    const admin = await makeMember({ role: "admin" });
    expect((await snakeBoard(admin)).find((l) => l.score === 90000)?.fullName).toEqual({ ar: "Sami Odeh", en: "Sami Odeh" });
    // A suspended member leaves the board.
    await service("update profiles set status = 'suspended' where id = $1", [m]);
    expect((await snakeBoard(null)).some((l) => l.score === 90000)).toBe(false);
    expect((await as(await makeMember(), "select * from snake_runs")).rows).toEqual([]); // no policies: nothing to read directly
  });

  it("short names: first word and the first letter of the last", async () => {
    const q = async (n: string) => (await service<{ s: string }>("select public.snake_short_name($1) as s", [n])).rows[0].s;
    expect(await q("مصطفى بكري")).toBe("مصطفى ب.");
    expect(await q("  Lina  ")).toBe("Lina");
    expect(await q("")).toBe("");
  });
});
