"use client";

import clsx from "clsx";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { PagesDict } from "@/i18n/pages";
import { H, W, canTurn, level, newSnake, step, stepMs, type Dir, type Snake, type Turn } from "@/lib/snake";
import { finishSnake, startSnake } from "@/server/actions/snake";
import type { BoardLine } from "@/server/snake";
import { FACE, GH, GW, CELL, IMG_H, IMG_W, PHONE_PHOTO, keySide, keyStyle, paintLcd, useKeyTones } from "./oldPhone";

/*
 * Snake on the old phone (conference campaign, Mustafa 21 Dec 2026: "you play it like from inside the virtual phone").
 * The same photographed phone as /how-many-clicks: 2, 4, 6, 8 turn, 5 starts and pauses; arrows and Space on a
 * keyboard; a swipe on a touch screen. Anyone can play. An active member's run is started on the server, which later
 * replays the recorded turns and puts the score on the members' board (server/actions/snake.ts).
 */

type S = PagesDict["snake"];
export type SnakeAccess = "guest" | "pending" | "member";
type Phase = "idle" | "starting" | "play" | "paused" | "over";
type Note = { kind: "saved"; score: number; best: boolean } | { kind: "unranked" | "notCounted" | "notSaved"; score: number };

const KEY_DIR: Record<string, Dir> = { "2": 0, "6": 1, "8": 2, "4": 3 };
const ARROW_DIR: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, W: 0, D: 1, S: 2, A: 3 };
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
/** The field on the LCD grid: a frame, then 4 x 4 squares per cell (the snake 3 wide, with a groove between segments). */
const FX = 3, FY = 18, CS = 4;
const FOOD = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]];
const BONUS = [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]]; // three signal bars

const randomSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646) + 1;

export function SnakeGame({ S, locale, access, open, initialBoard, myBest }: {
  S: S; locale: Locale; access: SnakeAccess; open: boolean; initialBoard: BoardLine[]; myBest: number | null;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [frame, setFrame] = useState(0); // redraw counter
  const [lit, setLit] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [board, setBoard] = useState(initialBoard);
  const [best, setBest] = useState(myBest);
  const [fontsReady, setFontsReady] = useState(0);
  const snake = useRef<Snake>(newSnake(7));
  const queue = useRef<Dir[]>([]);
  const turns = useRef<Turn[]>([]);
  const run = useRef<string | null>(null);
  const pausedAt = useRef(0);
  const pausedMs = useRef(0); // sent with the run: pauses are allowed and do not count as playing time
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const litTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const phaseRef = useRef<Phase>("idle");
  const tickRef = useRef<() => void>(() => {});
  const lcd = useRef<HTMLCanvasElement>(null);
  const grid = useRef<HTMLCanvasElement | null>(null);
  const frameEl = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  const { unlock, tone, beep } = useKeyTones();

  const go = useCallback((p: Phase) => { phaseRef.current = p; setPhase(p); }, []);

  const end = useCallback(async () => {
    go("over");
    tone([196, 147], 0.45, 0.22);
    navigator.vibrate?.(60);
    const s = snake.current, id = run.current;
    run.current = null;
    if (!id) { setNote({ kind: "unranked", score: s.score }); return; }
    try {
      const r = await finishSnake({ runId: id, ticks: s.tick, turns: turns.current, pausedMs: Math.round(pausedMs.current) });
      if (r.ok) {
        setBoard(r.board);
        const isBest = r.best !== null && r.best === r.score && (best === null || r.score > best);
        setBest(r.best);
        setNote({ kind: "saved", score: r.score, best: isBest });
      } else {
        setNote({ kind: r.reason === "time" ? "notCounted" : "notSaved", score: s.score });
      }
    } catch {
      setNote({ kind: "notSaved", score: s.score });
    }
  }, [go, tone, best]);

  const tick = useCallback(() => {
    if (phaseRef.current !== "play") return;
    const s = snake.current;
    let turn: Dir | undefined;
    while (queue.current.length) {
      const d = queue.current.shift()!;
      if (canTurn(s, d)) { turn = d; break; }
    }
    step(s, turn);
    if (turn !== undefined) turns.current.push([s.tick, turn]);
    if (s.last === "food") tone([1320], 0.05, 0.18);
    else if (s.last === "bonus") { tone([1320], 0.06, 0.2); tone([1760], 0.08, 0.2, 0.07); }
    setFrame((f) => f + 1);
    if (!s.alive) { void end(); return; }
    timer.current = setTimeout(() => tickRef.current(), stepMs(s.eaten));
  }, [end, tone]);
  useEffect(() => { tickRef.current = tick; }, [tick]);

  const start = useCallback(async () => {
    if (phaseRef.current === "starting") return;
    clearTimeout(timer.current);
    unlock();
    setNote(null);
    go("starting");
    // On a phone the button sits under the phone: bring the whole phone into view before the snake moves.
    const box = frameEl.current?.getBoundingClientRect();
    if (box && (box.top < 0 || box.bottom > innerHeight)) frameEl.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    let seed = randomSeed();
    run.current = null;
    if (access === "member" && open) {
      try {
        const r = await startSnake();
        if (r.ok) { run.current = r.runId; seed = r.seed; }
      } catch {
        /* no connection: this round is played without the board */
      }
    }
    snake.current = newSnake(seed);
    queue.current = [];
    turns.current = [];
    pausedMs.current = 0;
    setFrame((f) => f + 1);
    go("play");
    timer.current = setTimeout(() => tickRef.current(), 600); // a moment to find the keys
  }, [access, open, go, unlock]);

  const pause = useCallback(() => {
    if (phaseRef.current !== "play") return;
    clearTimeout(timer.current);
    pausedAt.current = performance.now();
    go("paused");
  }, [go]);

  const resume = useCallback(() => {
    if (phaseRef.current !== "paused") return;
    pausedMs.current += performance.now() - pausedAt.current;
    go("play");
    timer.current = setTimeout(() => tickRef.current(), 400);
  }, [go]);

  /** 5, Space, Enter and the button below the phone. */
  const toggle = useCallback(() => {
    const p = phaseRef.current;
    if (p === "play") pause();
    else if (p === "paused") resume();
    else if (p === "idle" || p === "over") void start();
  }, [pause, resume, start]);

  const turn = useCallback((d: Dir) => {
    const p = phaseRef.current;
    if (p === "idle" || p === "over") { void start(); return; }
    if (p === "paused") resume();
    if (queue.current.length < 2) queue.current.push(d); // two quick presses make a U-turn in two steps
  }, [start, resume]);

  const press = useCallback((k: string) => {
    unlock();
    beep(k);
    setLit(k);
    clearTimeout(litTimer.current);
    litTimer.current = setTimeout(() => setLit(null), 130);
    navigator.vibrate?.(8);
    if (k === "5") toggle();
    else if (KEY_DIR[k] !== undefined) turn(KEY_DIR[k]);
  }, [beep, toggle, turn, unlock]);

  // Keyboard: arrows and WASD turn, Space or Enter start and pause, the number keys work as on the phone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input, textarea, select, [contenteditable]")) return;
      const onControl = t?.closest("a, button, [role=button], [role=menu], [role=dialog]");
      const inGame = onControl && frameEl.current?.contains(t);
      const playing = phaseRef.current === "play" || phaseRef.current === "paused";
      if (onControl && !inGame) return; // keys on a link or button outside the phone belong to it
      if (ARROW_DIR[e.key] !== undefined) {
        if (!playing) return; // no game running: the arrows scroll the page as usual
        e.preventDefault(); // the page does not scroll under a playing snake
        if (!e.repeat) turn(ARROW_DIR[e.key]);
      } else if (e.key === " " || e.key === "Enter") {
        // Space starts a game only while the phone's screen is in view; otherwise it scrolls the page as usual.
        const box = lcd.current?.getBoundingClientRect();
        if (!playing && !inGame && !(box && box.top >= 0 && box.bottom <= innerHeight)) return;
        e.preventDefault();
        if (!e.repeat) { unlock(); toggle(); }
      } else if (KEYS.includes(e.key) && !e.repeat) {
        press(e.key);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [press, toggle, turn, unlock]);

  // Leaving the tab pauses the game; leaving the page stops it.
  useEffect(() => {
    const onHide = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", onHide);
    document.fonts?.load(`12px ${FACE}`).then(() => setFontsReady((n) => n + 1), () => {});
    const blink = setInterval(() => { if (phaseRef.current !== "play") setFrame((f) => f + 1); }, 500);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      clearInterval(blink);
      clearTimeout(timer.current);
      clearTimeout(litTimer.current);
      phaseRef.current = "idle";
    };
  }, [pause]);

  // Swipes on the phone turn the snake (the keys are small on a phone screen).
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    swiped.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s0 = swipe.current;
    if (!s0 || s0.id !== e.pointerId) return;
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
    const s = snake.current;
    g.clearRect(0, 0, GW, GH);
    g.fillStyle = "#000";
    g.textBaseline = "alphabetic";
    // Header: score on the right edge, the speed as signal bars on the left.
    g.font = `12px ${FACE}`;
    g.direction = "ltr";
    g.textAlign = "right";
    g.fillText(String(s.score), GW - 3, 13);
    const bars = level(s.eaten);
    for (let i = 0; i < 4; i++) { const h = 3 + 2 * i; if (i < bars) g.fillRect(3 + i * 4, 13 - h, 3, h + 1); else g.fillRect(3 + i * 4, 13, 3, 1); }
    // The field's frame.
    const fw = W * CS + 1, fh = H * CS + 1; // a cell's last row and column are its groove, so the frame takes their place
    g.fillRect(FX - 1, FY - 1, fw, 1);
    g.fillRect(FX - 1, FY + fh - 2, fw, 1);
    g.fillRect(FX - 1, FY - 1, 1, fh);
    g.fillRect(FX + fw - 2, FY - 1, 1, fh);
    const cell = (c: number, shape?: number[][]) => {
      const x = FX + (c % W) * CS, y = FY + Math.floor(c / W) * CS;
      if (!shape) g.fillRect(x, y, CS - 1, CS - 1);
      else for (const [dx, dy] of shape) g.fillRect(x + dx, y + dy, 1, 1);
    };
    s.body.forEach((c, i) => {
      cell(c);
      const n = s.body[i + 1]; // join a segment to the next one
      if (n === undefined) return;
      const x = FX + (Math.min(c, n) % W) * CS, y = FY + Math.floor(Math.min(c, n) / W) * CS;
      if (Math.abs(c - n) === 1) g.fillRect(x + CS - 1, y, 1, CS - 1); else g.fillRect(x, y + CS - 1, CS - 1, 1);
    });
    if (s.food >= 0) cell(s.food, FOOD);
    if (s.bonus !== null && (s.bonusLeft > 8 || frame % 2 === 0)) cell(s.bonus, BONUS);
    // A message box over the field when the game is not running.
    const msg = phase === "idle" ? S.lcdStart : phase === "paused" ? S.lcdPaused : phase === "over" ? S.lcdOver : phase === "starting" ? S.lcdWait : null;
    if (msg) {
      g.direction = locale === "en" ? "ltr" : "rtl";
      g.textAlign = "center";
      let size = 12; // smaller type for a longer message, so it stays inside its box
      for (; size > 8; size--) { g.font = `${size}px ${FACE}`; if (g.measureText(msg).width <= W * CS - 14) break; }
      const w = Math.ceil(g.measureText(msg).width) + 10;
      const bx = Math.round(GW / 2 - w / 2), by = FY + 10, bh = 19;
      g.clearRect(bx - 1, by - 1, w + 2, bh + 2);
      g.fillRect(bx, by, w, 1); g.fillRect(bx, by + bh - 1, w, 1); g.fillRect(bx, by, 1, bh); g.fillRect(bx + w - 1, by, 1, bh);
      const m = g.measureText(msg); // centre the ink itself (dots included), not the font's line box
      g.fillText(msg, GW / 2, by + Math.round((bh + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2));
    }
    paintLcd(g, out);
  }, [frame, phase, fontsReady, S, locale]);

  const keyLabel = (k: string) => {
    const d = KEY_DIR[k];
    if (d !== undefined) return S.key.replace("{n}", k).replace("{dir}", [S.up, S.right, S.down, S.left][d]);
    if (k === "5") return S.key.replace("{n}", k).replace("{dir}", S.startKey);
    return S.keyPlain.replace("{n}", k);
  };
  const playing = phase === "play" || phase === "paused";
  const nameOf = (l: BoardLine) => (locale === "ar" ? l.name.ar : l.name.en);
  const fill = (tpl: string, v: Record<string, string | number>) =>
    tpl.split(/(\{\w+\})/).map((part, i) => {
      const k = /^\{(\w+)\}$/.exec(part)?.[1];
      return k && v[k] !== undefined ? <span key={i} dir="ltr">{v[k]}</span> : part;
    });
  const me = board.find((l) => l.isMe);

  return (
    <>
      <div className="kp-game" data-testid="snake-game">
        <div className="flex flex-col gap-2 [grid-area:head] md:gap-4 md:pt-6">
          <h1 className="m-0 text-[28px] font-extrabold leading-tight text-navy md:text-[40px]">{S.title}</h1>
          <p className="m-0 text-[16px] leading-[1.7] text-ink md:text-[20px]">{S.lead}</p>
        </div>

        <div className="flex min-h-11 items-center [grid-area:strip] max-md:justify-center" aria-live="polite" data-testid="snake-result">
          {note ? (
            <p className="m-0 text-[20px] font-extrabold leading-[1.4] text-green-deep">
              {fill(S.score, { score: note.score })}
              <span className="block text-[16px] font-normal text-ink">
                {note.kind === "saved" ? (note.best ? S.newBest : null) : S[note.kind]}
              </span>
            </p>
          ) : null}
        </div>

        <div className={clsx("grid grid-cols-1 gap-2 [grid-area:controls] md:flex md:flex-wrap md:gap-2.5", locale === "ar" && "[&_.btn]:pb-[3px]")}>
          <button type="button" className="btn btn-primary" onClick={() => { unlock(); toggle(); }} disabled={phase === "starting"} data-testid="snake-start">
            {phase === "play" ? S.pause : phase === "paused" ? S.resume : phase === "over" ? S.again : S.start}
          </button>
        </div>

        <div className="[grid-area:hint]">
          <p className="m-0 text-[15px] leading-[1.7] text-ink md:max-w-[38ch] md:text-[16px]">{S.how}</p>
          <p className="m-0 hidden text-[15px] leading-[1.7] text-ink [@media(hover:hover)_and_(pointer:fine)]:block md:text-[16px]">{S.keyboard}</p>
          <p className="m-0 mt-2 text-[15px] leading-[1.7] text-ink md:max-w-[38ch] md:text-[16px]">{S.rules}</p>
        </div>

        <div
          ref={frameEl}
          className={clsx("kp-frame [grid-area:phone]", playing && "touch-none")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="kp-phone">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={PHONE_PHOTO} alt={S.title} width={IMG_W} height={IMG_H} className="kp-photo" draggable={false} fetchPriority="high" />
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
      </div>

      <section className="mt-6 border-t-[3px] border-dotted border-mint pt-6 md:mt-8" aria-labelledby="snake-board-title" data-testid="snake-board">
        <h2 id="snake-board-title" className="m-0 text-[20px] font-extrabold text-navy md:text-[28px]">{S.boardTitle}</h2>
        <p className="m-0 mt-1 text-[16px] leading-[1.7] text-ink">{open ? fill(S.prize, { date: "14.1.27" }) : S.closed}</p>
        {board.length === 0 ? (
          <p className="m-0 mt-4 text-[16px] text-ink" data-testid="snake-board-empty">{S.boardEmpty}</p>
        ) : (
          <table className="mt-4 w-full max-w-[560px] border-collapse text-[16px]">
            <thead className="sr-only">
              <tr><th scope="col">{S.boardPlace}</th><th scope="col">{S.boardName}</th><th scope="col">{S.boardScore}</th></tr>
            </thead>
            <tbody>
              {board.map((l) => (
                <tr key={`${l.place}-${l.isMe}`} className={clsx("border-b border-line", l.isMe && "bg-mint/25 font-extrabold")} data-testid="snake-board-line">
                  <td className="w-12 py-2 ps-2 text-green-deep font-extrabold" dir="ltr">{l.place}</td>
                  <td className="py-2">
                    <bdi>{nameOf(l)}</bdi>
                    {l.isMe ? <span className="ms-2 text-[12px] text-green-deep">{S.you}</span> : null}
                    {l.fullName ? <span className="ms-2 text-[12px] text-ink/70"><bdi>{locale === "ar" ? l.fullName.ar : l.fullName.en}</bdi></span> : null}
                  </td>
                  <td className="py-2 pe-2 text-end font-extrabold" dir="ltr">{l.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="mt-4 text-[16px] leading-[1.7] text-ink" data-testid="snake-access">
          {access === "member" ? (
            <p className="m-0">{best !== null && me ? fill(S.myBest, { score: best, place: me.place }) : S.member}</p>
          ) : access === "pending" ? (
            <p className="m-0">{S.pending}</p>
          ) : (
            <>
              <p className="m-0">{S.guest}</p>
              <div className={clsx("mt-3 flex flex-wrap gap-2.5", locale === "ar" && "[&_.btn]:pb-[3px]")}>
                <Link href={`/${locale}/login?next=${encodeURIComponent(`/${locale}/app/snake`)}`} className="btn btn-outline" data-testid="snake-login">{S.login}</Link>
                <Link href={`/${locale}/application?for=conference`} className="btn btn-secondary">{S.join}</Link>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
