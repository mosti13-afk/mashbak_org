// The phone photo's geometry, the key tones and the LCD screen of /how-many-clicks, shared by the page (KeypadGame)
// and the share image and video (keypadShare). Browser only: it draws on canvases.

export const IMG_W = 780, IMG_H = 1610;
/** Key boxes in the 780 x 1610 photo: left, top, right, bottom. */
export const BOXES: Record<string, [number, number, number, number]> = {
  "1": [137, 1027, 256, 1090], "2": [326, 1059, 455, 1119], "3": [524, 1027, 644, 1098], "4": [144, 1138, 263, 1206],
  "5": [326, 1170, 454, 1228], "6": [517, 1138, 637, 1209], "7": [151, 1249, 270, 1317], "8": [326, 1281, 454, 1333],
  "9": [510, 1249, 630, 1318], "*": [159, 1360, 275, 1421], "0": [326, 1392, 454, 1443], "#": [503, 1360, 622, 1425],
};
/** The screen's place in the photo: left, top, width, height. */
export const SCREEN: [number, number, number, number] = [181, 445, 435, 300];
export const DTMF: Record<string, [number, number]> = {
  "1": [697, 1209], "2": [697, 1336], "3": [697, 1477], "4": [770, 1209], "5": [770, 1336], "6": [770, 1477],
  "7": [852, 1209], "8": [852, 1336], "9": [852, 1477], "*": [941, 1209], "0": [941, 1336], "#": [941, 1477],
};
/** Screen grid in LCD squares. */
export const GW = 87, GH = 60;
export const FACE = '"Keypad Heavy", "Ooredoo", Tahoma, sans-serif';

/** Plays one key's two DTMF tones at time `at` (AudioContext seconds) into each of `outs`. */
export function tone(a: AudioContext, key: string, at: number, outs: AudioNode[]) {
  const gain = a.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(0.25, at + 0.005); // phone speakers are small: louder than on the campaign page
  gain.gain.linearRampToValueAtTime(0.0001, at + 0.1);
  for (const o of outs) gain.connect(o);
  for (const f of DTMF[key] ?? []) {
    const o = a.createOscillator();
    o.frequency.value = f;
    o.connect(gain);
    o.start(at);
    o.stop(at + 0.11);
  }
}

/**
 * Draws the phone screen: the press count, four signal bars and a divider on top, the word below with the cursor,
 * drawn small on `grid` (GW x GH) and enlarged into LCD squares of `cell` pixels at (x, y) on `out`.
 * The count, the word and the divider share the right edge.
 */
export function drawLcd(grid: HTMLCanvasElement, out: CanvasRenderingContext2D, x: number, y: number, cell: number, word: string, countLabel: string, cursorOn: boolean) {
  const g = grid.getContext("2d", { willReadFrequently: true });
  if (!g) return;
  g.clearRect(0, 0, GW, GH);
  g.fillStyle = "#000";
  g.textBaseline = "alphabetic";
  g.direction = "rtl";
  g.textAlign = "right";
  g.font = `12px ${FACE}`;
  g.fillText(countLabel, GW - 3, 12);
  for (let i = 0; i < 4; i++) { const h = 3 + 2 * i; g.fillRect(3 + i * 4, 12 - h, 3, h + 1); } // four signal bars
  g.fillRect(3, 16, GW - 6, 1);
  // The whole name always shows (Mustafa, 22 Dec 2026: the last letters went missing from long names): one line
  // while it fits at a readable size, then two lines split between words, and only past that the end kept in view.
  const room = GW - 11;
  const fits = (t: string, size: number) => { g.font = `${size}px ${FACE}`; return g.measureText(t).width <= room; };
  const text = word.trimStart();
  let rows = [text], size = 18;
  while (size > 13 && !fits(text, size)) size--;
  if (!fits(text, size)) {
    const words = text.split(" ");
    let best: [string, string] = [text.slice(0, Math.ceil(text.length / 2)), text.slice(Math.ceil(text.length / 2))];
    if (words.length > 1) { // the split between words that leaves the longer line shortest
      let width = Infinity;
      for (let i = 1; i < words.length; i++) {
        const pair: [string, string] = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
        g.font = `14px ${FACE}`;
        const w = Math.max(g.measureText(pair[0]).width, g.measureText(pair[1]).width);
        if (w < width) { width = w; best = pair; }
      }
    }
    rows = best;
    size = 15;
    while (size > 10 && !(fits(rows[0], size) && fits(rows[1], size))) size--;
    g.font = `${size}px ${FACE}`;
    for (let i = 0; i < 2; i++) while (rows[i].length > 1 && g.measureText(rows[i]).width > room) rows[i] = rows[i].slice(1);
  }
  g.font = `${size}px ${FACE}`;
  const base = rows.length > 1 ? 53 : 40; // the last line's baseline, shared with the cursor
  if (rows.length > 1) g.fillText(rows[0], GW - 3, base - Math.round(size * 1.25));
  const last = rows.at(-1) ?? "";
  if (last) g.fillText(last, GW - 3, base);
  if (cursorOn) { // the cursor stands on the text line, as tall as the letters
    const w = last ? g.measureText(last).width : 0, h = Math.round(size * 0.72);
    g.fillRect(Math.max(3, Math.round(last ? GW - 6 - w : GW - 5)), base - h, 2, h + 2);
  }
  const px = g.getImageData(0, 0, GW, GH).data;
  out.fillStyle = "rgba(34, 46, 38, 0.88)";
  const dot = Math.max(1, cell * 0.8);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (px[(j * GW + i) * 4 + 3] > 110) out.fillRect(x + i * cell, y + j * cell, dot, dot);
}

export function newGrid(): HTMLCanvasElement {
  return Object.assign(document.createElement("canvas"), { width: GW, height: GH });
}
