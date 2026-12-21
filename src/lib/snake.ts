/*
 * Snake on the old phone (conference campaign, Mustafa 21 Dec 2026). One deterministic engine for the browser and the
 * server: the browser plays it, the server replays the same turns to find the score, so a score typed into a request
 * never reaches the members' scoreboard.
 *
 * Where the next people appear comes from the server, a few at a time (a list of "spawn cells" from a secret seed),
 * so nobody can compute a whole run in advance: a program would have to play it live, at the game's speed, like a
 * person.
 *
 * The field is 20 x 10 cells, as on the old phones. Each person collected is worth 10. After every fifth one a signal
 * sign appears for BONUS_TICKS steps; caught in time it is worth 20 plus 2 for each step left. The snake speeds up with
 * each one, and at levels 3 and 4 walls rise in the field. The field's edge, the walls and the snake's own body end
 * the run.
 */

export const W = 20, H = 10;
export const FOOD_POINTS = 10;
export const BONUS_EVERY = 5;
export const BONUS_TICKS = 24;
export const PER_LEVEL = 8;
export const MAX_TICKS = 60_000;
export const MAX_TURNS = 20_000;
/** Spawn cells the browser holds ahead of time; one person (and maybe a bonus) uses one or two. */
export const LOOKAHEAD = 3;

/** 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3;
export type Cell = number; // y * W + x
export type Turn = [tick: number, dir: Dir];

export type Snake = {
  spawns: Cell[]; // spawn cells known so far (all of them on the server)
  used: number; // spawn cells consumed
  body: Cell[]; // head first
  walls: Cell[];
  dir: Dir;
  food: Cell; // -1: none (field full)
  bonus: Cell | null;
  bonusLeft: number;
  score: number;
  eaten: number;
  tick: number; // steps taken
  alive: boolean;
  last: "food" | "bonus" | "level" | null; // what the last step did, for the sound
};

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

/** Walls by level: two bars at level 3, and two short posts at level 4. */
const WALLS: Record<number, Cell[]> = {
  3: [...[4, 5, 6, 7, 8].map((x) => 2 * W + x), ...[11, 12, 13, 14, 15].map((x) => 7 * W + x)],
  4: [4 * W + 2, 5 * W + 2, 4 * W + 17, 5 * W + 17],
};

/** Seeded generator (mulberry32) for the spawn cells. The seed stays on the server. */
export function spawnCells(seed: number, n: number): Cell[] {
  let a = seed >>> 0;
  const out: Cell[] = [];
  for (let i = 0; i < n; i++) {
    let t = (a = (a + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    out.push(Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * W * H));
  }
  return out;
}

/** Whether the next step can run: it might need up to two spawn cells. The browser waits when this is false. */
export function ready(s: Snake): boolean {
  return s.spawns.length - s.used >= 2;
}

/** The next spawn cell, moved forward to the first free cell when taken; -1 when the field is full. */
function place(s: Snake, avoid: Cell | null): Cell {
  const r = s.spawns[s.used++];
  if (r === undefined) throw new Error("snake: spawn cell missing");
  const taken = new Set([...s.body, ...s.walls]);
  if (avoid !== null && avoid >= 0) taken.add(avoid);
  for (let k = 0; k < W * H; k++) {
    const c = (r + k) % (W * H);
    if (!taken.has(c)) return c;
  }
  return -1;
}

export function newSnake(spawns: Cell[]): Snake {
  const y = Math.floor(H / 2);
  const s: Snake = {
    spawns: [...spawns], used: 0, body: [y * W + 7, y * W + 6, y * W + 5, y * W + 4], walls: [], dir: 1, food: -1,
    bonus: null, bonusLeft: 0, score: 0, eaten: 0, tick: 0, alive: true, last: null,
  };
  s.food = place(s, null);
  return s;
}

/** Milliseconds between steps: faster with each person. */
export function stepMs(eaten: number): number {
  return Math.max(70, 165 - eaten * 4);
}

/** Level 1 to 4, shown as signal bars. */
export function level(eaten: number): number {
  return Math.min(4, 1 + Math.floor(eaten / PER_LEVEL));
}

/** A turn is taken unless it reverses the snake or keeps its direction. */
export function canTurn(s: Snake, d: Dir): boolean {
  return d !== s.dir && d !== ((s.dir + 2) % 4);
}

/** One step, with an optional turn before it. Returns the same object, changed. Needs ready(s). */
export function step(s: Snake, turn?: Dir): Snake {
  if (!s.alive) return s;
  if (turn !== undefined && canTurn(s, turn)) s.dir = turn;
  s.last = null;
  s.tick++;
  const head = s.body[0], x = (head % W) + DX[s.dir], y = Math.floor(head / W) + DY[s.dir];
  if (x < 0 || x >= W || y < 0 || y >= H) { s.alive = false; return s; }
  const c = y * W + x;
  if (s.walls.includes(c)) { s.alive = false; return s; }
  const eats = c === s.food;
  // The tail moves away this step unless the snake grows, so its cell is free to enter.
  const hitsBody = s.body.indexOf(c);
  if (hitsBody !== -1 && (eats || hitsBody !== s.body.length - 1)) { s.alive = false; return s; }
  s.body.unshift(c);
  if (eats) {
    s.score += FOOD_POINTS;
    s.eaten++;
    s.last = "food";
    const lv = level(s.eaten);
    if (lv > level(s.eaten - 1) && WALLS[lv]) {
      // New walls never land on the snake or the bonus, nor within two cells of the head, so there is time to turn.
      const busy = new Set([...s.body, s.bonus ?? -1]);
      const near = (w: Cell) => Math.abs((w % W) - x) + Math.abs(Math.floor(w / W) - y) <= 2;
      s.walls.push(...WALLS[lv].filter((w) => !busy.has(w) && !near(w)));
      s.last = "level";
    }
    s.food = place(s, s.bonus);
    if (s.eaten % BONUS_EVERY === 0) {
      const b = place(s, s.food);
      s.bonus = b === -1 ? null : b;
      s.bonusLeft = b === -1 ? 0 : BONUS_TICKS;
    }
    if (s.food === -1) s.alive = false; // the field is full: nothing left to collect
  } else {
    s.body.pop();
  }
  if (s.bonus !== null) {
    if (c === s.bonus) {
      s.score += 20 + 2 * s.bonusLeft;
      s.last = "bonus";
      s.bonus = null;
      s.bonusLeft = 0;
    } else if (--s.bonusLeft <= 0) {
      s.bonus = null;
    }
  }
  return s;
}

export type Replay = { score: number; ticks: number; eaten: number; used: number; minMs: number; ended: boolean; ate: boolean };

/**
 * Plays a run again from its spawn cells and the turns the browser recorded (each turn before the step with its
 * number), up to `ticks` steps. minMs is the shortest time those steps take at the game's speed; `ate` says whether the
 * last step collected a person. Returns null for a
 * malformed record, one that goes on after the end, or one that needs more spawn cells than given.
 */
export function replay(spawns: Cell[], turns: Turn[], ticks: number): Replay | null {
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS || turns.length > MAX_TURNS) return null;
  let prev = 0;
  for (const [t, d] of turns) {
    if (!Number.isInteger(t) || t <= prev || t > ticks || !(d === 0 || d === 1 || d === 2 || d === 3)) return null;
    prev = t;
  }
  const s = newSnake(spawns);
  let minMs = 0, i = 0;
  try {
    while (s.alive && s.tick < ticks) {
      minMs += stepMs(s.eaten);
      const t = s.tick + 1;
      const turn = i < turns.length && turns[i][0] === t ? turns[i++][1] : undefined;
      step(s, turn);
    }
  } catch {
    return null;
  }
  if (s.tick !== ticks || i !== turns.length) return null;
  return { score: s.score, ticks: s.tick, eaten: s.eaten, used: s.used, minMs, ended: !s.alive, ate: s.last === "food" || s.last === "level" };
}
