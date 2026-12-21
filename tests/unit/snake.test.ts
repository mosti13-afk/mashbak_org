import { describe, expect, it } from "vitest";
import { BONUS_EVERY, FOOD_POINTS, H, LOOKAHEAD, PER_LEVEL, W, canTurn, level, newSnake, ready, replay, spawnCells, step, stepMs, type Dir, type Snake, type Turn } from "@/lib/snake";

// Snake on the old phone (/snake, Mustafa 21 Dec 2026): the engine the browser plays and the server replays to score
// a run for the scoreboard. Where people appear comes from spawn cells the server hands out a few at a time.

/** A simple player: heads for the bonus or the person, avoiding walls and its own body where it can. */
export function play(spawns: number[], maxTicks = 5000): { s: Snake; turns: Turn[] } {
  const s = newSnake(spawns);
  const turns: Turn[] = [];
  while (s.alive && s.tick < maxTicks && ready(s)) {
    const hx = s.body[0] % W, hy = Math.floor(s.body[0] / W);
    const t = s.bonus ?? s.food, tx = t % W, ty = Math.floor(t / W);
    const want: Dir[] = [];
    if (tx > hx) want.push(1); if (tx < hx) want.push(3); if (ty > hy) want.push(2); if (ty < hy) want.push(0);
    const safe = (d: Dir) => {
      const x = hx + [0, 1, 0, -1][d], y = hy + [-1, 0, 1, 0][d], c = y * W + x;
      return x >= 0 && x < W && y >= 0 && y < H && !s.walls.includes(c) && !s.body.slice(0, -1).includes(c);
    };
    const pick = ([...want, 0, 1, 2, 3] as Dir[]).find((d) => (d === s.dir || canTurn(s, d)) && safe(d));
    const turn = pick !== undefined && pick !== s.dir && canTurn(s, pick) ? pick : undefined;
    step(s, turn);
    if (turn !== undefined) turns.push([s.tick, turn]);
  }
  return { s, turns };
}
const ALL = (seed: number) => spawnCells(seed, 2 * W * H + 2 * LOOKAHEAD);

describe("snake engine", () => {
  it("is the same game for the same spawn cells, and different seeds give different cells", () => {
    const a = play(ALL(12345)), b = play(ALL(12345));
    expect(a.s.score).toBe(b.s.score);
    expect(a.s.body).toEqual(b.s.body);
    expect(new Set(Array.from({ length: 20 }, (_, i) => spawnCells(i + 1, 1)[0])).size).toBeGreaterThan(5);
  });

  it("ends on the edge when nobody turns, with the person never under the snake", () => {
    const s = newSnake(ALL(99));
    expect(s.body).not.toContain(s.food);
    while (s.alive) step(s);
    expect(s.tick).toBe(W - 7); // the head starts at x = 7 heading right
  });

  it("ignores a reverse turn and a turn into the same direction", () => {
    const s = newSnake(ALL(5));
    expect(canTurn(s, 3)).toBe(false);
    expect(canTurn(s, 1)).toBe(false);
    step(s, 3);
    expect(s.dir).toBe(1);
  });

  it("scores 10 a person, brings the bonus every fifth, speeds up, and raises walls from level 3", () => {
    // The simple player dies early on some fields: take its best of 60 seeds.
    const s = Array.from({ length: 60 }, (_, i) => play(ALL(i + 1)).s).sort((a, b) => b.eaten - a.eaten)[0];
    expect(s.eaten).toBeGreaterThan(2 * PER_LEVEL);
    expect(s.score).toBeGreaterThanOrEqual(s.eaten * FOOD_POINTS);
    expect(s.walls.length).toBeGreaterThan(0);
    expect(level(2 * PER_LEVEL)).toBe(3);
    expect(stepMs(0)).toBeGreaterThan(stepMs(10));
    expect(BONUS_EVERY).toBe(5);
  });

  it("raises walls only when the level goes up, never within two cells of the head", () => {
    const s = newSnake(ALL(3));
    s.body = [2 * W + 2, 2 * W + 1, 2 * W]; // heading right along row 2, where the level 3 bar stands (x 4 to 8)
    s.dir = 1;
    s.food = 2 * W + 3;
    s.eaten = 2 * PER_LEVEL - 1;
    step(s);
    expect(s.last).toBe("level");
    expect(s.walls).not.toContain(2 * W + 4);
    expect(s.walls).not.toContain(2 * W + 5);
    expect(s.walls).toContain(2 * W + 6);
    // Past level 4 another eight people raise nothing.
    const t = newSnake(ALL(4));
    t.food = t.body[0] + 1;
    t.eaten = 4 * PER_LEVEL - 1;
    step(t);
    expect(t.last).toBe("food");
    expect(t.walls).toEqual([]);
  });

  it("cannot step without enough spawn cells: the browser waits for the server", () => {
    const s = newSnake(spawnCells(3, 1 + LOOKAHEAD));
    expect(ready(s)).toBe(true);
    const short = newSnake(spawnCells(3, 2));
    expect(ready(short)).toBe(false);
  });
});

describe("server replay of a recorded run", () => {
  it("finds the same score the browser saw, for many seeds", () => {
    for (const seed of [1, 7, 42, 31337, 2 ** 31 - 2]) {
      const { s, turns } = play(ALL(seed));
      const r = replay(ALL(seed), turns, s.tick);
      expect(r, String(seed)).toMatchObject({ score: s.score, ticks: s.tick, eaten: s.eaten, ended: !s.alive });
      expect(r!.minMs).toBeGreaterThanOrEqual(s.tick * 70);
      expect(r!.used).toBe(s.used);
    }
  });

  it("does not trust a record that runs on, a malformed turn, or one needing cells not handed out", () => {
    const { s, turns } = play(ALL(777));
    expect(replay(ALL(777), turns, s.tick + 5)).toBeNull();
    expect(replay(ALL(777), turns, 0)).toBeNull();
    expect(replay(ALL(777), [[3, 0], [3, 1]], 10)).toBeNull();
    expect(replay(ALL(777), [[2, 4 as Dir]], 10)).toBeNull();
    expect(replay(ALL(777), [[20, 0]], 10)).toBeNull();
    expect(replay(spawnCells(777, 2), turns, s.tick)).toBeNull(); // only two cells known: the run needs more
  });
});
