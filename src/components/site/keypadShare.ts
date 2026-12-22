// The share image and the share video with sound for /how-many-clicks (Mustafa, 22 Dec 2026: "shareable with each
// one's personal name ... a photo or a video, with the sound"). Both are drawn in the browser, which shapes Arabic
// correctly, from the same card: the headline, the phone with the name on its screen, presses then and touches now,
// and the way to try it. Browser only.

import { count } from "@/i18n/count";
import type { Locale } from "@/i18n/config";
import type { PagesDict } from "@/i18n/pages";
import { EMPTY, cleanName, pressesFor, touchesFor, type Typing } from "@/lib/keypad";
import { BOXES, SCREEN, drawLcd, newGrid } from "./keypadArt";

type S = PagesDict["clicks"];
export type Assets = { phone: HTMLImageElement; headline: HTMLImageElement };

// The card takes the photo's own background grey, so the cropped photo has no visible box around it.
const PAPER = "#eff0eb", NAVY = "#0a476d", GREEN = "#2d7a55", INK = "#13222e", MIST = "#5f707b";
const TEXT_FACE = '"Ooredoo", "Quicksand", "Varela Round", system-ui, sans-serif';
/** The part of the photo the card shows: the screen and the keys, with the body's width. */
const CROP = { x: 16, y: 400, w: 748, h: 1120 };
export const SITE_PATH = "mashbak.org/how-many-clicks";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error(`image ${src}`));
    img.src = src;
  });
}

export async function loadAssets(): Promise<Assets> {
  const [phone, headline] = await Promise.all([loadImage("/media/how-many-clicks/phone.jpg"), loadImage("/media/how-many-clicks/headline.png")]);
  await Promise.all([`900 40px ${TEXT_FACE}`, `400 40px ${TEXT_FACE}`, '19px "Keypad Heavy"'].map((f) => document.fonts?.load(f).catch(() => null)));
  return { phone, headline };
}

type Frame = { typing: Typing; lit: string | null; cursorOn: boolean; name: string };

/**
 * One card, W x H pixels (portrait). Laid out on a 1080-unit-wide grid: headline, phone, a row with presses then and
 * touches now, and the question with the address. `rtl` puts the first column on the right.
 */
function drawCard(ctx: CanvasRenderingContext2D, W: number, H: number, f: Frame, A: Assets, S: S, locale: Locale, grid: HTMLCanvasElement) {
  const u = W / 1080, HU = H / u, rtl = locale !== "en";
  ctx.save();
  ctx.scale(u, u);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, 1080, HU);
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textBaseline = "alphabetic";
  const edge = rtl ? 1000 : 80;

  // Headline: the campaign's pixel lettering in Arabic, text in English and Hebrew.
  let y = 56;
  if (locale === "ar") {
    const w = HU > 1600 ? 420 : 300, h = (w * A.headline.height) / A.headline.width;
    ctx.drawImage(A.headline, edge - w, y, w, h);
    y += h;
  } else {
    ctx.fillStyle = NAVY;
    ctx.textAlign = rtl ? "right" : "left";
    ctx.font = `900 ${HU > 1600 ? 68 : 56}px ${TEXT_FACE}`;
    for (const line of wrap(ctx, S.title, 920)) { y += HU > 1600 ? 80 : 66; ctx.fillText(line, edge, y); }
    y += 10;
  }

  // The phone, as large as the space left allows.
  const rest = 24 + 24 + 170 + 20 + 140 + 40;
  const ph = Math.min(HU - y - rest, 1120), pw = (ph * CROP.w) / CROP.h, px = (1080 - pw) / 2, py = y + 24;
  const k = pw / CROP.w;
  ctx.drawImage(A.phone, CROP.x, CROP.y, CROP.w, CROP.h, px, py, pw, ph);
  fade(ctx, px, py, pw, ph);
  const sx = px + (SCREEN[0] - CROP.x) * k, sy = py + (SCREEN[1] - CROP.y) * k;
  drawLcd(grid, ctx, sx, sy, (SCREEN[2] / 87) * k, f.typing.text, count("ar", "press", f.typing.count), f.cursorOn);
  if (f.lit && BOXES[f.lit]) { // the light behind a pressed key
    const [x0, y0, x1, y1] = BOXES[f.lit];
    const cx = px + ((x0 + x1) / 2 - CROP.x) * k, cy = py + ((y0 + y1) / 2 - CROP.y) * k;
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "rgb(120 245 180)";
    ctx.shadowColor = "rgb(130 250 190)";
    ctx.shadowBlur = 24 * k;
    ctx.beginPath();
    ctx.ellipse(cx, cy, ((x1 - x0) / 2) * k * 0.92, ((y1 - y0) / 2) * k * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Presses then and touches now, side by side.
  y = py + ph + 24;
  const name = f.name || f.typing.text.trim();
  const cols: [string, string, string][] = [
    [S.then, count(locale, "press", f.typing.count), NAVY],
    [S.now, count(locale, "touch", touchesFor(name)), GREEN],
  ];
  cols.forEach(([label, value, color], i) => {
    const cx = rtl ? 810 - i * 540 : 270 + i * 540;
    ctx.textAlign = "center";
    ctx.fillStyle = MIST;
    ctx.font = `400 36px ${TEXT_FACE}`;
    ctx.fillText(label, cx, y + 44);
    ctx.fillStyle = color;
    ctx.font = `900 76px ${TEXT_FACE}`;
    ctx.fillText(value, cx, y + 136);
  });
  ctx.fillStyle = "#78bf98";
  ctx.fillRect(538, y + 20, 4, 130);

  // The question and the address.
  y += 170 + 20;
  ctx.textAlign = "center";
  ctx.fillStyle = NAVY;
  ctx.font = `900 54px ${TEXT_FACE}`;
  ctx.fillText(S.cardAsk, 540, y + 56);
  ctx.fillStyle = INK;
  ctx.font = `400 36px ${TEXT_FACE}`;
  ctx.fillText(`${S.cardTry} ${SITE_PATH}`, 540, y + 116);
  ctx.restore();
}

/** Fades the phone's cropped edges into the paper, as on the page. */
function fade(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const band = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, PAPER);
    g.addColorStop(1, "rgba(239, 240, 235, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  const fx = w * 0.1, top = h * 0.04, bottom = h * 0.1;
  band(x, 0, x + fx, 0, x, y, fx, h);
  band(x + w, 0, x + w - fx, 0, x + w - fx, y, fx, h);
  band(0, y, 0, y + top, x, y, w, top);
  band(0, y + h, 0, y + h - bottom, x, y + h - bottom, w, bottom);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** The finished name on the phone, as a 1080 x 1350 JPEG (4:5, the shape feeds and chats show whole). */
export async function makeImage(name: string, S: S, locale: Locale): Promise<File> {
  const A = await loadAssets();
  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1350 });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const typing: Typing = { ...EMPTY, text: name, count: pressesFor(name) };
  drawCard(ctx, 1080, 1350, { typing, lit: null, cursorOn: false, name }, A, S, locale, newGrid());
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.9));
  if (!blob) throw new Error("no image");
  return new File([blob], "how-many-clicks.jpg", { type: "image/jpeg" });
}

/** The first container the browser can record, mp4 first (WhatsApp and iPhone play it), else WebM. */
export function videoType(): string | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  for (const t of ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return null;
}

/** The address that opens the page with this name on the phone, cleaned as the page cleans it (spaces, length). */
export function shareUrl(locale: Locale, name: string): string {
  return `${location.origin}/${locale}/how-many-clicks?name=${encodeURIComponent(cleanName(name))}`;
}

/** The message that goes with a share, with the counts filled in: the same name and counts the link opens with. */
export function shareText(S: S, locale: Locale, raw: string): string {
  const name = cleanName(raw);
  return S.shareText
    .replace("{name}", name)
    .replace("{then}", count(locale, "press", pressesFor(name)))
    .replace("{now}", count(locale, "touch", touchesFor(name)));
}
