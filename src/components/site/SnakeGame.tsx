"use client";

import clsx from "clsx";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { PagesDict } from "@/i18n/pages";
import { H, W, canTurn, newSnake, ready, spawnCells, step, stepMs, type Dir, type Snake, type Turn } from "@/lib/snake";
import { biteSnake, finishSnake, startSnake } from "@/server/actions/snake";
import type { BoardLine } from "@/server/snake";
import { CELL, FACE, GH, GW, IMG_H, IMG_W, PHONE_PHOTO, keySide, keyStyle, paintLcd } from "./oldPhone";
import { useSnakeSounds } from "./snakeSounds";
import { drawScreen } from "./snakeScreen";

/*
 * Snake on the old phone (conference campaign, Mustafa 21 Dec 2026: "you play it like from inside the virtual phone";
 * later: only for members registered for the event, and hard to cheat). The same photographed phone as
 * /how-many-clicks: 2, 4, 6, 8 turn, 5 starts and pauses; arrows and Space on a keyboard; swipes on a touch screen, and
 * on a phone the game fills the screen while it runs. A player's run is ranked: the server hands out where the next
 * people appear as they are collected and replays the run (server/actions/snake.ts). After the day's ranked runs, or
 * if the server cannot be reached, a round is practice. Visitors who may not play see the snake play by itself.
 */

type S = PagesDict["snake"];
export type SnakeAccess = "guest" | "pending" | "not_registered" | "player";
type Phase = "idle" | "starting" | "countdown" | "play" | "paused" | "over";
type Note = { kind: "saved"; score: number; best: boolean } | { kind: "practice" | "limit" | "notCounted" | "notSaved"; score: number };

const KEY_DIR: Record<string, Dir> = { "2": 0, "6": 1, "8": 2, "4": 3 };
const ARROW_DIR: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, W: 0, D: 1, S: 2, A: 3 };
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

const randomSpawns = () => spawnCells((crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646) + 1, 2 * W * H + 8);

/** A little player for the demo: heads for the person, avoiding walls and its own body where it can. */
function botTurn(s: Snake): Dir | undefined {
  const hx = s.body[0] % W, hy = Math.floor(s.body[0] / W);
  const target = s.bonus ?? s.food;
  const tx = target % W, ty = Math.floor(target / W);
  const want: Dir[] = [];
  if (tx > hx) want.push(1); if (tx < hx) want.push(3); if (ty > hy) want.push(2); if (ty < hy) want.push(0);
  const safe = (d: Dir) => {
    const x = hx + [0, 1, 0, -1][d], y = hy + [-1, 0, 1, 0][d], c = y * W + x;
    return x >= 0 && x < W && y >= 0 && y < H && !s.walls.includes(c) && !s.body.slice(0, -1).includes(c);
  };
  const pick = ([...want, s.dir, 0, 1, 2, 3] as Dir[]).find((d) => (d === s.dir || canTurn(s, d)) && safe(d));
  return pick !== undefined && pick !== s.dir ? pick : undefined;
}

export function SnakeGame({ S, locale, access, open, initialBoard, myBest, leftToday, eventHref }: {
  S: S; locale: Locale; access: SnakeAccess; open: boolean; initialBoard: BoardLine[]; myBest: number | null; leftToday: number; eventHref: string | null;
}) {
  const canPlay = access === "player";
  const [phase, setPhase] = useState<Phase>("idle");
  const [frame, setFrame] = useState(0); // redraw counter
  const [count, setCount] = useState(3);
  const [lit, setLit] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [board, setBoard] = useState(initialBoard);
  const [best, setBest] = useState(myBest);
  const [left, setLeft] = useState(leftToday);
  const [ranked, setRanked] = useState(false);
  const [full, setFull] = useState(false);
  const [flash, setFlash] = useState(false); // level-up flash around the phone
  const [fontsReady, setFontsReady] = useState(0);
  const snake = useRef<Snake>(newSnake(spawnCells(11, 2 * W * H + 8)));
  const queue = useRef<Dir[]>([]);
  const turns = useRef<Turn[]>([]);
  const run = useRef<string | null>(null);
  const bites = useRef<Promise<boolean>>(Promise.resolve(true)); // bite checks go to the server one after another
  const broken = useRef(false); // a bite check failed: the round is no longer ranked
  const round = useRef(0); // counts rounds, so checks queued for an old round stop and those of this one still run
  const fullTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const litTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const phaseRef = useRef<Phase>("idle");
  const tickRef = useRef<() => void>(() => {});
  const lcd = useRef<HTMLCanvasElement>(null);
  const grid = useRef<HTMLCanvasElement | null>(null);
  const frameEl = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  const { unlock, beep, play, crash, soundOn, toggleSound } = useSnakeSounds();

  const go = useCallback((p: Phase) => { phaseRef.current = p; setPhase(p); }, []);

  const end = useCallback(async () => {
    go("over");
    crash();
    navigator.vibrate?.(60);
    const s = snake.current, id = run.current;
    run.current = null;
    fullTimer.current = setTimeout(() => setFull(false), 1400); // the result and the board are on the page
    if (!id) { setNote({ kind: left <= 0 && canPlay && open ? "limit" : "practice", score: s.score }); return; }
    try {
      await bites.current;
      if (broken.current) { setNote({ kind: "notCounted", score: s.score }); return; }
      const r = await finishSnake({ runId: id, ticks: s.tick, turns: turns.current });
      if (r.ok) {
        setBoard(r.board);
        const isBest = r.score > 0 && r.best === r.score && (best === null || r.score > best);
        if (isBest) setTimeout(() => play("best"), 1300); // after the falling line of the end
        setNote({ kind: "saved", score: r.score, best: isBest });
        setBest(r.best);
      } else {
        setNote({ kind: r.reason === "time" || r.reason === "invalid" ? "notCounted" : "notSaved", score: s.score });
      }
    } catch {
      setNote({ kind: "notSaved", score: s.score });
    }
  }, [go, crash, play, best, left, canPlay, open]);

  /** A person collected in a ranked round: the server checks the run so far and sends the next spawn cells. */
  const bite = useCallback((ticks: number) => {
    const id = run.current;
    if (!id) return;
    const sent = turns.current.slice(), mine = round.current;
    bites.current = bites.current.then(async (ok) => {
      if (round.current !== mine) return false; // a new round has started
      if (!ok) { broken.current = true; return false; }
      // A lost answer is asked again (the server answers a repeated check the same way); a refusal is final.
      for (let i = 0; i < 4; i++) {
        try {
          const r = await biteSnake({ runId: id, ticks, turns: sent });
          if (!r.ok) break;
          const s = snake.current;
          if (round.current === mine && r.spawns.length > s.spawns.length) s.spawns = r.spawns;
          return true;
        } catch {
          await new Promise((res) => setTimeout(res, 400 * (i + 1)));
        }
      }
      broken.current = true;
      return false;
    });
  }, []);

  const tick = useCallback(() => {
    if (phaseRef.current !== "play") return;
    const s = snake.current;
    if (!ready(s)) {
      // Waiting for the next spawn cells from the server (rare: only right after a bonus appears).
      if (broken.current) { s.spawns = s.spawns.concat(randomSpawns()); run.current = null; setRanked(false); }
      timer.current = setTimeout(() => tickRef.current(), 30);
      return;
    }
    let turn: Dir | undefined;
    while (queue.current.length) {
      const d = queue.current.shift()!;
      if (canTurn(s, d)) { turn = d; break; }
    }
    step(s, turn);
    if (turn !== undefined) turns.current.push([s.tick, turn]);
    if (s.last === "food" || s.last === "level") {
      bite(s.tick);
      if (s.last === "level") { play("level"); setFlash(true); setTimeout(() => setFlash(false), 700); }
      else play("catch");
    } else if (s.last === "bonus") play("bonus");
    else if (turn !== undefined) play("turn");
    setFrame((f) => f + 1);
    if (!s.alive) { void end(); return; }
    timer.current = setTimeout(() => tickRef.current(), stepMs(s.eaten));
  }, [end, play, bite]);
  useEffect(() => { tickRef.current = tick; }, [tick]);

  const countdown = useCallback(() => {
    go("countdown");
    let n = 3;
    setCount(n);
    play("count");
    const next = () => {
      if (phaseRef.current !== "countdown") return;
      n--;
      if (n > 0) { setCount(n); play("count"); timer.current = setTimeout(next, 600); return; }
      play("go");
      go("play");
      timer.current = setTimeout(() => tickRef.current(), 200);
    };
    timer.current = setTimeout(next, 600);
  }, [go, play]);

  const start = useCallback(async () => {
    if (!canPlay || phaseRef.current === "starting" || phaseRef.current === "countdown") return;
    clearTimeout(timer.current);
    clearTimeout(fullTimer.current);
    round.current++;
    unlock();
    play("start");
    const t0 = performance.now();
    setNote(null);
    go("starting");
    if (matchMedia("(max-width: 767.98px)").matches) setFull(true);
    let spawns: number[] | null = null;
    run.current = null;
    broken.current = false;
    bites.current = Promise.resolve(true);
    if (open && left > 0) {
      try {
        const r = await startSnake();
        if (r.ok) { run.current = r.runId; spawns = r.spawns; setLeft((n) => Math.max(0, n - 1)); }
        else if (r.reason === "limit") setLeft(0);
      } catch {
        /* no connection: this round is practice */
      }
    }
    setRanked(!!run.current);
    snake.current = newSnake(spawns ?? randomSpawns());
    queue.current = [];
    turns.current = [];
    setFrame((f) => f + 1);
    // The countdown follows the start call, not over it.
    timer.current = setTimeout(() => { if (phaseRef.current === "starting") countdown(); }, Math.max(0, 420 - (performance.now() - t0)));
  }, [canPlay, open, left, go, unlock, play, countdown]);

  const pause = useCallback(() => {
    if (phaseRef.current !== "play" && phaseRef.current !== "countdown") return; // a countdown stops too
    clearTimeout(timer.current);
    play("pause");
    go("paused");
  }, [go, play]);

  const resume = useCallback(() => {
    if (phaseRef.current !== "paused") return;
    countdown(); // three beats to find the keys again
  }, [countdown]);

  const quit = useCallback(() => {
    // Leaving the full screen mid-game ends the round as it stands; the server scores it at that step.
    if (phaseRef.current === "play" || phaseRef.current === "paused" || phaseRef.current === "countdown") {
      clearTimeout(timer.current);
      snake.current.alive = false;
      void end();
    }
    setFull(false);
  }, [end]);

  const toggle = useCallback(() => {
    const p = phaseRef.current;
    if (p === "play") pause();
    else if (p === "paused") resume();
    else if (p === "idle" || p === "over") void start();
  }, [pause, resume, start]);

  const turn = useCallback((d: Dir) => {
    const p = phaseRef.current;
    if (p === "idle" || p === "over") { void start(); return; }
    if (p === "paused") { resume(); return; }
    if (p === "play" && queue.current.length < 2) queue.current.push(d); // two quick presses make a U-turn in two steps
  }, [start, resume]);

  const press = useCallback((k: string) => {
    unlock();
    beep(k);
    setLit(k);
    clearTimeout(litTimer.current);
    litTimer.current = setTimeout(() => setLit(null), 130);
    navigator.vibrate?.(8);
    if (!canPlay) return;
    if (k === "5") toggle();
    else if (KEY_DIR[k] !== undefined) turn(KEY_DIR[k]);
  }, [beep, toggle, turn, unlock, canPlay]);

  // Keyboard: arrows and WASD turn, Space or Enter start and pause, the number keys work as on the phone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input, textarea, select, [contenteditable]")) return;
      const onControl = t?.closest("a, button, [role=button], [role=menu], [role=dialog]");
      const inGame = !!onControl && !!frameEl.current?.contains(t);
      const playing = ["play", "paused", "countdown"].includes(phaseRef.current);
      if (onControl && !inGame) return; // keys on a link or button outside the phone belong to it
      if (ARROW_DIR[e.key] !== undefined) {
        if (!playing) return; // no game running: the arrows scroll the page as usual
        e.preventDefault(); // the page does not scroll under a playing snake
        if (!e.repeat) turn(ARROW_DIR[e.key]);
      } else if (e.key === " " || e.key === "Enter") {
        // Space starts a game only while the phone's screen is in view; otherwise it scrolls the page as usual.
        const box = lcd.current?.getBoundingClientRect();
        if (!canPlay || (!playing && !inGame && !(box && box.top >= 0 && box.bottom <= innerHeight))) return;
        e.preventDefault();
        if (!e.repeat) { unlock(); toggle(); }
      } else if (KEYS.includes(e.key) && !e.repeat) {
        press(e.key);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [press, toggle, turn, unlock, canPlay]);

  // Leaving the tab pauses the game; leaving the page stops it. Visitors who may not play see the snake play by itself.
  useEffect(() => {
    const onHide = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", onHide);
    document.fonts?.load(`12px ${FACE}`).then(() => setFontsReady((n) => n + 1), () => {});
    const blink = setInterval(() => { if (phaseRef.current !== "play") setFrame((f) => f + 1); }, 500);
    let demo: ReturnType<typeof setInterval> | undefined;
    if (!canPlay && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      snake.current = newSnake(randomSpawns());
      demo = setInterval(() => {
        const s = snake.current;
        if (!s.alive || !ready(s)) snake.current = newSnake(randomSpawns());
        else step(s, botTurn(s));
        setFrame((f) => f + 1);
      }, 160);
    }
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      clearInterval(blink);
      clearInterval(demo);
      clearTimeout(timer.current);
      clearTimeout(litTimer.current);
      clearTimeout(fullTimer.current);
      phaseRef.current = "idle";
    };
  }, [pause, canPlay]);

  // The full screen game on a phone: the page does not scroll behind it.
  useEffect(() => {
    if (!full) return;
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = was; };
  }, [full]);

  // Swipes on the phone turn the snake (the keys are small on a phone screen).
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    swiped.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s0 = swipe.current;
    if (!s0 || s0.id !== e.pointerId || !canPlay) return;
    const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    swiped.current = true;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; // a long swipe can turn again
    unlock();
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
  };
  const onPointerUp = () => { swipe.current = null; };

  // The screen, drawn on a small grid and enlarged into LCD squares.
  useEffect(() => {
    const out = lcd.current;
    if (!out) return;
    const g = (grid.current ??= Object.assign(document.createElement("canvas"), { width: GW, height: GH })).getContext("2d", { willReadFrequently: true });
    if (!g) return;
    const msg = !canPlay ? S.lcdLocked
      : phase === "idle" ? S.lcdStart : phase === "paused" ? S.lcdPaused : phase === "over" ? S.lcdOver
        : phase === "starting" ? S.lcdWait : phase === "countdown" ? String(count) : null;
    drawScreen(g, snake.current, { msg, big: phase === "countdown", rtl: locale !== "en", blink: frame % 2 === 0 });
    paintLcd(g, out);
  }, [frame, phase, count, fontsReady, S, locale, canPlay]);

  const keyLabel = (k: string) => {
    const d = KEY_DIR[k];
    if (d !== undefined) return S.key.replace("{n}", k).replace("{dir}", [S.up, S.right, S.down, S.left][d]);
    if (k === "5") return S.key.replace("{n}", k).replace("{dir}", S.startKey);
    return S.keyPlain.replace("{n}", k);
  };
  const running = phase === "play" || phase === "paused" || phase === "countdown";
  const nameOf = (l: BoardLine) => (locale === "ar" ? l.name.ar : l.name.en);
  const fill = (tpl: string, v: Record<string, string | number>) =>
    tpl.split(/(\{\w+\})/).map((part, i) => {
      const k = /^\{(\w+)\}$/.exec(part)?.[1];
      return k && v[k] !== undefined ? <span key={i} dir="ltr">{v[k]}</span> : part;
    });
  const me = board.find((l) => l.isMe);
  const btnAr = locale === "ar" && "[&_.btn]:pb-[3px]";
  const startLabel = phase === "play" ? S.pause : phase === "paused" ? S.resume : phase === "over" ? S.again : S.start;

  return (
    <>
      <div className="kp-game" data-testid="snake-game">
        <div className="flex flex-col gap-2 [grid-area:head] md:gap-4 md:pt-6">
          <h1 className="m-0 text-[28px] font-extrabold leading-tight text-navy md:text-[40px]">{S.title}</h1>
          <p className="m-0 text-[16px] leading-[1.7] text-ink md:text-[20px]">{S.lead}</p>
        </div>

        <div className="flex min-h-11 items-center [grid-area:strip] max-md:justify-center" aria-live="polite" data-testid="snake-result">
          {note ? (
            <p className="m-0 text-[20px] font-extrabold leading-[1.4] text-green-deep max-md:text-center">
              {fill(S.score, { score: note.score })}
              <span className="block text-[16px] font-normal text-ink">
                {note.kind === "saved" ? (note.best ? S.newBest : me ? fill(S.myBest, { score: best ?? note.score, place: me.place }) : null) : S[note.kind]}
              </span>
            </p>
          ) : canPlay ? (
            <p className="m-0 text-[16px] leading-[1.6] text-ink max-md:text-center" data-testid="snake-tries">
              {!open ? S.closedShort : left > 0 ? fill(S.triesLeft, { n: left }) : S.limit}
            </p>
          ) : null}
        </div>

        <div className={clsx("[grid-area:controls]", btnAr)}>
          {canPlay ? (
            <div className="flex gap-2.5">
              <button type="button" className="btn btn-primary flex-1 md:flex-none" onClick={() => { unlock(); toggle(); }} disabled={phase === "starting" || phase === "countdown"} data-testid="snake-start">
                {startLabel}
              </button>
              <SoundButton on={soundOn} label={S.sound} onClick={() => { unlock(); toggleSound(); }} />
            </div>
          ) : (
            <div className="rounded-[20px] border-2 border-dotted border-mint bg-white/60 p-4" data-testid="snake-access">
              <p className="m-0 text-[16px] font-extrabold text-navy">{S.lockedTitle}</p>
              <p className="m-0 mt-1 text-[16px] leading-[1.7] text-ink">
                {access === "pending" ? S.pending : access === "not_registered" ? S.notRegistered : S.guest}
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {access === "guest" && (
                  <>
                    <Link href={`/${locale}/login?next=${encodeURIComponent(`/${locale}/app/snake`)}`} className="btn btn-primary max-md:w-full" data-testid="snake-login">{S.login}</Link>
                    <Link href={`/${locale}/application?for=conference`} className="btn btn-outline max-md:w-full">{S.join}</Link>
                  </>
                )}
                {access === "not_registered" && eventHref && <Link href={eventHref} className="btn btn-primary max-md:w-full" data-testid="snake-event">{S.toEvent}</Link>}
              </div>
            </div>
          )}
        </div>

        <div className="[grid-area:hint]">
          <p className="m-0 text-[15px] leading-[1.7] text-ink md:max-w-[38ch] md:text-[16px]">{S.how}</p>
          <p className="m-0 hidden text-[15px] leading-[1.7] text-ink [@media(hover:hover)_and_(pointer:fine)]:block md:text-[16px]">{S.keyboard}</p>
          <p className="m-0 mt-2 text-[15px] leading-[1.7] text-ink md:max-w-[38ch] md:text-[16px]">{S.rules}</p>
          <p className="m-0 mt-2 text-[15px] leading-[1.7] text-ink md:max-w-[38ch] md:text-[16px]">{S.fair}</p>
        </div>

        <div className={clsx("[grid-area:phone]", full && "sn-full")} data-testid="snake-stage">
          {full && (
            <div className={clsx("sn-bar", btnAr)}>
              <span className={clsx("text-[12px] font-extrabold", ranked ? "text-green-deep" : "text-ink/70")}>{ranked ? S.rankedTag : S.practiceTag}</span>
              <div className="flex items-center gap-2">
                <SoundButton on={soundOn} label={S.sound} onClick={() => { unlock(); toggleSound(); }} small />
                {(phase === "play" || phase === "paused") && <button type="button" className="btn btn-outline btn-sm" onClick={toggle}>{phase === "play" ? S.pause : S.resume}</button>}
                <button type="button" className="btn btn-ghost btn-sm" onClick={quit} data-testid="snake-quit">{S.quit}</button>
              </div>
            </div>
          )}
          <div
            ref={frameEl}
            className={clsx("kp-frame", running && "touch-none", flash && "sn-flash")}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <div className="kp-phone">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={PHONE_PHOTO} alt={S.phoneAlt} width={IMG_W} height={IMG_H} className="kp-photo" draggable={false} fetchPriority="high" />
              <canvas ref={lcd} width={GW * CELL} height={GH * CELL} className="kp-lcd" aria-hidden />
              {KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-label={keyLabel(k)}
                  data-key={k}
                  className={clsx("kp-key", keySide(k), lit === k && "kp-on")}
                  style={keyStyle(k)}
                  onClick={() => { if (swiped.current) { swiped.current = false; return; } press(k); }}
                />
              ))}
            </div>
          </div>
          {full && <p className="m-0 mt-2 text-center text-[14px] text-ink">{S.swipeHint}</p>}
        </div>
      </div>

      <section className="mt-8 border-t-[3px] border-dotted border-mint pt-6" aria-labelledby="snake-board-title" data-testid="snake-board">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="snake-board-title" className="m-0 text-[20px] font-extrabold text-navy md:text-[28px]">{S.boardTitle}</h2>
          <p className="m-0 text-[16px] leading-[1.7] text-ink">{open ? fill(S.prize, { date: "14.1.27" }) : S.closed}</p>
        </div>
        {board.length === 0 ? (
          <p className="m-0 mt-4 text-[16px] text-ink" data-testid="snake-board-empty">{S.boardEmpty}</p>
        ) : (
          <ol className="m-0 mt-4 grid max-w-[640px] list-none gap-2 p-0">
            {board.map((l) => (
              <li key={`${l.place}-${l.isMe}`} className={clsx("flex min-h-12 items-center gap-3 rounded-2xl px-3", l.isMe ? "bg-mint/30" : "bg-white/70")} data-testid="snake-board-line">
                <span className={clsx("grid h-8 w-8 shrink-0 place-items-center rounded-full pt-[3px] text-[14px] font-extrabold",
                  l.place === 1 ? "bg-[#ffd400] text-navy" : l.place <= 3 ? "bg-navy text-white" : "bg-mint/40 text-navy")} dir="ltr">{l.place}</span>
                <span className="min-w-0 flex-1">
                  <bdi className="font-extrabold text-navy">{nameOf(l)}</bdi>
                  {l.isMe ? <span className="ms-2 text-[12px] font-extrabold text-green-deep">{S.you}</span> : null}
                  {l.fullName ? <span className="ms-2 text-[12px] text-ink/70"><bdi>{locale === "ar" ? l.fullName.ar : l.fullName.en}</bdi></span> : null}
                </span>
                {l.runId ? <Link href={`/${locale}/admin/snake/${l.runId}`} className="text-[12px] font-extrabold text-navy underline underline-offset-4">{S.review}</Link> : null}
                <span className="text-[20px] font-extrabold text-navy" dir="ltr">{l.score}</span>
              </li>
            ))}
          </ol>
        )}
        {canPlay && best !== null && me ? <p className="m-0 mt-3 text-[16px] text-ink">{fill(S.myBest, { score: best, place: me.place })}</p> : null}
      </section>
    </>
  );
}

/** The sound switch: a speaker, crossed out while the sound is off. */
function SoundButton({ on, label, onClick, small }: { on: boolean; label: string; onClick: () => void; small?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={clsx("grid shrink-0 place-items-center rounded-xl border-2 border-navy text-navy transition-colors hover:bg-navy/5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-mint",
        small ? "h-9 w-9" : "h-11 w-11")}
      data-testid="snake-sound"
    >
      <svg viewBox="0 0 24 24" width={small ? 18 : 22} height={small ? 18 : 22} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {on ? <><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></> : <path d="M17 9l5 6M22 9l-5 6" />}
      </svg>
    </button>
  );
}
