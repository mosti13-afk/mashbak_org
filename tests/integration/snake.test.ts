import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
// The contest closes on 14 Jan 2027; the tests set it open or closed themselves, so they keep passing after that date.
const contest = vi.hoisted(() => ({ open: true }));
vi.mock("@/server/snake", async (orig) => ({ ...(await orig<typeof import("@/server/snake")>()), snakeOpen: () => contest.open }));

import { getViewer } from "@/lib/session";
import type { Profile } from "@/lib/types";
import { H, W, canTurn, newSnake, ready, step, type Dir, type Snake, type Turn } from "@/lib/snake";
import { biteSnake, finishSnake, startSnake } from "@/server/actions/snake";
import { closePools } from "@/server/db";
import { RANKED_PER_DAY, snakeBoard, snakeRunForReview } from "@/server/snake";
import { as, cleanupSince, dbNow, makeMember, service } from "./helpers";

// Snake with the scoreboard (/snake, Mustafa 21 Dec 2026, migration 0057): ranked runs for members registered for the
// event that has the game; the server hands out spawn cells a bite at a time, fixes the turns at each bite, and scores
// the run by replaying it.

const viewer = vi.mocked(getViewer);
const signIn = (id: string, status = "active", role = "member") => viewer.mockResolvedValue({ id, role, status } as Profile);
let start: Date;
let gameEvent: string;

beforeAll(async () => {
  start = await dbNow();
  gameEvent = (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status, snake_game) values ('{"en":"Snake test"}', '{"en":"Nazareth"}', now() + interval '20 days', now() + interval '20 days 6 hours', 'published', true) returning id`)).rows[0].id;
});
afterAll(async () => {
  await service("delete from events where id = $1", [gameEvent]);
  await cleanupSince(start);
  await closePools();
});

async function player(name?: string) {
  const m = await makeMember({ name });
  await service("insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [gameEvent, m]);
  return m;
}
/** Moves a run's start back, as if the game had been going for `ms`. */
const playedFor = (runId: string, ms: number) => service("update snake_runs set started_at = now() - make_interval(secs => $2::float / 1000) where id = $1", [runId, ms]);

function botTurn(s: Snake): Dir | undefined {
  const hx = s.body[0] % W, hy = Math.floor(s.body[0] / W), t = s.bonus ?? s.food, tx = t % W, ty = Math.floor(t / W);
  const want: Dir[] = [];
  if (tx > hx) want.push(1); if (tx < hx) want.push(3); if (ty > hy) want.push(2); if (ty < hy) want.push(0);
  const safe = (d: Dir) => {
    const x = hx + [0, 1, 0, -1][d], y = hy + [-1, 0, 1, 0][d], c = y * W + x;
    return x >= 0 && x < W && y >= 0 && y < H && !s.walls.includes(c) && !s.body.slice(0, -1).includes(c);
  };
  const pick = ([...want, 0, 1, 2, 3] as Dir[]).find((d) => (d === s.dir || canTurn(s, d)) && safe(d));
  return pick !== undefined && pick !== s.dir && canTurn(s, pick) ? pick : undefined;
}

/** Plays a ranked run the way the browser does: a bite check on each person, spawn cells from the answers. */
async function playLive(runId: string, spawns: number[]) {
  const s = newSnake(spawns);
  const turns: Turn[] = [];
  while (s.alive) {
    if (!ready(s)) throw new Error("no spawn cells");
    const turn = s.tick < 3000 ? botTurn(s) : undefined; // after 3000 steps it goes straight on into a wall, so the run ends
    if (s.tick > 4000) throw new Error("the run does not end");
    step(s, turn);
    if (turn !== undefined) turns.push([s.tick, turn]);
    if (s.alive && (s.last === "food" || s.last === "level")) {
      const r = await biteSnake({ runId, ticks: s.tick, turns: turns.slice() });
      if (!r.ok) throw new Error(`bite ${r.reason}`);
      s.spawns = r.spawns;
    }
  }
  return { s, turns };
}

describe("snake runs", () => {
  it("a registered member's run: cells a bite at a time, the score the server finds, a run an admin can replay", async () => {
    const m = await player("Rana Haddad Khoury");
    signIn(m);
    const st = await startSnake();
    if (!st.ok) throw new Error(st.reason);
    expect(st.spawns).toHaveLength(4); // the first person and three ahead, never the whole run
    await playedFor(st.runId, 60 * 60_000);
    const { s, turns } = await playLive(st.runId, st.spawns);
    const end = await finishSnake({ runId: st.runId, ticks: s.tick, turns });
    expect(end).toMatchObject({ ok: true, score: s.score });
    if (!end.ok) return;
    if (s.score > 0) expect(end.board.find((l) => l.isMe)).toMatchObject({ score: s.score, name: { en: "Rana K." }, fullName: null, runId: null });
    expect(await finishSnake({ runId: st.runId, ticks: s.tick, turns })).toEqual({ ok: false, reason: "invalid" }); // not twice
    const admin = await makeMember({ role: "admin" });
    const review = await snakeRunForReview(admin, st.runId);
    expect(review).toMatchObject({ score: s.score, ticks: s.tick, turns });
    expect(review!.bites).toHaveLength(s.eaten);
    expect(await snakeRunForReview(m, st.runId)).toBeNull(); // the seed is for admins only
  });

  it("only members registered for the event with the game; a waitlist place does not open it", async () => {
    viewer.mockResolvedValue(null);
    expect(await startSnake()).toEqual({ ok: false, reason: "guest" });
    signIn(await makeMember({ status: "pending" }), "pending");
    expect(await startSnake()).toEqual({ ok: false, reason: "pending" });
    signIn(await makeMember());
    expect(await startSnake()).toEqual({ ok: false, reason: "not_registered" });
    const w = await makeMember();
    await service("insert into registrations (event_id, member_id, status) values ($1, $2, 'waitlist')", [gameEvent, w]);
    signIn(w);
    expect(await startSnake()).toEqual({ ok: false, reason: "not_registered" });
    expect((await as<{ id: string | null }>(w, "select id from public.snake_start(5, 25)")).rows[0].id).toBeNull(); // the database refuses too
  });

  it("a bite cannot rewrite the turns already fixed, skip a person, or come faster than the game", async () => {
    const m = await player();
    signIn(m);
    const st = await startSnake();
    if (!st.ok) throw new Error(st.reason);
    // Too fast: the run started just now.
    const s = newSnake(st.spawns);
    const turns: Turn[] = [];
    while (s.alive && s.last !== "food") { const t = botTurn(s); step(s, t); if (t !== undefined) turns.push([s.tick, t]); }
    if (!s.alive) return; // the simple player can miss on rare fields
    expect(await biteSnake({ runId: st.runId, ticks: s.tick, turns })).toEqual({ ok: false, reason: "time" });
    await playedFor(st.runId, 60_000);
    const first = await biteSnake({ runId: st.runId, ticks: s.tick, turns });
    expect(first.ok).toBe(true);
    // A claimed bite on a step where nothing was collected. About one run in 200 the next person appears right in front
    // of the snake, so the very next step is a real bite: then the claim is for the step after it.
    if (!first.ok) return;
    const next = step({ ...s, body: [...s.body], walls: [...s.walls], spawns: first.spawns });
    const nothing = next.last === "food" ? s.tick + 2 : s.tick + 1;
    expect(await biteSnake({ runId: st.runId, ticks: nothing, turns })).toEqual({ ok: false, reason: "invalid" });
    // Other turns for the steps already fixed.
    const rewritten: Turn[] = turns.length ? [[turns[0][0], ((turns[0][1] + 1) % 4) as Dir], ...turns.slice(1)] : [[1, 0]];
    expect(await biteSnake({ runId: st.runId, ticks: s.tick + 3, turns: rewritten })).toEqual({ ok: false, reason: "invalid" });
  });

  it("an end that hides a person never checked live is not counted", async () => {
    const m = await player();
    signIn(m);
    const st = await startSnake();
    if (!st.ok) throw new Error(st.reason);
    await playedFor(st.runId, 60 * 60_000);
    const s = newSnake(st.spawns);
    const turns: Turn[] = [];
    while (s.alive && ready(s)) { const t = botTurn(s); step(s, t); if (t !== undefined) turns.push([s.tick, t]); if (s.eaten >= 1 && s.alive) { while (s.alive) step(s); } }
    if (s.eaten === 0) return;
    expect(await finishSnake({ runId: st.runId, ticks: s.tick, turns })).toEqual({ ok: false, reason: "invalid" });
  });

  it("a bite whose answer was lost can be sent again, and quitting scores the run as it stands", async () => {
    const m = await player();
    signIn(m);
    const st = await startSnake();
    if (!st.ok) throw new Error(st.reason);
    await playedFor(st.runId, 60 * 60_000);
    const s = newSnake(st.spawns);
    const turns: Turn[] = [];
    while (s.alive && s.last !== "food") { const t = botTurn(s); step(s, t); if (t !== undefined) turns.push([s.tick, t]); }
    if (!s.alive) return; // the simple player can miss on rare fields
    const first = await biteSnake({ runId: st.runId, ticks: s.tick, turns: turns.slice() });
    expect(first.ok).toBe(true);
    expect(await biteSnake({ runId: st.runId, ticks: s.tick, turns: turns.slice() })).toEqual(first); // the same answer again
    if (first.ok) s.spawns = first.spawns;
    const t = botTurn(s); // one more step, still alive, then the player quits
    step(s, t);
    if (t !== undefined) turns.push([s.tick, t]);
    if (!s.alive || s.last !== null) return; // the simple player can be cornered, or collect again, on rare fields
    expect(await finishSnake({ runId: st.runId, ticks: s.tick, turns })).toMatchObject({ ok: true, score: 10 });
  });

  it("caps ranked runs a day", async () => {
    const m = await player();
    await service(`insert into snake_runs (member_id, event_id, seed) select $1, $2, g from generate_series(1, $3) g`, [m, gameEvent, RANKED_PER_DAY]);
    signIn(m);
    expect(await startSnake()).toEqual({ ok: false, reason: "limit" });
  });

  it("after the contest closes no run starts", async () => {
    signIn(await player());
    contest.open = false;
    try {
      expect(await startSnake()).toEqual({ ok: false, reason: "closed" });
    } finally {
      contest.open = true;
    }
  });

  it("the board: best run per member, short names for everyone, full names and runs for admins, nothing readable directly", async () => {
    const m = await player("Sami Odeh");
    await service("insert into snake_runs (member_id, event_id, seed, finished_at, score, ticks) values ($1, $2, 1, now(), 90000, 10), ($1, $2, 2, now(), 50, 10)", [m, gameEvent]);
    const mine = (await snakeBoard(null)).filter((l) => l.score === 90000);
    expect(mine).toEqual([expect.objectContaining({ place: 1, name: { ar: "Sami O.", en: "Sami O." }, fullName: null, runId: null, isMe: false })]);
    const admin = await makeMember({ role: "admin" });
    const line = (await snakeBoard(admin)).find((l) => l.score === 90000);
    expect(line?.fullName).toEqual({ ar: "Sami Odeh", en: "Sami Odeh" });
    expect(line?.runId).toBeTruthy();
    // A cancelled registration takes the member off the board; a suspended member is off it too.
    await service("update registrations set status = 'cancelled' where member_id = $1", [m]);
    expect((await snakeBoard(null)).some((l) => l.score === 90000)).toBe(false);
    await service("update registrations set status = 'registered' where member_id = $1", [m]);
    expect((await snakeBoard(null)).some((l) => l.score === 90000)).toBe(true);
    await service("update profiles set status = 'suspended' where id = $1", [m]);
    expect((await snakeBoard(null)).some((l) => l.score === 90000)).toBe(false);
    expect((await as(await makeMember(), "select * from snake_runs")).rows).toEqual([]);
  });

  it("short names: first word and the first letter of the last", async () => {
    const q = async (n: string) => (await service<{ s: string }>("select public.snake_short_name($1) as s", [n])).rows[0].s;
    expect(await q("مصطفى بكري")).toBe("مصطفى ب.");
    expect(await q("  Lina  ")).toBe("Lina");
    expect(await q("")).toBe("");
  });
});
