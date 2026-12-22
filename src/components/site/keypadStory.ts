// The share video of /how-many-clicks, made like the campaign's website story (Mustafa, 22 Dec 2026: "make the video
// come out of the website the same as these"): the question with the visitor's name, the phone typing it one press
// per beat over the campaign's beat, the result, then «وإنتو؟» with the address, the conference lockup on screen all
// along. 9:16, drawn on a canvas and recorded with its sound in the browser. Browser only.

import { count } from "@/i18n/count";
import type { Locale } from "@/i18n/config";
import type { PagesDict } from "@/i18n/pages";
import { CYCLE_MS, EMPTY, STORY_BPM, press, storyBeats, type Typing } from "@/lib/keypad";
import { BOXES, FACE, IMG_H, IMG_W, SCREEN, drawLcd, newGrid } from "./keypadArt";

type S = PagesDict["clicks"];

/** Where each part of the music sits in story-beat.mp3: start and length in seconds (made from the story's beat). */
const SPRITE = {
  intro: [0, 3.075], click: [3.325, 0.4], bedlo: [3.975, 0.7687], bedhi: [4.9937, 0.7687],
  note0: [6.0124, 1.4], note1: [7.6624, 1.4], note2: [9.3124, 1.4], note3: [10.9624, 1.4], note4: [12.6124, 1.4], note5: [14.2623, 1.4],
  result: [15.9123, 1.8], outro: [17.9623, 7.5562],
} as const;

const BEAT = 60 / STORY_BPM;
const PAPER = "#eff0eb", NAVY = "#073d66", GREEN = "#2d8258", YELLOW = "#ffd23f";
/** The pixel lettering and the call to action: Ooredoo Heavy for Arabic, Quicksand and Varela Round for the rest. */
const HEAVY = '"Keypad Heavy", "Quicksand", "Varela Round", system-ui, sans-serif';
const PILL_FACE = '"Quicksand", "Varela Round", system-ui, sans-serif';
export const STORY_PATH = "mashbak.org/how-many-clicks";

type Assets = { phone: CanvasImageSource; lockup: HTMLImageElement; wordmark: HTMLImageElement; funders: HTMLImageElement };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error(`image ${src}`));
    img.src = src;
  });
}

async function loadAll(a: AudioContext): Promise<[Assets, AudioBuffer]> {
  const m = "/media/how-many-clicks/";
  const [phone, lockup, wordmark, funders, beat] = await Promise.all([
    loadImage(`${m}phone.jpg`), loadImage(`${m}lockup-wide.png`), loadImage(`${m}wordmark.png`), loadImage(`${m}funders.png`),
    fetch(`${m}story-beat.mp3`).then((r) => { if (!r.ok) throw new Error("beat"); return r.arrayBuffer(); }).then((b) => a.decodeAudioData(b)),
  ]);
  await Promise.all([`52px ${FACE}`, `700 52px ${HEAVY}`, `600 46px ${PILL_FACE}`].map((f) => document.fonts?.load(f).catch(() => null)));
  return [{ phone: softEdges(phone), lockup, wordmark, funders }, beat];
}

/** The phone photo with its edges faded out, so its own background and shadow leave no box on the paper. */
function softEdges(img: HTMLImageElement): HTMLCanvasElement {
  const c = Object.assign(document.createElement("canvas"), { width: IMG_W, height: IMG_H });
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, IMG_W, IMG_H);
  g.globalCompositeOperation = "destination-out";
  const band = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    l.addColorStop(0, "#000");
    l.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = l;
    g.fillRect(rx, ry, rw, rh);
  };
  band(0, 0, 90, 0, 0, 0, 90, IMG_H);
  band(IMG_W, 0, IMG_W - 90, 0, IMG_W - 90, 0, 90, IMG_H);
  band(0, IMG_H, 0, IMG_H - 170, 0, IMG_H - 170, IMG_W, 170);
  return c;
}

/** Text in the campaign's pixel lettering: heavy letters sampled on a grid `rows` squares tall, `cell` px a square. */
function pixelText(text: string, rows: number, color: string, rtl: boolean): HTMLCanvasElement {
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `700 ${rows}px ${HEAVY}`;
  const w = Math.ceil(probe.measureText(text).width) + 6, h = Math.ceil(rows * 1.9);
  const g = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const c = g.getContext("2d", { willReadFrequently: true })!;
  c.font = `700 ${rows}px ${HEAVY}`;
  c.direction = rtl ? "rtl" : "ltr";
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.fillText(text, w / 2, Math.round(rows * 1.25));
  const px = c.getImageData(0, 0, w, h).data;
  // Trim to the lit squares so lines centre by their ink.
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (px[(j * w + i) * 4 + 3] > 110) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  const out = Object.assign(document.createElement("canvas"), { width: Math.max(1, x1 - x0 + 1), height: Math.max(1, y1 - y0 + 1) });
  const o = out.getContext("2d")!;
  o.fillStyle = color;
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (px[(j * w + i) * 4 + 3] > 110) o.fillRect(i - x0, j - y0, 1, 1);
  return out;
}

type Line = { img: HTMLCanvasElement; cell: number };
/** Lines of pixel text, each `cell` px a square, made smaller where a line would pass the 840 px between the logos. */
function lines(parts: [string, string, number][], rtl: boolean): Line[] {
  return parts.map(([text, color, scale]) => {
    const img = pixelText(text, 22, color, rtl);
    return { img, cell: Math.min(4 * scale, 840 / img.width) };
  });
}

const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
const smooth = (t: number) => { const q = Math.min(1, Math.max(0, t)); return q * q * (3 - 2 * q); };

/**
 * Records the story for `name` as a 9:16 video with its music (720 x 1280). Takes as long as the video; the music
 * also plays aloud while it records. `a` must already be running (started by the visitor's tap).
 */
export async function makeStory(name: string, S: S, locale: Locale, a: AudioContext, type: string, onProgress?: (share: number) => void): Promise<File> {
  const [A, beat] = await loadAll(a);
  const W = 720, H = 1280, u = W / 1080;
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const grid = newGrid();
  const T = storyBeats(name);
  const N = T.presses.length;

  // The typing state after each press, so the screen shows what the page shows.
  const states: Typing[] = [];
  let s = EMPTY;
  T.presses.forEach((p, i) => {
    s = press(s, p.key, p.beat * BEAT * 1000);
    states.push(s);
    if (T.letters.includes(p.beat) && i < N - 1) s = { ...s, lastKey: null, lastAt: -CYCLE_MS };
  });
  const final: Typing = { ...EMPTY, text: name, count: N };

  const rtl = locale !== "en";
  const split = (t: string) => t.split("\n");
  const [ask1, ask2] = split(S.storyAsk.replace("{name}", name));
  const [res1, res2] = split(S.storyResult.replace("{name}", name).replace("{count}", count(locale, "press", N)));
  const [you1, you2] = split(S.storyYou);
  const H1 = lines([[ask1, NAVY, 0.9], [ask2, GREEN, 0.9]], rtl);
  const H2 = lines([[res1, NAVY, 0.9], [res2, GREEN, 0.95]], rtl);
  const H3 = lines([[you1, GREEN, 0.9], [you2, NAVY, 0.92]], rtl);

  // Frames of the story, counted at 30 a second, as the campaign video was made.
  const BT = BEAT * 30, b = (x: number) => x * BT;
  const head = (L: Line[], f: number, t0: number, t1: number) => {
    const fade = 1 - Math.min(1, Math.max(0, (f - t1) / 5));
    if (fade <= 0 || f < t0) return;
    let y = 362;
    L.forEach(({ img, cell }, i) => {
      const e = t0 > 0 ? easeOut((f - t0 - i * 4) / 8) : 1;
      ctx.globalAlpha = e * fade;
      ctx.imageSmoothingEnabled = false;
      const w = img.width * cell, h = img.height * cell;
      ctx.drawImage(img, 540 - w / 2, y + 16 * (1 - e), w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 1;
      y += h + 14;
    });
  };

  const draw = (f: number) => {
    let n = 0, d = 99;
    T.presses.forEach((p, i) => { if (f >= b(p.beat)) { n = i + 1; d = f - b(p.beat); } });
    const blink = Math.floor(f / 15) % 2 === 0;
    let typing: Typing = EMPTY, cursor = blink;
    if (f >= b(T.cta + 0.7) || n === 0) typing = EMPTY;
    else if (n === N && d > 16) typing = final;
    else { typing = states[n - 1]; cursor = false; }

    ctx.setTransform(u, 0, 0, u, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, 1080, 1920);

    // The phone: large while it types, then smaller above the call to action.
    const q = smooth((f - b(T.cta)) / 20);
    const hop = d < 4 ? [5, 3, -1, 0][d | 0] : 0;
    const k = 0.83 * (1 - q) + 0.4245 * q, top = 345 * (1 - q) + 571 * q + hop, left = 540 - (IMG_W * k) / 2;
    ctx.drawImage(A.phone, left, top, IMG_W * k, IMG_H * k);
    const label = typing.count === 1 ? "1 كبسة" : count("ar", "press", typing.count); // «كبسة واحدة» runs into the bars
    drawLcd(grid, ctx, left + SCREEN[0] * k, top + SCREEN[1] * k, (SCREEN[2] / 87) * k, typing.text, label, cursor);
    if (n > 0 && d < 9) { // the light on the key just pressed
      const [x0, y0, x1, y1] = BOXES[T.presses[n - 1].key];
      ctx.save();
      ctx.globalAlpha = [1, 1, 1, 0.9, 0.75, 0.55, 0.35, 0.2, 0.1][d | 0];
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = "rgb(130 240 175)";
      ctx.shadowColor = "rgb(130 240 175)";
      ctx.shadowBlur = 14 * k;
      ctx.beginPath();
      ctx.ellipse(left + ((x0 + x1) / 2) * k, top + ((y0 + y1) / 2) * k, ((x1 - x0) / 2) * k * 0.9, ((y1 - y0) / 2) * k * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Paper above the phone, fading into it, so the headline stands on a clean ground.
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, 1080, 568);
    const g = ctx.createLinearGradient(0, 568, 0, 602);
    g.addColorStop(0, PAPER);
    g.addColorStop(1, "rgba(239, 240, 235, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 568, 1080, 34);

    // The conference lockup and the wordmark, on screen all along.
    ctx.drawImage(A.lockup, 120, 252, 370, (370 * A.lockup.height) / A.lockup.width);
    ctx.drawImage(A.wordmark, 960 - 180, 262, 180, (180 * A.wordmark.height) / A.wordmark.width);

    head(H1, f, 0, b(T.result) - 6);
    head(H2, f, b(T.result), b(T.cta) - 5);
    head(H3, f, b(T.cta) + 3, Infinity);

    const c0 = b(T.cta) + 16;
    if (f >= c0) {
      let e = easeOut((f - c0) / 8);
      ctx.globalAlpha = e;
      ctx.fillStyle = NAVY;
      ctx.font = `700 52px ${HEAVY}`;
      ctx.direction = rtl ? "rtl" : "ltr";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(S.storyTry, 540, 1246 + 14 * (1 - e));
      e = easeOut((f - c0 - 8) / 8);
      const pulse = f > b(T.cta + 3) ? 1 + 0.035 * Math.max(0, Math.sin(((f - b(T.cta + 3)) / BT) * Math.PI)) : 0.9 + 0.1 * e;
      ctx.globalAlpha = e;
      ctx.font = `600 46px ${PILL_FACE}`;
      ctx.direction = "ltr";
      const pw = (ctx.measureText(STORY_PATH).width + 72) * pulse, ph = 92 * pulse;
      ctx.fillStyle = YELLOW;
      ctx.beginPath();
      ctx.roundRect(540 - pw / 2, 1372 - ph / 2, pw, ph, ph / 2);
      ctx.fill();
      ctx.fillStyle = NAVY;
      ctx.textBaseline = "middle";
      ctx.font = `600 ${46 * pulse}px ${PILL_FACE}`;
      ctx.fillText(STORY_PATH, 540, 1372 + 2);
      ctx.globalAlpha = easeOut((f - c0 - 14) / 8);
      ctx.drawImage(A.funders, 540 - 370, 1440, 740, (740 * A.funders.height) / A.funders.width);
      ctx.globalAlpha = 1;
    }
  };

  // Sound: the story's beat, lined up with the presses of this name, to the recording and the speakers.
  const dest = a.createMediaStreamDestination();
  const sources: AudioBufferSourceNode[] = [];
  const play = (part: keyof typeof SPRITE, atBeat: number, t0: number) => {
    const src = a.createBufferSource();
    sources.push(src);
    src.buffer = beat;
    src.connect(dest);
    src.connect(a.destination);
    const [off, len] = SPRITE[part];
    src.start(t0 + atBeat * BEAT, off, len);
  };

  const stream = canvas.captureStream(30);
  for (const track of dest.stream.getAudioTracks()) stream.addTrack(track);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((ok) => { rec.onstop = () => ok(); });

  draw(0);
  rec.start(250);
  const t0 = a.currentTime + 0.1;
  play("intro", 0, t0);
  for (let x = 4; x <= T.last; x++) play(x - 4 < (T.last - 4) / 2 ? "bedlo" : "bedhi", x, t0); // the bass steps up halfway
  for (const p of T.presses) play("click", p.beat, t0);
  const L = T.letters.length;
  T.letters.forEach((at, j) => play(`note${L <= 6 ? 6 - L + j : j % 6}` as keyof typeof SPRITE, at, t0));
  play("result", T.result, t0);
  play("outro", T.cta - 1, t0);

  const total = T.end * BEAT;
  const started = performance.now();
  const finish = () => {
    for (const src of sources) { try { src.stop(); } catch { /* not started yet */ } } // no music left playing after the video
    for (const track of stream.getTracks()) track.stop();
  };
  await new Promise<void>((done, fail) => {
    const tick = () => {
      // The clock is the audio's; if it stalls (context suspended or interrupted), give up instead of waiting forever.
      if ((performance.now() - started) / 1000 > total + 5) { rec.stop(); finish(); fail(new Error("audio stalled")); return; }
      const t = a.currentTime - t0;
      // Recorded frames trail the sound by a few hundredths of a second (measured 22 Dec: about 0.08 s in Chrome),
      // so the picture runs a little ahead to keep each key light on its click.
      draw(Math.max(0, t + 0.06) * 30);
      onProgress?.(Math.min(1, Math.max(0, t) / total));
      if (t < total) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await stopped;
  finish();
  const blob = new Blob(chunks, { type: type.split(";")[0] });
  return new File([blob], `how-many-clicks.${type.startsWith("video/mp4") ? "mp4" : "webm"}`, { type: blob.type });
}
