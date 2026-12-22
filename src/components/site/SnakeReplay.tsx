"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { PagesDict } from "@/i18n/pages";
import { LOOKAHEAD, W, H, newSnake, spawnCells, step, stepMs, type Snake } from "@/lib/snake";
import type { RunReview } from "@/server/snake";
import { CELL, GH, GW, IMG_H, IMG_W, PHONE_PHOTO, paintLcd } from "./oldPhone";
import { drawScreen } from "./snakeScreen";

// Admin replay of a Snake run: the same engine plays the recorded turns from the run's seed on the phone's screen,
// with the run's pace (real time against the game's shortest time) and the time between the people collected.

type S = PagesDict["snake"];

export function SnakeReplay({ S, locale, run }: { S: S; locale: Locale; run: RunReview }) {
  const spawns = useMemo(() => spawnCells(run.seed, 2 * W * H + 2 * LOOKAHEAD), [run.seed]);
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const lcd = useRef<HTMLCanvasElement>(null);
  const grid = useRef<HTMLCanvasElement | null>(null);
  const total = run.ticks ?? 0;

  // The state at a step: played again from the start (a run has at most a few thousand steps).
  const at = (n: number): Snake => {
    const s = newSnake(spawns);
    let i = 0;
    while (s.alive && s.tick < n) {
      const turn = i < run.turns.length && run.turns[i][0] === s.tick + 1 ? run.turns[i++][1] : undefined;
      step(s, turn);
    }
    return s;
  };
  const minMs = useMemo(() => {
    const s = newSnake(spawns);
    let ms = 0, i = 0;
    while (s.alive && s.tick < total) {
      ms += stepMs(s.eaten);
      const turn = i < run.turns.length && run.turns[i][0] === s.tick + 1 ? run.turns[i++][1] : undefined;
      step(s, turn);
    }
    return ms;
  }, [spawns, run.turns, total]);
  const took = run.finishedAt ? Date.parse(run.finishedAt) - Date.parse(run.startedAt) : 0;
  const gaps = run.bites.map(([, ms], i) => (ms - (i ? run.bites[i - 1][1] : 0)) / 1000);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setTick((t) => { if (t >= total) { setPlaying(false); return t; } return t + 1; }), 120 / speed);
    return () => clearInterval(id);
  }, [playing, speed, total]);

  useEffect(() => {
    const out = lcd.current;
    if (!out) return;
    const g = (grid.current ??= Object.assign(document.createElement("canvas"), { width: GW, height: GH })).getContext("2d", { willReadFrequently: true });
    if (!g) return;
    drawScreen(g, at(tick), { msg: null, rtl: locale !== "en", blink: true });
    paintLcd(g, out);
  });

  const fmtS = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}`;
  return (
    <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
      <div className="relative mx-auto w-full max-w-[260px]" style={{ aspectRatio: `${IMG_W} / ${IMG_H}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PHONE_PHOTO} alt="" width={IMG_W} height={IMG_H} className="kp-photo" aria-hidden />
        <canvas ref={lcd} width={GW * CELL} height={GH * CELL} className="kp-lcd" aria-hidden />
      </div>
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 text-[14px]">
          <div><dt className="text-ink-2">{S.boardScore}</dt><dd className="text-[20px] font-bold" dir="ltr">{run.score}</dd></div>
          <div><dt className="text-ink-2">{S.reviewSteps}</dt><dd className="text-[20px] font-bold" dir="ltr">{total}</dd></div>
          <div><dt className="text-ink-2">{S.reviewTook}</dt><dd className="text-[20px] font-bold" dir="ltr">{fmtS(took)}</dd></div>
          <div><dt className="text-ink-2">{S.reviewPace}</dt><dd className="text-[20px] font-bold" dir="ltr">{minMs ? `${(took / minMs).toFixed(2)}x` : "-"}</dd></div>
          <div className="col-span-2"><dt className="text-ink-2">{S.reviewRuns}</dt><dd className="text-[20px] font-bold" dir="ltr">{run.runsTotal}</dd></div>
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => { if (tick >= total) setTick(0); setPlaying((p) => !p); }}>{playing ? S.reviewPause : S.reviewPlay}</button>
          <label className="flex items-center gap-2 text-[14px]">{S.reviewSpeed}
            <select className="input h-9 w-auto" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {[1, 2, 4, 8].map((n) => <option key={n} value={n}>{n}x</option>)}
            </select>
          </label>
        </div>
        <input type="range" min={0} max={total} value={tick} onChange={(e) => { setPlaying(false); setTick(Number(e.target.value)); }} className="w-full" aria-label={S.reviewSteps} dir="ltr" />
        {gaps.length > 0 && (
          <div>
            <p className="text-[14px] text-ink-2">{S.reviewGaps}</p>
            <p className="mt-1 break-words text-[14px]" dir="ltr">{gaps.map((g) => g.toFixed(1)).join(" · ")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
