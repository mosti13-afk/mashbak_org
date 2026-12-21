import { H, W, level, type Snake } from "@/lib/snake";
import { FACE, GH, GW } from "./oldPhone";

// The Snake screen on the old phone's LCD grid (87 x 60): the header (score, level bars, people collected), the
// field's frame, walls, the snake, the person and the bonus, and a message box. Shared by the game and the admin replay.

/** The field on the LCD grid: a frame, then 4 x 4 squares per cell (the snake 3 wide, with a groove between segments). */
const FX = 3, FY = 18, CS = 4;
/** The alpha above which a grid square lights on the LCD (as in paintLcd). */
const INK = 110;
let scratch: HTMLCanvasElement | undefined;
const PERSON = [[1, 0], [0, 1], [1, 1], [2, 1], [0, 2], [2, 2]]; // a head, arms and legs: each one is a new contact
const BONUS = [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]]; // three signal bars
const WALL = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]]; // a hollow block

export function drawScreen(g: CanvasRenderingContext2D, s: Snake, o: { msg: string | null; big?: boolean; rtl: boolean; blink: boolean }) {
  g.clearRect(0, 0, GW, GH);
  g.fillStyle = "#000";
  g.textBaseline = "alphabetic";
  // Header: score on the right edge, the level as signal bars on the left, a small person and the count between.
  g.font = `12px ${FACE}`;
  g.direction = "ltr";
  g.textAlign = "right";
  g.fillText(String(s.score), GW - 3, 13);
  const bars = level(s.eaten);
  for (let i = 0; i < 4; i++) { const h = 3 + 2 * i; if (i < bars) g.fillRect(3 + i * 4, 13 - h, 3, h + 1); else g.fillRect(3 + i * 4, 13, 3, 1); }
  for (const [dx, dy] of PERSON) g.fillRect(24 + dx, 8 + dy * 2, 1, 2);
  g.textAlign = "left";
  g.font = `9px ${FACE}`;
  g.fillText(String(s.eaten), 29, 13);
  // The field's frame; a cell's last row and column are its groove, so the frame takes their place.
  const fw = W * CS + 1, fh = H * CS + 1;
  g.fillRect(FX - 1, FY - 1, fw, 1);
  g.fillRect(FX - 1, FY + fh - 2, fw, 1);
  g.fillRect(FX - 1, FY - 1, 1, fh);
  g.fillRect(FX + fw - 2, FY - 1, 1, fh);
  const cell = (c: number, shape?: number[][]) => {
    const x = FX + (c % W) * CS, y = FY + Math.floor(c / W) * CS;
    if (!shape) g.fillRect(x, y, CS - 1, CS - 1);
    else for (const [dx, dy] of shape) g.fillRect(x + dx, y + dy, 1, 1);
  };
  for (const w of s.walls) cell(w, WALL);
  s.body.forEach((c, i) => {
    cell(c);
    const n = s.body[i + 1]; // join a segment to the next one
    if (n === undefined) return;
    const m = Math.min(c, n), x = FX + (m % W) * CS, y = FY + Math.floor(m / W) * CS;
    if (Math.abs(c - n) === 1) g.fillRect(x + CS - 1, y, 1, CS - 1); else g.fillRect(x, y + CS - 1, CS - 1, 1);
  });
  if (s.food >= 0) cell(s.food, PERSON);
  if (s.bonus !== null && (s.bonusLeft > 8 || o.blink)) cell(s.bonus, BONUS);
  // A message box over the field when the game is not running.
  const msg = o.msg;
  if (msg) {
    g.direction = o.rtl ? "rtl" : "ltr";
    g.textAlign = "center";
    let size = o.big ? 16 : 12; // smaller type for a longer message, so it stays inside its box
    for (; size > 8; size--) { g.font = `${size}px ${FACE}`; if (g.measureText(msg).width <= W * CS - 14) break; }
    // Draw the words on a scratch grid first and keep only the squares that light up, then set exactly those
    // squares in the box with the same margin on every side (Mustafa: Arabic always aligned in its box).
    const t = (scratch ??= Object.assign(document.createElement("canvas"), { width: GW * 2, height: GH })).getContext("2d", { willReadFrequently: true });
    if (!t) return;
    t.clearRect(0, 0, GW * 2, GH);
    t.font = g.font;
    t.direction = g.direction;
    t.textAlign = "center";
    t.textBaseline = "alphabetic";
    t.fillStyle = "#000";
    t.fillText(msg, GW, 40);
    const d = t.getImageData(0, 0, GW * 2, GH).data;
    let x0 = GW * 2, x1 = -1, y0 = GH, y1 = -1;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW * 2; x++) if (d[(y * GW * 2 + x) * 4 + 3] > INK) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) return;
    const iw = x1 - x0 + 1, ih = y1 - y0 + 1, padX = o.big ? 6 : 5, padY = 3;
    let w = Math.max(iw + 2 * padX, ih + 2 * padY) + 2;
    if ((w - 2 - iw) % 2) w++; // the same margin left and right
    const bh = ih + 2 * padY + 2;
    const bx = Math.round(GW / 2 - w / 2), by = Math.round(FY + (H * CS) / 2 - bh / 2);
    g.clearRect(bx - 1, by - 1, w + 2, bh + 2);
    g.fillRect(bx, by, w, 1); g.fillRect(bx, by + bh - 1, w, 1); g.fillRect(bx, by, 1, bh); g.fillRect(bx + w - 1, by, 1, bh);
    const ox = bx + 1 + Math.floor((w - 2 - iw) / 2), oy = by + 1 + padY;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (d[(y * GW * 2 + x) * 4 + 3] > INK) g.fillRect(ox + x - x0, oy + y - y0, 1, 1);
  }
}
