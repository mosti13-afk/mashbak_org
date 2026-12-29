// The «رح أكون هناك» story card behind /attending (conference campaign, Mustafa, 21 to 29 Dec 2026): the visitor's photo on
// the display of the first phone they had. Everything is drawn in the browser on a 1080 x 1920 canvas; the photo is never
// uploaded. The words on the card are the campaign's own (dialect, Arabic in every language of the page).

export type CardPhone = { id: string; name: string; cols: number; mode: "mono" | "c12" | "c16" | "c18"; w: number; h: number; body: number[]; screen: number[] };
type Layer = HTMLImageElement;
export type CardLayers = { main: Layer; acc: Layer; strip: Layer; phrase: Layer };
/** ox and oy: where the photo sits inside the display, from -1 to 1. */
export type CardPhoto = { image: HTMLCanvasElement; zoom: number; ox: number; oy: number };
type Ctx = CanvasRenderingContext2D;

export const CARD_PHONES: CardPhone[] = [
  { id: "nokia-3210", name: "Nokia 3210", cols: 84, mode: "mono", w: 650, h: 1326, body: [88, 88, 563, 1238], screen: [172, 364, 478, 597] },
  { id: "nokia-8210", name: "Nokia 8210", cols: 84, mode: "mono", w: 690, h: 1359, body: [105, 105, 585, 1255], screen: [190, 401, 507, 641] },
  { id: "nokia-3310", name: "Nokia 3310", cols: 84, mode: "mono", w: 681, h: 1342, body: [96, 96, 585, 1246], screen: [171, 393, 511, 647] },
  { id: "siemens-c35", name: "Siemens C35", cols: 96, mode: "mono", w: 576, h: 1332, body: [91, 91, 486, 1241], screen: [161, 403, 415, 584] },
  { id: "ericsson-t68", name: "Ericsson T68", cols: 80, mode: "c12", w: 691, h: 1372, body: [112, 112, 580, 1262], screen: [184, 321, 505, 649] },
  { id: "nokia-1100", name: "Nokia 1100", cols: 96, mode: "mono", w: 695, h: 1332, body: [91, 91, 604, 1241], screen: [183, 359, 512, 622] },
  { id: "nokia-3100", name: "Nokia 3100", cols: 64, mode: "c12", w: 660, h: 1335, body: [93, 93, 567, 1243], screen: [173, 296, 487, 612] },
  { id: "nokia-6600", name: "Nokia 6600", cols: 96, mode: "c16", w: 807, h: 1339, body: [95, 95, 712, 1245], screen: [212, 303, 595, 753] },
  { id: "samsung-e700", name: "Samsung E700", cols: 110, mode: "c16", w: 559, h: 1320, body: [87, 83, 472, 1233], screen: [153, 202, 407, 450] },
  { id: "se-t610", name: "Sony Ericsson T610", cols: 110, mode: "c16", w: 697, h: 1368, body: [109, 109, 588, 1259], screen: [178, 232, 521, 607] },
  { id: "nokia-6230", name: "Nokia 6230", cols: 80, mode: "c16", w: 679, h: 1326, body: [88, 88, 591, 1238], screen: [173, 332, 500, 659] },
  { id: "nokia-3220", name: "Nokia 3220", cols: 80, mode: "c16", w: 729, h: 1339, body: [95, 95, 635, 1245], screen: [211, 345, 520, 654] },
  { id: "nokia-7610", name: "Nokia 7610", cols: 96, mode: "c16", w: 758, h: 1347, body: [99, 99, 660, 1249], screen: [194, 320, 564, 766] },
  { id: "razr-v3", name: "Motorola RAZR V3", cols: 110, mode: "c18", w: 531, h: 1313, body: [86, 86, 446, 1236], screen: [147, 225, 385, 531] },
  { id: "nokia-8800", name: "Nokia 8800", cols: 120, mode: "c18", w: 639, h: 1344, body: [97, 97, 542, 1247], screen: [172, 272, 466, 554] },
  { id: "nokia-n70", name: "Nokia N70", cols: 110, mode: "c18", w: 723, h: 1329, body: [90, 90, 634, 1240], screen: [175, 319, 550, 760] },
  { id: "se-k750", name: "Sony Ericsson K750", cols: 110, mode: "c18", w: 725, h: 1348, body: [99, 99, 626, 1249], screen: [198, 227, 527, 653] },
  { id: "nokia-n73", name: "Nokia N73", cols: 140, mode: "c18", w: 698, h: 1352, body: [101, 101, 598, 1251], screen: [153, 210, 542, 747] },
  { id: "lg-chocolate", name: "LG Chocolate", cols: 140, mode: "c18", w: 615, h: 1346, body: [99, 99, 518, 1249], screen: [154, 226, 460, 621] },
  { id: "nokia-n95", name: "Nokia N95", cols: 140, mode: "c18", w: 797, h: 1337, body: [94, 94, 703, 1244], screen: [167, 240, 624, 871] }
];
const LAY = {"W": 1080, "H": 1920, "XL": 120, "XR": 960, "phrase": {w: 114, h: 25}, "strip": [210, 1455, 870, 1520], "row": [211, 1357, 870, 1435], "m_main": [211, 1358, 870, 1435], "m_acc": [640, 1357, 835, 1426]};
// The card is a 9:16 story (1080 x 1920), always white. Everything that carries a message sits inside the part of a story
// that phones never cover: x 120 to 960, y 250 to 1520. From the top: the sentence, "my first phone was" and the model,
// then the whole phone, standing in front of a mint circle. Under it: the conference name, the day and place, the logo strip.
export const CARD_W = LAY.W, CARD_H = LAY.H;
const XL = LAY.XL, XR = LAY.XR, CX = (XL + XR) / 2;
const TEXT_TOP = 256, CELL = 6, CAP_GAP = 26, CAP_SIZE = 32, PHONE_GAP = 30, PHONE_BOTTOM = LAY.row[1] - 34, PHONE_MAX_W = 560;
const NAVY = "#0a476d", MINT = "#78bf98", WHITE = "#ffffff";
export const FIRST_LABEL = "أول تلفون إلي كان";
/** The caption's two faces, for the page to load before the first drawing (the Latin one is declared in globals.css). */
export const CARD_FONTS = ['400 32px "Ooredoo"', '32px "Card Rubik"'];
const BODY = '"Ooredoo", "Card Rubik", sans-serif', LATIN = '"Card Rubik", sans-serif';
const MONO_BG = [186, 200, 160], MONO_FG = [47, 56, 44];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/* ---------- the phone's display ---------- */
// One-colour displays are drawn at twice their real number of columns, so a face stays a face at story size.
export function lcdSize(p: CardPhone) {
  const sw = p.screen[2] - p.screen[0], sh = p.screen[3] - p.screen[1], cols = p.mode === "mono" ? p.cols * 2 : p.cols;
  return { cols, rows: Math.max(8, Math.round(cols * sh / sw)), u: Math.max(1, Math.round(cols / 84)) };
}
function drawPerson(c: Ctx, cols: number, rows: number, top: number) {
  // before a photo is added: a head and shoulders
  const h = rows - top, cx = cols / 2;
  c.beginPath(); c.arc(cx, top + h * 0.36, Math.min(cols, h) * 0.17, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(cx, top + h * 1.0, cols * 0.33, h * 0.38, 0, Math.PI, Math.PI * 2); c.fill();
}
function statusBar(c: Ctx, cols: number, u: number, mono: boolean) {
  // four rising signal bars and a battery, in display pixels
  const hBar = 9 * u;
  c.fillStyle = mono ? `rgb(${MONO_BG})` : NAVY; c.fillRect(0, 0, cols, hBar);
  c.fillStyle = mono ? `rgb(${MONO_FG})` : "#ffffff";
  for (let i = 0; i < 4; i++) { const bh = (2 + i * 2 - (i === 3 ? 1 : 0)) * u; c.fillRect((2 + i * 3) * u, hBar - u - bh, 2 * u, bh); }
  const bx = cols - 13 * u, by = 2 * u;
  c.fillRect(bx, by, 10 * u, 5 * u); c.fillRect(bx + 10 * u, by + u, u, 3 * u);
  c.fillStyle = mono ? `rgb(${MONO_BG})` : NAVY; c.fillRect(bx + u, by + u, 8 * u, 3 * u);
  c.fillStyle = mono ? `rgb(${MONO_FG})` : MINT; c.fillRect(bx + 2 * u, by + 2 * u - (u > 1 ? u / 2 : 1), 6 * u, u > 1 ? 2 * u : 3);
  if (mono) { c.fillStyle = `rgb(${MONO_FG})`; c.fillRect(0, hBar, cols, Math.max(1, u / 2)); }
  return hBar + (mono ? 1 : 0);
}
function buildLCD(p: CardPhone, photo: CardPhoto | null) {
  const { cols, rows, u } = lcdSize(p), mono = p.mode === "mono";
  const lc = document.createElement("canvas"); lc.width = cols; lc.height = rows;
  const c = lc.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = mono ? "#ffffff" : "#cfe6da"; c.fillRect(0, 0, cols, rows);
  if (photo) {
    const ph = photo.image, s0 = Math.max(cols / ph.width, rows / ph.height), s = s0 * photo.zoom;
    const w = ph.width * s, h = ph.height * s;
    const x = (cols - w) / 2 + photo.ox * (w - cols) / 2, y = (rows - h) / 2 + photo.oy * (h - rows) / 2;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    c.drawImage(ph, x, y, w, h);
  } else {
    c.fillStyle = mono ? "#3a3a3a" : NAVY; drawPerson(c, cols, rows, 9 * u);
  }
  const id = c.getImageData(0, 0, cols, rows), d = id.data;
  if (mono) {
    // stretch the tones, sharpen a little, then one bit per pixel with the error spread to the neighbours (Atkinson)
    const n = cols * rows, hist = new Uint32Array(256), lum = new Float32Array(n);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; lum[j] = l; hist[l | 0]++; }
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.03) { lo = v; break; } }
    acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.03) { hi = v; break; } }
    if (hi - lo < 40) { lo = Math.max(0, lo - 20); hi = Math.min(255, hi + 20); }
    const v = new Float32Array(n);
    for (let y = 0, j = 0; y < rows; y++) for (let x = 0; x < cols; x++, j++) {
      const xa = x > 0 ? j - 1 : j, xb = x < cols - 1 ? j + 1 : j, ya = y > 0 ? j - cols : j, yb = y < rows - 1 ? j + cols : j;
      const blur = (lum[xa] + lum[xb] + lum[ya] + lum[yb] + lum[j] * 2) / 6;
      const t = Math.min(1, Math.max(0, (lum[j] + (lum[j] - blur) * 1.2 - lo) / (hi - lo)));
      v[j] = Math.pow(t, 0.85);
    }
    for (let y = 0, j = 0; y < rows; y++) for (let x = 0; x < cols; x++, j++) {
      const on = v[j] < 0.5, e = (v[j] - (on ? 0 : 1)) / 8;
      if (x + 1 < cols) v[j + 1] += e; if (x + 2 < cols) v[j + 2] += e;
      if (y + 1 < rows) { if (x > 0) v[j + cols - 1] += e; v[j + cols] += e; if (x + 1 < cols) v[j + cols + 1] += e; }
      if (y + 2 < rows) v[j + 2 * cols] += e;
      const k = on ? MONO_FG : MONO_BG, i = j * 4; d[i] = k[0]; d[i + 1] = k[1]; d[i + 2] = k[2]; d[i + 3] = 255;
    }
  } else {
    // early colour displays: few colours per channel, a little washed out
    const bits = p.mode === "c12" ? 3 : p.mode === "c16" ? 4 : 5, lv = (1 << bits) - 1, wash = p.mode === "c18" ? 0.08 : 0.16;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i += 4) {
      const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
      const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      for (let k = 0; k < 3; k++) {
        let v = d[i + k]; v = v + (g - v) * wash; v = 12 + v * 0.94;
        v = Math.round(v / 255 * lv + th) / lv * 255; d[i + k] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
  c.putImageData(id, 0, 0);
  statusBar(c, cols, u, mono);
  return lc;
}

/* ---------- the card ---------- */
// The text block's height is fixed, so the phone always gets the same room: from under the caption to above the footer row.
const CAP_H = Math.round(CAP_SIZE * 0.98), PHONE_TOP = TEXT_TOP + LAY.phrase.h * CELL + CAP_GAP + CAP_H + PHONE_GAP;
// The whole phone, as large as that room allows.
function placement(p: CardPhone) {
  const bw = p.body[2] - p.body[0], bh = p.body[3] - p.body[1];
  const s = Math.min((PHONE_BOTTOM - PHONE_TOP) / bh, PHONE_MAX_W / bw);
  return { s, bx: (p.body[0] + p.body[2]) / 2, by: p.body[1], top: Math.round(PHONE_TOP + (PHONE_BOTTOM - PHONE_TOP - bh * s) / 2) };
}
// paper grain: one tile of soft noise, multiplied over the grounds and the inks
let grainTile: HTMLCanvasElement | null = null;
function grain() {
  if (grainTile) return grainTile;
  const N = 512, t = document.createElement("canvas"); t.width = t.height = N;
  const c = t.getContext("2d")!, id = c.createImageData(N, N), d = id.data, w = new Float32Array(N * N), v = new Float32Array(N * N);
  let seed = 20270115; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < w.length; i++) w[i] = rnd() + rnd() + rnd() - 1.5;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const xa = (x + N - 1) % N, xb = (x + 1) % N, ya = (y + N - 1) % N, yb = (y + 1) % N;
    v[y * N + x] = (w[y * N + x] * 2 + w[y * N + xa] + w[y * N + xb] + w[ya * N + x] + w[yb * N + x]) / 6;
  }
  for (let i = 0; i < v.length; i++) { const g = Math.max(236, Math.min(255, 253 + v[i] * 14)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g; d[i * 4 + 3] = 255; }
  c.putImageData(id, 0, 0); grainTile = t; return t;
}
// a baked alpha layer in one colour, optionally scaled by a whole number without smoothing (the pixel letters)
function tinted(mask: Layer, colour: string, cell?: number) {
  const k = cell || 1, t = document.createElement("canvas"); t.width = mask.width * k; t.height = mask.height * k; const c = t.getContext("2d")!;
  c.imageSmoothingEnabled = false; c.drawImage(mask, 0, 0, t.width, t.height);
  c.globalCompositeOperation = "source-in"; c.fillStyle = colour; c.fillRect(0, 0, t.width, t.height); return t;
}
// Text is placed by its ink, not by its box: the ink is centred on cx and its top edge sits on `top`.
function inkMetrics(c: Ctx, text: string, font: string, dir?: CanvasDirection) {
  c.font = font; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.direction = dir || "rtl";
  const m = c.measureText(text);
  return { l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent };
}
let bgLayer: HTMLCanvasElement | null = null, bgKey = "";
function buildBackground(p: CardPhone, L: CardLayers) {
  if (bgLayer && p.id === bgKey) return bgLayer;
  if (!bgLayer) { bgLayer = document.createElement("canvas"); bgLayer.width = CARD_W; bgLayer.height = CARD_H; }
  const c = bgLayer.getContext("2d")!;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-over";
  c.fillStyle = WHITE; c.fillRect(0, 0, CARD_W, CARD_H);
  // the mint circle behind the phone: the phone stands out of it at the top and the bottom
  const cy = (PHONE_TOP + PHONE_BOTTOM) / 2, r = Math.round((PHONE_BOTTOM - PHONE_TOP) / 2 - 46);
  c.fillStyle = MINT; c.beginPath(); c.arc(CX, cy, r, 0, Math.PI * 2); c.fill();
  // the sentence in the campaign's pixel letters
  const ph = LAY.phrase, pw = ph.w * CELL, phh = ph.h * CELL, px = Math.round(CX - pw / 2);
  let y = TEXT_TOP;
  c.drawImage(tinted(L.phrase, NAVY, CELL), px, y);
  y += phh + CAP_GAP;
  // caption: the Arabic words on the right, the model on the left, set as one line and centred by its ink
  const fa = inkMetrics(c, FIRST_LABEL, CAP_SIZE + "px " + BODY), fm = inkMetrics(c, p.name, CAP_SIZE + "px " + LATIN, "ltr");
  const capA = Math.max(fa.a, fm.a);
  const gap = 14, wA = fa.l + fa.r, wM = fm.l + fm.r, left = Math.round(CX - (wA + gap + wM) / 2), base = Math.round(y + capA);
  c.fillStyle = NAVY; c.textAlign = "left"; c.textBaseline = "alphabetic";
  c.direction = "ltr"; c.font = CAP_SIZE + "px " + LATIN; c.fillText(p.name, left + fm.l, base);
  c.direction = "rtl"; c.font = CAP_SIZE + "px " + BODY; c.fillText(FIRST_LABEL, left + wM + gap + fa.l, base);
  // footer: the conference name (FULL in mint), the day and the place, then the logo strip
  c.drawImage(tinted(L.main, NAVY), LAY.m_main[0], LAY.m_main[1]);
  c.drawImage(tinted(L.acc, MINT), LAY.m_acc[0], LAY.m_acc[1]);
  // under the part a story keeps clear: four rising bars in a pale mint (decoration only, no message depends on them)
  c.fillStyle = "#e2f1e9";
  for (let i = 0; i < 4; i++) { const bh = 96 + i * 62; c.fillRect(XL + i * 223, CARD_H - bh, 171, bh); }
  c.globalCompositeOperation = "multiply"; c.fillStyle = c.createPattern(grain(), "repeat")!; c.fillRect(0, 0, CARD_W, CARD_H);
  c.globalCompositeOperation = "source-over";
  c.drawImage(L.strip, LAY.strip[0], LAY.strip[1]);
  bgKey = p.id; return bgLayer;
}
export function drawCard(ctx: Ctx, p: CardPhone, img: HTMLImageElement, layers: CardLayers, photo: CardPhoto | null) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(buildBackground(p, layers), 0, 0);
  const { s, bx, by, top } = placement(p), [x0, y0, x1, y1] = p.screen;
  ctx.translate(CX, top); ctx.scale(s, s); ctx.translate(-bx, -by);
  const lcd = buildLCD(p, photo);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(lcd, x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  // glass: a soft shade under the top edge and a faint sheen
  let g = ctx.createLinearGradient(0, y0, 0, y0 + (y1 - y0) * 0.10);
  g.addColorStop(0, "rgba(0,0,0,.20)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, (y1 - y0) * 0.10 + 2);
  g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "rgba(255,255,255,.12)"); g.addColorStop(0.45, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
  ctx.drawImage(img, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
// the phone's screen on the card: tap it to add a photo, drag it to move the photo
export function screenBox(p: CardPhone) {
  const { s, bx, by, top } = placement(p), [x0, y0, x1, y1] = p.screen;
  return { l: CX + (x0 - bx) * s, t: top + (y0 - by) * s, r: CX + (x1 - bx) * s, b: top + (y1 - by) * s };
}
