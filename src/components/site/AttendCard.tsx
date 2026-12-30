"use client";

import clsx from "clsx";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Locale } from "@/i18n/config";
import type { PagesDict } from "@/i18n/pages";
import { CARD_FONTS, CARD_H, CARD_PHONES, CARD_W, FIRST_LABEL, drawCard, lcdSize, screenBox, type CardLayers, type CardPhone, type CardPhoto } from "@/lib/attendCard";

/**
 * The «رح أكون هناك» card on /attending: add a photo, pick the first phone you had, save or share a 9:16 story card.
 * The photo stays in the browser: nothing is uploaded. Saving and sharing need a photo. Share opens the device's own
 * sheet; where a browser cannot share pictures, the card is saved instead and the message says so. In-app browsers
 * (a link opened from an Instagram story) may ignore a download without telling the page, so the finished card is also
 * shown as a picture that a long press saves.
 */
const MEDIA = "/media/attending";
const FILENAME = "mashbak-2027-story.jpg";
const SHARE_TEXT = "رح أكون هناك. مؤتمر مشبك السنوي، الجمعة 15.1.27 في الناصرة. mashbak.org/attending";
const MAX_SIDE = 1600; // a working copy of the photo no larger than the card needs
const clamp = (v: number) => Math.max(-1, Math.min(1, v));

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("image"));
    im.src = src;
  });
}

/** A data address, not a blob one: the long press menu of in-app browsers saves these more reliably. */
function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(blob);
  });
}

type Finished = { blob: Blob; url: string; phone: CardPhone; photo: CardPhoto };

export function AttendCard({ S, locale }: { S: PagesDict["attending"]; locale: Locale }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const layers = useRef<CardLayers | null>(null);
  const images = useRef<Record<string, HTMLImageElement>>({});
  const drag = useRef<{ id: number; x: number; y: number; ox: number; oy: number } | null>(null);
  const wanted = useRef("nokia-3310");
  const loading = useRef<Promise<void> | null>(null); // the phone picked last
  const base = useRef<Promise<void> | null>(null); // the first files
  const busy = useRef(false);
  const [phone, setPhone] = useState<CardPhone>(() => CARD_PHONES.find((p) => p.id === "nokia-3310") ?? CARD_PHONES[0]);
  const [photo, setPhoto] = useState<CardPhoto | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false); // the first files: only a refresh helps, so the message stays
  const [pending, setPending] = useState<string | null>(null); // a tapped phone whose picture is on its way
  const [finished, setFinished] = useState<Finished | null>(null);
  const [message, setMessage] = useState("");
  const latest = useRef({ phone, photo });
  useEffect(() => { latest.current = { phone, photo }; }, [phone, photo]);

  useEffect(() => {
    let off = false;
    const fonts = Promise.all(CARD_FONTS.map((f, i) => document.fonts.load(f, i ? "Nokia 3310" : FIRST_LABEL))).catch(() => {});
    base.current = Promise.all([...["m_main", "m_acc", "strip", "phrase"].map((n) => loadImage(`${MEDIA}/${n}.png`)), loadImage(`${MEDIA}/phones/nokia-3310.webp`), fonts])
      .then((loaded) => {
        if (off) return;
        const [main, acc, strip, phrase, first] = loaded as HTMLImageElement[];
        layers.current = { main, acc, strip, phrase };
        images.current["nokia-3310"] = first;
        setReady(true);
      })
      .catch(() => { if (!off) setFailed(true); });
    return () => { off = true; };
  }, []);

  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx && layers.current && images.current[phone.id]) drawCard(ctx, phone, images.current[phone.id], layers.current, photo);
  }, [phone, photo]);

  useEffect(() => {
    if (!ready) return;
    const id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [ready, draw]);

  /** The tapped phone is marked at once; the card changes when its picture is here. */
  function choose(p: CardPhone) {
    wanted.current = p.id;
    setPending(p.id);
    setMessage("");
    loading.current = (async () => {
      try {
        const image = (images.current[p.id] ??= await loadImage(`${MEDIA}/phones/${p.id}.webp`));
        if (wanted.current !== p.id) return; // a later tap wins over a slower download
        images.current[p.id] = image;
        latest.current = { ...latest.current, phone: p };
        setPhone(p);
      } catch {
        if (wanted.current !== p.id) return;
        wanted.current = latest.current.phone.id;
        setMessage(S.phoneFailed);
      }
      setPending(null);
    })();
  }

  async function addPhoto(f: File | undefined) {
    if (!f) return;
    const url = URL.createObjectURL(f);
    try {
      const im = await loadImage(url);
      const k = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight));
      const copy = document.createElement("canvas");
      copy.width = Math.max(1, Math.round(im.naturalWidth * k));
      copy.height = Math.max(1, Math.round(im.naturalHeight * k));
      const c = copy.getContext("2d")!;
      c.imageSmoothingQuality = "high";
      c.drawImage(im, 0, 0, copy.width, copy.height);
      setPhoto({ image: copy, zoom: 1, ox: 0, oy: copy.height > copy.width ? 0.35 : 0 }); // a portrait shows its upper part, where the face is
      setMessage("");
    } catch {
      setMessage(S.photoFailed);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Moves the photo by a part of the display's width and height, never past the photo's edge. */
  function move(from: { ox: number; oy: number }, dx: number, dy: number) {
    setMessage("");
    setPhoto((ph) => {
      if (!ph) return ph;
      const { cols, rows } = lcdSize(phone);
      const s = Math.max(cols / ph.image.width, rows / ph.image.height) * ph.zoom;
      const w = ph.image.width * s, h = ph.image.height * s;
      return {
        ...ph,
        ox: w - cols > 0.5 ? clamp(from.ox + (dx * cols) / ((w - cols) / 2)) : 0,
        oy: h - rows > 0.5 ? clamp(from.oy + (dy * rows) / ((h - rows) / 2)) : 0,
      };
    });
  }
  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (!photo || drag.current) return; // a second finger does not take over the drag
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: photo.ox, oy: photo.oy };
  }
  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    move(d, (e.clientX - d.x) / r.width, (e.clientY - d.y) / r.height);
  }
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const step = ({ ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] } as Record<string, [number, number]>)[e.key];
    if (!step || !photo) return;
    e.preventDefault();
    move(photo, step[0], step[1]);
  }
  const endDrag = (e: PointerEvent<HTMLButtonElement>) => { if (drag.current?.id === e.pointerId) drag.current = null; };

  /** The finished card, or null after saying what is missing. */
  async function finish(): Promise<Finished | null> {
    if (failed) return null; // the message on screen says to refresh
    if (!photo) {
      setMessage(S.needPhoto);
      addButton.current?.focus({ preventScroll: true });
      addButton.current?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      return null;
    }
    // A phone tapped just before belongs on the card, so its picture is waited for
    const asked = wanted.current;
    await Promise.all([base.current, loading.current]);
    const now = latest.current;
    if (!layers.current || !now.photo || now.phone.id !== asked) return null; // a picture failed, and the message says so
    if (finished?.phone === now.phone && finished.photo === now.photo) return finished;
    try {
      drawCard(canvas.current!.getContext("2d")!, now.phone, images.current[now.phone.id], layers.current, now.photo);
      const blob = await new Promise<Blob | null>((res) => canvas.current!.toBlob(res, "image/jpeg", 0.93));
      if (!blob) throw new Error("card");
      const card = { blob, url: await dataUrl(blob), phone: now.phone, photo: now.photo };
      setFinished(card);
      return card;
    } catch {
      setMessage(S.cardFailed);
      return null;
    }
  }
  function download(blob: Blob) {
    const a = document.createElement("a"), url = URL.createObjectURL(blob);
    a.href = url;
    a.download = FILENAME;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  /** One save or share at a time: a second tap while the sheet is open does nothing. */
  async function run(job: (card: Finished) => Promise<string> | string) {
    if (busy.current) return;
    busy.current = true;
    try {
      const card = await finish();
      if (card) setMessage(await job(card));
    } finally {
      busy.current = false;
    }
  }
  const save = () => run((card) => { download(card.blob); return S.saved; });
  const share = () => run(async (card) => {
    const picture = new File([card.blob], FILENAME, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [picture] })) {
      try {
        await navigator.share({ files: [picture], text: SHARE_TEXT });
        return S.done;
      } catch (err) {
        const name = (err as Error)?.name;
        if (name === "AbortError" || name === "InvalidStateError") return ""; // closed the sheet, or one is already open
        if (name === "NotAllowedError") return S.shareAgain; // the tap is too old: the card is ready for the next one
      }
    }
    download(card.blob);
    return S.shareSaved;
  });

  const picked = pending ?? phone.id;
  const shown = finished?.phone === phone && finished.photo === photo ? finished : null;
  const b = screenBox(phone);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const ar = locale === "ar" && "pb-[3px]"; // Ooredoo sits low in a button
  return (
    <div className="grid gap-x-14 gap-y-4 md:grid-cols-[minmax(0,1fr)_340px] md:grid-rows-[auto_1fr]">
      <div>
        <h1 className="t-h1">{S.title}</h1>
        <p className="mt-2 text-[17px] leading-8 text-ink-2">{S.lead}</p>
      </div>

      <div className="mx-auto w-full max-w-[290px] md:sticky md:top-24 md:col-start-2 md:row-span-2 md:row-start-1 md:max-w-none md:self-start">
        <div className="relative overflow-hidden rounded-[18px] bg-white shadow-[0_14px_36px_rgba(10,71,109,.2)] ring-1 ring-navy/15" dir="ltr">
          <canvas ref={canvas} width={CARD_W} height={CARD_H} role="img" aria-label={S.cardAlt} className="block h-auto w-full" data-testid="attend-canvas" data-ready={ready || undefined} />
          <button type="button" data-testid="attend-screen" aria-label={photo ? S.movePhoto : S.addPhoto}
            className={clsx("absolute flex touch-none items-end justify-center rounded-md", photo ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}
            style={{ left: pct(b.l, CARD_W), top: pct(b.t, CARD_H), width: pct(b.r - b.l, CARD_W), height: pct(b.b - b.t, CARD_H) }}
            onClick={() => { if (!photo) file.current?.click(); }}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={onKeyDown} />
        </div>
      </div>

      <div className="min-w-0">
        <section aria-labelledby="attend-photo">
          <h2 id="attend-photo" className="mb-3 text-[19px] font-extrabold text-navy">{S.photoTitle}</h2>
          <button ref={addButton} type="button" className={clsx("btn btn-primary", ar)} onClick={() => file.current?.click()} data-testid="attend-add">{photo ? S.changePhoto : S.addPhoto}</button>
          <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden data-testid="attend-file"
            onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} />
          {photo && (
            <label className="mt-4 flex max-w-[380px] items-center gap-3 text-[15px]">
              <span className="whitespace-nowrap">{S.zoom}</span>
              <input type="range" min={1} max={3} step={0.01} value={photo.zoom} className="h-11 min-w-0 flex-1 accent-navy"
                onChange={(e) => { const zoom = Number(e.target.value); setMessage(""); setPhoto((ph) => ph && { ...ph, zoom }); }} />
            </label>
          )}
          <p className="mt-3 max-w-[34em] text-[14px] leading-7 text-ink-2">{S.privacy}</p>
        </section>

        <section aria-labelledby="attend-phone" className="mt-6 border-t border-line pt-6">
          <h2 id="attend-phone" className="mb-3 text-[19px] font-extrabold text-navy">{S.phoneTitle}</h2>
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:-mx-5 sm:px-5 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:p-0">
            {CARD_PHONES.map((p) => (
              <li key={p.id} className="w-[84px] shrink-0 md:w-auto">
                <button type="button" aria-pressed={p.id === picked} onClick={() => choose(p)} data-testid={`attend-phone-${p.id}`}
                  className={clsx("flex w-full flex-col items-center gap-1 rounded-[14px] border-2 px-1 pb-1.5 pt-2 text-navy", p.id === picked ? "border-navy bg-white" : "border-transparent bg-mint-soft")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${MEDIA}/thumbs/${p.id}.webp`} alt="" loading="lazy" decoding="async" className="h-[92px] w-auto" />
                  <span dir="ltr" className="flex min-h-[2.5em] items-center text-center text-[12px] leading-tight">{p.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {shown && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown.url} alt={S.cardAlt} width={CARD_W} height={CARD_H} data-testid="attend-finished"
            className="mx-auto mt-6 h-auto w-full max-w-[220px] rounded-[14px] shadow-[0_8px_24px_rgba(10,71,109,.18)] ring-1 ring-navy/15 md:mx-0" />
        )}

        {/* On a phone the two buttons stay in reach at the bottom of the screen */}
        <div className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-line bg-white px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 sm:-mx-5 sm:px-5 md:static md:mx-0 md:px-0 md:pt-6">
          <div className="flex gap-2.5">
            <button type="button" aria-disabled={!photo} onClick={() => void save()} data-testid="attend-save" className={clsx("btn btn-primary btn-lg flex-1 md:flex-none", !photo && "opacity-60", ar)}>{S.save}</button>
            <button type="button" aria-disabled={!photo} onClick={() => void share()} data-testid="attend-share" className={clsx("btn btn-outline btn-lg flex-1 md:flex-none", !photo && "opacity-60", ar)}>{S.share}</button>
          </div>
          <p role="status" className="mt-2 text-[15px] leading-7 empty:hidden" data-testid="attend-message">{failed ? S.loadFailed : message}</p>
        </div>
      </div>
    </div>
  );
}
