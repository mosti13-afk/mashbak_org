"use client";

import { useEffect, useRef, useState } from "react";
import { FACE } from "./oldPhone";

/*
 * A line set in the old phone's pixel letters, as on the conference designs (Mustafa, 22 Dec 2026: "the font like the
 * one on the phone"): the words are drawn small in Ooredoo Heavy, every lit square is kept and enlarged into a solid
 * block. The canvas is trimmed to the ink, so its edge lines up with the text around it. The real words stay in the
 * page for screen readers and search; the drawing is hidden from them.
 */
export function PixelText({ text, size, cell, cellMd, color = "#0a476d", rtl = true, className }: {
  text: string;
  /** Font size on the small grid, in grid squares. */
  size: number;
  /** One grid square in CSS pixels, on phones and from 768 px on. */
  cell: number;
  cellMd?: number;
  color?: string;
  rtl?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [c, setC] = useState(cell);

  useEffect(() => {
    const mq = matchMedia("(min-width: 768px)");
    const pick = () => setC(mq.matches && cellMd ? cellMd : cell);
    pick();
    mq.addEventListener("change", pick);
    return () => mq.removeEventListener("change", pick);
  }, [cell, cellMd]);

  useEffect(() => {
    let gone = false;
    const draw = () => {
      const out = ref.current;
      if (gone || !out) return;
      const W = size * (text.length + 2), H = size * 2;
      const g = Object.assign(document.createElement("canvas"), { width: W, height: H }).getContext("2d", { willReadFrequently: true });
      if (!g) return;
      g.font = `${size}px ${FACE}`;
      g.direction = rtl ? "rtl" : "ltr";
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.fillStyle = "#000";
      g.fillText(text, W / 2, Math.round(size * 1.4));
      const d = g.getImageData(0, 0, W, H).data;
      let x0 = W, x1 = -1, y0 = H, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 110) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 < 0) return;
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      out.width = w;
      out.height = h;
      const o = out.getContext("2d");
      if (!o) return;
      o.clearRect(0, 0, w, h);
      o.fillStyle = color;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (d[(y * W + x) * 4 + 3] > 110) o.fillRect(x - x0, y - y0, 1, 1);
      setBox({ w, h });
    };
    (document.fonts ? document.fonts.load(`${size}px ${FACE}`) : Promise.resolve()).then(draw, draw);
    return () => { gone = true; };
  }, [text, size, color, rtl]);

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <canvas
        ref={ref}
        aria-hidden
        className="block max-w-full [image-rendering:pixelated]"
        style={box ? { width: box.w * c, height: "auto", aspectRatio: `${box.w} / ${box.h}` } : { width: 0, height: Math.round(size * 1.1 * c) }}
      />
    </span>
  );
}
