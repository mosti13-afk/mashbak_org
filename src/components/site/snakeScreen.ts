import { H, W, level, type Snake } from "@/lib/snake";
import { FACE, GH, GW } from "./oldPhone";

// The Snake screen on the old phone's LCD grid (87 x 60): the header (score, level bars, people collected), the
// field's frame, walls, the snake, the person and the bonus, and a message box. Shared by the game and the admin replay.

/** The field on the LCD grid: a frame, then 4 x 4 squares per cell (the snake 3 wide, with a groove between segments). */
const FX = 3, FY = 18, CS = 4;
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
    const w = Math.max(19, Math.ceil(g.measureText(msg).width) + 10);
    const bx = Math.round(GW / 2 - w / 2), by = FY + 10, bh = 19;
    g.clearRect(bx - 1, by - 1, w + 2, bh + 2);
    g.fillRect(bx, by, w, 1); g.fillRect(bx, by + bh - 1, w, 1); g.fillRect(bx, by, 1, bh); g.fillRect(bx + w - 1, by, 1, bh);
    const m = g.measureText(msg); // centre the ink itself (dots included), not the font's line box
    g.fillText(msg, GW / 2, by + Math.round((bh + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2));
  }
}
