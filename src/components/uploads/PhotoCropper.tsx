"use client";

import { ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

// Crop before upload (Mostafa, 12 Nov 2026): the member moves and zooms the photo inside a round frame and saves
// exactly what the frame shows. Nothing is added to the server: the cropped square is drawn on a canvas in the browser
// (768 x 768 JPEG) and goes through the same upload route, which still resizes to 512 and strips the location data.
// Drag with a finger or the mouse, pinch or use the slider (or the wheel, or + and -) to zoom, arrow keys to move.
// A file the browser cannot show (some phone formats) is uploaded as it is, as before.

export interface CropLabels { title: string; hint: string; zoom: string; save: string; cancel: string }

const OUT = 768;
const MAX_ZOOM = 4;

export function PhotoCropper({ file, labels, onCancel, onDone }: { file: File; labels: CropLabels; onCancel: () => void; onDone: (f: File) => void }) {
  const [url] = useState(() => URL.createObjectURL(file));
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState(280);
  const [zoom, setZoom] = useState(1);
  // null until the member moves the photo: it starts centred, whatever the size of the frame
  const [moved, setMoved] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; zoom: number } | null>(null);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onCancel]);
  useLayoutEffect(() => {
    const measure = () => { if (frame.current) setView(frame.current.clientWidth); };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const scaleOf = useCallback((z: number) => (nat ? (view / Math.min(nat.w, nat.h)) * z : 1), [nat, view]);
  const clamp = useCallback((p: { x: number; y: number }, z: number) => {
    if (!nat) return p;
    const s = scaleOf(z);
    return { x: Math.min(0, Math.max(view - nat.w * s, p.x)), y: Math.min(0, Math.max(view - nat.h * s, p.y)) };
  }, [nat, view, scaleOf]);

  const centre = nat ? { x: (view - nat.w * scaleOf(zoom)) / 2, y: (view - nat.h * scaleOf(zoom)) / 2 } : { x: 0, y: 0 };
  const pos = clamp(moved ?? centre, zoom);
  const setPos = (f: (p: { x: number; y: number }) => { x: number; y: number }) => setMoved(f(pos));

  /** Zoom around the middle of the frame, so what is in the centre stays there. */
  const zoomTo = useCallback((z: number) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, z));
    const a = scaleOf(zoom), b = scaleOf(next), c = view / 2;
    setMoved(clamp({ x: c - ((c - pos.x) / a) * b, y: c - ((c - pos.y) / a) * b }, next));
    setZoom(next);
  }, [zoom, view, scaleOf, clamp, pos.x, pos.y]);

  const save = () => {
    const el = img.current;
    if (!el || !nat) return;
    setBusy(true);
    const s = scaleOf(zoom);
    const canvas = document.createElement("canvas");
    canvas.width = OUT; canvas.height = OUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return onDone(file);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, OUT, OUT);
    ctx.drawImage(el, -pos.x / s, -pos.y / s, view / s, view / s, 0, 0, OUT, OUT);
    canvas.toBlob((b) => onDone(b ? new File([b], "photo.jpg", { type: "image/jpeg" }) : file), "image/jpeg", 0.9);
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center bg-navy-deep/70 sm:items-center sm:p-6" data-testid="photo-cropper">
      <div role="dialog" aria-modal="true" aria-labelledby="crop-title" className="w-full max-w-sm rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6">
        <h2 id="crop-title" className="text-[18px] font-bold text-navy-ink">{labels.title}</h2>
        <p className="mt-1 text-[14px] leading-6 text-ink-2">{labels.hint}</p>
        <div
          ref={frame} tabIndex={0} role="img" aria-label={labels.title} data-testid="crop-frame"
          className="relative mx-auto mt-4 aspect-square w-full max-w-[300px] cursor-grab touch-none select-none overflow-hidden rounded-[20px] bg-sky outline-none focus-visible:ring-2 focus-visible:ring-navy active:cursor-grabbing"
          onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
          onPointerMove={(e) => {
            const prev = pointers.current.get(e.pointerId);
            if (!prev) return;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const pts = [...pointers.current.values()];
            if (pts.length >= 2) {
              const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
              if (!pinch.current) pinch.current = { d, zoom };
              else zoomTo(pinch.current.zoom * (d / pinch.current.d));
            } else setPos((p) => clamp({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }, zoom));
          }}
          onPointerUp={(e) => { pointers.current.delete(e.pointerId); pinch.current = null; }}
          onPointerCancel={(e) => { pointers.current.delete(e.pointerId); pinch.current = null; }}
          onWheel={(e) => zoomTo(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
          onKeyDown={(e) => {
            const step = 12;
            const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
            if (d) { e.preventDefault(); setPos((p) => clamp({ x: p.x - d[0], y: p.y - d[1] }, zoom)); }
            else if (e.key === "+" || e.key === "=") zoomTo(zoom * 1.1);
            else if (e.key === "-") zoomTo(zoom / 1.1);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={img} src={url} alt="" draggable={false} dir="ltr"
            onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onError={() => onDone(file)}
            className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
            style={nat ? { width: nat.w, height: nat.h, transform: `translate(${pos.x}px, ${pos.y}px) scale(${scaleOf(zoom)})` } : { opacity: 0 }}
          />
          {/* The round frame: what is inside the circle is the profile photo */}
          <span className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(11,31,51,0.55)] ring-2 ring-white" aria-hidden />
        </div>
        <label className="mt-4 flex items-center gap-3" dir="ltr">
          <ZoomOut className="h-5 w-5 shrink-0 text-ink-2" aria-hidden />
          <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} onChange={(e) => zoomTo(Number(e.target.value))} aria-label={labels.zoom} className="h-11 w-full accent-navy" data-testid="crop-zoom" />
          <ZoomIn className="h-5 w-5 shrink-0 text-ink-2" aria-hidden />
        </label>
        <div className="mt-4 flex items-center justify-between gap-3 pb-[env(safe-area-inset-bottom)]">
          <button type="button" onClick={onCancel} className="btn btn-ghost btn-lg" disabled={busy}>{labels.cancel}</button>
          <button type="button" onClick={save} className="btn btn-primary btn-lg min-w-32" disabled={busy || !nat} data-testid="crop-save">{labels.save}</button>
        </div>
      </div>
    </div>
  );
}
