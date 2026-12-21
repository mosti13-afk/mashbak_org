import { useCallback, useEffect, useMemo, useState } from "react";
import { useKeyTones } from "./oldPhone";

// The Snake game's sounds (Mustafa, 21 Dec 2026: "you need to add sounds"): short square-wave tunes in the spirit of
// an old phone's speaker, written for this game. Each note is [frequency in Hz, start in seconds, length in seconds].

type Note = readonly [number, number, number];
type Tune = { notes: readonly Note[]; wave: OscillatorType; volume: number };

const sq = (volume: number, notes: Note[]): Tune => ({ notes, wave: "square", volume });

export const TUNES = {
  /** A new round: a quick rising call. */
  start: sq(0.07, [[523, 0, 0.08], [659, 0.08, 0.08], [784, 0.16, 0.08], [1047, 0.24, 0.16]]),
  count: sq(0.07, [[880, 0, 0.07]]),
  go: sq(0.08, [[1760, 0, 0.14]]),
  /** A turn: a tick, so a swipe is felt. */
  turn: sq(0.025, [[2400, 0, 0.012]]),
  /** A person collected. */
  catch: sq(0.07, [[1568, 0, 0.04], [2093, 0.04, 0.06]]),
  bonus: sq(0.07, [[1319, 0, 0.05], [1760, 0.05, 0.05], [2349, 0.1, 0.09]]),
  /** A level up: one more signal bar. */
  level: sq(0.07, [[784, 0, 0.07], [988, 0.07, 0.07], [1175, 0.14, 0.07], [1568, 0.21, 0.18]]),
  pause: sq(0.06, [[988, 0, 0.06], [659, 0.07, 0.1]]),
  /** The end, after the crash: a falling line. */
  over: sq(0.07, [[784, 0.3, 0.13], [659, 0.44, 0.13], [523, 0.58, 0.13], [392, 0.72, 0.34]]),
  /** A new personal best on the board. */
  best: sq(0.07, [[1047, 0, 0.09], [1319, 0.1, 0.09], [1568, 0.2, 0.09], [2093, 0.3, 0.3], [1568, 0.3, 0.3]]),
} as const;

export type TuneName = keyof typeof TUNES;
const KEY = "snake-sound";

/** The key tones plus the game's tunes and a sound switch kept on this device. */
export function useSnakeSounds() {
  const { unlock, tone, beep, noise, setMuted } = useKeyTones();
  const [on, setOn] = useState(true);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* storage blocked */ }
    if (saved === "off") { setMuted(true); setOn(false); } // eslint-disable-line react-hooks/set-state-in-effect -- read once from the device
  }, [setMuted]);

  const play = useCallback((name: TuneName) => {
    const t = TUNES[name];
    for (const [f, at, len] of t.notes) tone([f], len, t.volume, at, t.wave);
  }, [tone]);

  const crash = useCallback(() => { noise(0.22, 0.18); play("over"); }, [noise, play]);

  const toggleSound = useCallback(() => {
    setOn((v) => {
      const next = !v;
      setMuted(!next);
      try { localStorage.setItem(KEY, next ? "on" : "off"); } catch { /* storage blocked */ }
      return next;
    });
  }, [setMuted]);

  return useMemo(() => ({ unlock, beep, play, crash, soundOn: on, toggleSound }), [unlock, beep, play, crash, on, toggleSound]);
}
