"use client";

import { useEffect, useRef, useState } from "react";
import { logoLetterSize } from "@/lib/logo-letter";

/** Company logo that quietly falls back to the first letter if the image fails to load. An image that failed before
    the page became interactive fires no error event, so the state is also read once after mount (15 Nov 2026: the
    partner companies on the member home showed the browser's broken-image mark). */
export function LogoImg({ src, letter, size }: { src: string; letter: string; size: number }) {
  const [ok, setOk] = useState(true);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setOk(false);
  }, []);
  if (!ok) return <span className="font-bold text-navy" style={{ fontSize: logoLetterSize(size) }}>{letter}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={img} src={src} alt="" onError={() => setOk(false)} className="object-contain" style={{ width: size * 0.62, height: size * 0.62 }} loading="lazy" />;
}
