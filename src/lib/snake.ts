/*
 * Snake on the old phone (conference campaign, Mustafa 21 Dec 2026). One deterministic engine for the browser and the
 * server: the browser plays it, the server replays the same seed and the same turns to find the score, so a score
 * typed into a request never reaches the members' scoreboard.
 *
 * The field is 20 x 10 cells, as on the old phones. Food is worth 10. After every fifth bite a signal sign appears for BONUS_TICKS steps;
 * caught in time it is worth 20 plus 2 for each step left. The snake speeds up with each bite. Walls and the snake's
 * own body end the run.
 */

export const W = 20, H = 10;
export const FOOD_POINTS = 10;
export const BONUS_EVERY = 5;
export const BONUS_TICKS = 24;
export const MAX_TICKS = 60_000;
export const MAX_TURNS = 20_000;

/** 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3;
export type Cell = number; // y * W + x
export type Turn = [tick: number, dir: Dir];

export type Snake = {
  rng: number; // mulberry32 state
  body: Cell[]; // head first
  dir: Dir;
  food: Cell;
  bonus: Cell | null;
  bonusLeft: number;
  score: number;
  eaten: number;
  tick: number; // steps taken
  alive: boolean;
  last: "food" | "bonus" | null; // what the last step ate, for the sound
};

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

function next(s: Snake): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A free cell picked by the seeded generator, or -1 when the field is full. */
function freeCell(s: Snake, avoid: Cell | null): Cell {
  const taken = new Set(s.body);
  if (avoid !== null) taken.add(avoid);
  const free = W * H - taken.size;
  if (free <= 0) return -1;
  let k = Math.floor(next(s) * free);
  for (let c = 0; c < W * H; c++) {
    if (taken.has(c)) continue;
    if (k-- === 0) return c;
  }
  return -1;
}

export function newSnake(seed: number): Snake {
  const y = Math.floor(H / 2);
  const s: Snake = {
    rng: seed >>> 0, body: [y * W + 7, y * W + 6, y * W + 5, y * W + 4], dir: 1, food: -1, bonus: null, bonusLeft: 0,
    score: 0, eaten: 0, tick: 0, alive: true, last: null,
  };
  s.food = freeCell(s, null);
  return s;
}

/** Milliseconds between steps: faster with each bite. */
export function stepMs(eaten: number): number {
  return Math.max(70, 165 - eaten * 4);
}

/** Speed shown as signal bars, 1 to 4. */
export function level(eaten: number): number {
  return Math.min(4, 1 + Math.floor(eaten / 8));
}

/** A turn is taken unless it reverses the snake or keeps its direction. */
export function canTurn(s: Snake, d: Dir): boolean {
  return d !== s.dir && d !== ((s.dir + 2) % 4);
}

/** One step, with an optional turn before it. Returns the same object, changed. */
export function step(s: Snake, turn?: Dir): Snake {
  if (!s.alive) return s;
  if (turn !== undefined && canTurn(s, turn)) s.dir = turn;
  s.last = null;
  s.tick++;
  const head = s.body[0], x = (head % W) + DX[s.dir], y = Math.floor(head / W) + DY[s.dir];
  if (x < 0 || x >= W || y < 0 || y >= H) { s.alive = false; return s; }
  const c = y * W + x;
  const eats = c === s.food;
  // The tail moves away this step unless the snake grows, so its cell is free to enter.
  const hitsBody = s.body.indexOf(c);
  if (hitsBody !== -1 && (eats || hitsBody !== s.body.length - 1)) { s.alive = false; return s; }
  s.body.unshift(c);
  if (eats) {
    s.score += FOOD_POINTS;
    s.eaten++;
    s.last = "food";
    s.food = freeCell(s, s.bonus);
    if (s.eaten % BONUS_EVERY === 0) {
      s.bonus = freeCell(s, s.food);
      s.bonusLeft = s.bonus === -1 ? 0 : BONUS_TICKS;
      if (s.bonus === -1) s.bonus = null;
    }
    if (s.food === -1) s.alive = false; // the field is full: nothing left to eat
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

export type Replay = { score: number; ticks: number; eaten: number; minMs: number; ended: boolean };

/**
 * Plays a run again from its seed and the turns the browser recorded (each turn before the step with its number).
 * minMs is the shortest time the run can take at the game's speed. Returns null for a malformed record.
 */
export function replay(seed: number, turns: Turn[], ticks: number): Replay | null {
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS || turns.length > MAX_TURNS) return null;
  const s = newSnake(seed);
  let minMs = 0, i = 0, prev = 0;
  for (const [t, d] of turns) {
    if (!Number.isInteger(t) || t <= prev || t > ticks || !(d === 0 || d === 1 || d === 2 || d === 3)) return null;
    prev = t;
  }
  while (s.alive && s.tick < ticks) {
    minMs += stepMs(s.eaten);
    const t = s.tick + 1;
    const turn = i < turns.length && turns[i][0] === t ? turns[i++][1] : undefined;
    step(s, turn);
  }
  // The record must end where the snake did: no steps after the end, and no end missing.
  if (s.tick !== ticks || i !== turns.length) return null;
  return { score: s.score, ticks: s.tick, eaten: s.eaten, minMs, ended: !s.alive };
}
