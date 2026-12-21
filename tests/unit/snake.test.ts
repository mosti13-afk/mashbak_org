import { describe, expect, it } from "vitest";
import { BONUS_EVERY, BONUS_TICKS, FOOD_POINTS, H, W, canTurn, newSnake, replay, step, stepMs, type Dir, type Snake, type Turn } from "@/lib/snake";

// Snake on the old phone (/snake, Mustafa 21 Dec 2026): the engine the browser plays and the server replays to score
// a member's run for the scoreboard.

/** A simple player: heads for the bonus or the food, avoiding walls and its own body where it can. */
function play(seed: number, maxTicks = 5000): { s: Snake; turns: Turn[] } {
  const s = newSnake(seed);
  const turns: Turn[] = [];
  const at = (c: number) => [c % W, Math.floor(c / W)];
  while (s.alive && s.tick < maxTicks) {
    const [hx, hy] = at(s.body[0]);
    const [tx, ty] = at(s.bonus ?? s.food);
    const want: Dir[] = [];
    if (tx > hx) want.push(1); if (tx < hx) want.push(3); if (ty > hy) want.push(2); if (ty < hy) want.push(0);
    const safe = (d: Dir) => {
      const x = hx + [0, 1, 0, -1][d], y = hy + [-1, 0, 1, 0][d];
      return x >= 0 && x < W && y >= 0 && y < H && !s.body.slice(0, -1).includes(y * W + x);
    };
    const pick = [...want, 0, 1, 2, 3].find((d) => (d === s.dir || canTurn(s, d as Dir)) && safe(d as Dir)) as Dir | undefined;
    const turn = pick !== undefined && pick !== s.dir && canTurn(s, pick) ? pick : undefined;
    step(s, turn);
    if (turn !== undefined) turns.push([s.tick, turn]);
  }
  return { s, turns };
}

describe("snake engine", () => {
  it("is the same game for the same seed", () => {
    const a = play(12345), b = play(12345);
    expect(a.s.score).toBe(b.s.score);
    expect(a.s.tick).toBe(b.s.tick);
    expect(a.s.body).toEqual(b.s.body);
    expect(new Set(Array.from({ length: 20 }, (_, i) => newSnake(i + 1).food)).size).toBeGreaterThan(5); // seeds differ
  });

  it("ends on a wall when nobody turns, with the food never under the snake", () => {
    const s = newSnake(99);
    expect(s.body).not.toContain(s.food);
    while (s.alive) step(s);
    expect(s.tick).toBe(W - 7); // head starts at x = 7 heading right
  });

  it("ignores a reverse turn and a turn into the same direction", () => {
    const s = newSnake(5);
    expect(canTurn(s, 3)).toBe(false);
    expect(canTurn(s, 1)).toBe(false);
    step(s, 3);
    expect(s.dir).toBe(1);
    expect(s.alive).toBe(true);
  });

  it("scores food at 10, brings the signal bonus after every fifth bite, and speeds up", () => {
    const { s } = play(2024);
    expect(s.eaten).toBeGreaterThan(BONUS_EVERY);
    expect(s.score).toBeGreaterThanOrEqual(s.eaten * FOOD_POINTS);
    expect((s.score - s.eaten * FOOD_POINTS) % 2).toBe(0);
    expect(stepMs(0)).toBeGreaterThan(stepMs(10));
    expect(stepMs(1000)).toBe(70);
    expect(BONUS_TICKS).toBeGreaterThan(0);
  });
});

describe("server replay of a recorded run", () => {
  it("finds the same score the browser saw, for many seeds", () => {
    for (const seed of [1, 7, 42, 31337, 2 ** 31 - 2]) {
      const { s, turns } = play(seed);
      const r = replay(seed, turns, s.tick);
      expect(r, String(seed)).not.toBeNull();
      expect(r).toMatchObject({ score: s.score, ticks: s.tick, eaten: s.eaten, ended: !s.alive });
      expect(r!.minMs).toBeGreaterThanOrEqual(s.tick * 70);
    }
  });

  it("does not trust a record that stops early or runs on, or a malformed turn", () => {
    const { s, turns } = play(777);
    expect(s.alive).toBe(false);
    expect(replay(777, turns, s.tick + 5)).toBeNull(); // steps after the end
    expect(replay(777, turns, 0)).toBeNull();
    expect(replay(777, [[3, 0], [3, 1]], 10)).toBeNull(); // two turns on one step
    expect(replay(777, [[2, 4 as Dir]], 10)).toBeNull();
    expect(replay(777, [[20, 0]], 10)).toBeNull(); // a turn after the last step
    const short = replay(777, turns.filter(([t]) => t <= 10), 10);
    expect(short?.ended).toBe(false); // stopping early: the run is not over, the server does not count it
  });
});
