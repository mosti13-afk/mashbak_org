"use client";

import { useCallback, useEffect, useRef } from "react";

/*
 * The photographed old phone shared by the campaign games (/how-many-clicks and /snake): where its keys and screen
 * are on the photo, the LCD grid, and the key tones.
 */

export const IMG_W = 780, IMG_H = 1610;
export const PHONE_PHOTO = "/media/how-many-clicks/phone.jpg";
/** Key boxes in the 780 x 1610 photo: left, top, right, bottom. */
export const BOXES: Record<string, [number, number, number, number]> = {
  "1": [137, 1027, 256, 1090], "2": [326, 1059, 455, 1119], "3": [524, 1027, 644, 1098], "4": [144, 1138, 263, 1206],
  "5": [326, 1170, 454, 1228], "6": [517, 1138, 637, 1209], "7": [151, 1249, 270, 1317], "8": [326, 1281, 454, 1333],
  "9": [510, 1249, 630, 1318], "*": [159, 1360, 275, 1421], "0": [326, 1392, 454, 1443], "#": [503, 1360, 622, 1425],
};
export const DTMF: Record<string, [number, number]> = {
  "1": [697, 1209], "2": [697, 1336], "3": [697, 1477], "4": [770, 1209], "5": [770, 1336], "6": [770, 1477],
  "7": [852, 1209], "8": [852, 1336], "9": [852, 1477], "*": [941, 1209], "0": [941, 1336], "#": [941, 1477],
};
/** Screen grid in LCD squares, and the size of one square on the canvas. */
export const GW = 87, GH = 60, CELL = 5;
export const FACE = '"Keypad Heavy", "Ooredoo", Tahoma, sans-serif';
export const LCD_INK = "rgba(34, 46, 38, 0.88)";

/** The position of a key's button on the photo, in percent. */
export function keyStyle(k: string) {
  const [x0, y0, x1, y1] = BOXES[k];
  return { left: `${(x0 / IMG_W) * 100}%`, top: `${(y0 / IMG_H) * 100}%`, width: `${((x1 - x0) / IMG_W) * 100}%`, height: `${((y1 - y0) / IMG_H) * 100}%` };
}
export function keySide(k: string) {
  const x0 = BOXES[k][0];
  return x0 < 300 ? "kp-left" : x0 > 480 ? "kp-right" : null;
}

/** Copies a small drawing (grid pixels with ink) onto the LCD canvas as squares. */
export function paintLcd(g: CanvasRenderingContext2D, out: HTMLCanvasElement) {
  const o = out.getContext("2d");
  if (!o) return;
  const px = g.getImageData(0, 0, GW, GH).data;
  o.clearRect(0, 0, out.width, out.height);
  o.fillStyle = LCD_INK;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (px[(y * GW + x) * 4 + 3] > 110) o.fillRect(x * CELL, y * CELL, CELL - 1, CELL - 1);
}

/*
 * Sound on iPhone (Mustafa, 21 Dec 2026: no sound on mobile). iOS keeps Web Audio silent until a touch has started
 * it, and plays it as "ambient" sound that the ring/silent switch mutes. So on the first press of a key: ask for
 * the "playback" audio session where Safari offers it (iOS 17+), create and resume the context inside the gesture,
 * start a one-sample silent buffer, and play a short silent file through an audio element, which moves older iOS
 * versions to playback too. Only same-origin media is allowed by the CSP, hence the file and not a data URL.
 */
export function useKeyTones() {
  const audio = useRef<AudioContext | null>(null);
  const unlocked = useRef(false);
  const muted = useRef(false);

  const ensure = useCallback((): AudioContext | null => {
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session && session.type !== "playback") session.type = "playback";
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const a = (audio.current ??= new Ctx());
      if (a.state !== "running") void a.resume().catch(() => {});
      return a;
    } catch {
      return null;
    }
  }, []);

  /** Called from a visitor's own press, so audio starts only when someone uses the phone. */
  const unlock = useCallback(() => {
    if (unlocked.current) return;
    const a = ensure();
    if (!a) return;
    unlocked.current = true;
    try {
      const src = a.createBufferSource();
      src.buffer = a.createBuffer(1, 1, 22050);
      src.connect(a.destination);
      src.start(0);
      const el = new Audio("/media/how-many-clicks/silence.wav");
      el.setAttribute("playsinline", "");
      void el.play().catch(() => {});
    } catch {
      /* nothing more to try */
    }
  }, [ensure]);

  // Leaving the page: give the audio session back and close the context.
  useEffect(() => () => {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && unlocked.current) session.type = "auto";
    void audio.current?.close().catch(() => {});
    audio.current = null;
  }, []);

  /** Plays frequencies together for `sec` seconds, optionally after `delay`. Silent where audio is unavailable. */
  const tone = useCallback((freqs: readonly number[], sec = 0.1, volume = 0.25, delay = 0, wave: OscillatorType = "sine") => {
    if (muted.current) return;
    const a = ensure();
    if (!a) return;
    try {
      const t = a.currentTime + delay, gain = a.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.005);
      gain.gain.linearRampToValueAtTime(0.0001, t + sec);
      gain.connect(a.destination);
      for (const f of freqs) {
        const o = a.createOscillator();
        o.type = wave;
        o.frequency.value = f;
        o.connect(gain);
        o.start(t);
        o.stop(t + sec + 0.01);
      }
    } catch {
      /* no sound available */
    }
  }, [ensure]);

  /** A short burst of fading noise (a crash), optionally after `delay`. */
  const noise = useCallback((sec = 0.25, volume = 0.2, delay = 0) => {
    if (muted.current) return;
    const a = ensure();
    if (!a) return;
    try {
      const n = Math.round(a.sampleRate * sec), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
      const src = a.createBufferSource(), gain = a.createGain(), t = a.currentTime + delay;
      src.buffer = buf;
      gain.gain.value = volume;
      src.connect(gain).connect(a.destination);
      src.start(t);
    } catch {
      /* no sound available */
    }
  }, [ensure]);

  /** A key's DTMF tone (phone speakers are small: louder than on the campaign page). */
  const beep = useCallback((key: string) => { if (DTMF[key]) tone(DTMF[key]); }, [tone]);

  /** Sound off or on again (the Snake page's sound button). */
  const setMuted = useCallback((m: boolean) => { muted.current = m; }, []);

  return { unlock, tone, beep, noise, setMuted };
}
