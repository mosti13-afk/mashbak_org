"use client";

import { Copy, Film, Image as ImageIcon, MessageCircle, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { PagesDict } from "@/i18n/pages";
import { makeImage, shareText, shareUrl, videoType } from "./keypadShare";
import { makeStory } from "./keypadStory";

/*
 * "Share my result" on /how-many-clicks (Mustafa, 22 Dec 2026): the visitor's own name as a link that opens the page
 * with that name on the phone, as an image, or as a video with the key tones. Where the phone's share sheet takes
 * files it opens with the file; elsewhere the file downloads. A share sheet needs a fresh tap, so the image is made
 * as soon as the panel opens, and a video that took longer than the tap allows is shared on the next tap. The parent
 * keys this component by the name, so a new name starts with no files.
 */

type S = PagesDict["clicks"];

async function shareFile(file: File, text: string): Promise<"shared" | "downloaded" | "again"> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "shared";
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return "shared"; // closed the sheet: nothing to do
      if ((e as DOMException).name === "NotAllowedError") return "again"; // the tap is too old: share on the next one
      throw e;
    }
  }
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return "downloaded";
}

export function KeypadShare({ S, locale, name, audio }: { S: S; locale: Locale; name: string; audio: () => AudioContext | null }) {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [video, setVideo] = useState<File | null>(null);
  const [making, setMaking] = useState<number | null>(null); // video progress, 0 to 1
  const [note, setNote] = useState<string | null>(null);
  // Rendered only after the visitor typed (never on the server), so the browser can be asked directly.
  const canVideo = typeof window !== "undefined" && videoType() !== null;

  // The image is ready before the visitor taps it.
  useEffect(() => {
    if (!open || image) return;
    let live = true;
    makeImage(name, S, locale).then((f) => { if (live) setImage(f); }, () => {});
    return () => { live = false; };
  }, [open, image, name, S, locale]);

  const url = shareUrl(locale, name);
  const text = `${shareText(S, locale, name)} ${url}`;

  const run = async (job: () => Promise<unknown>) => {
    setNote(null);
    try { await job(); } catch { setNote(S.shareFailed); }
  };

  const onImage = () => run(async () => {
    let file = image;
    if (!file) { file = await makeImage(name, S, locale); setImage(file); }
    if ((await shareFile(file, text)) === "again") setNote(S.ready);
  });

  const onVideo = () => run(async () => {
    if (video) {
      if ((await shareFile(video, text)) === "again") setNote(S.ready);
      return;
    }
    const a = audio();
    if (!a || making !== null) return;
    setMaking(0);
    try {
      const type = videoType();
      if (!type) return;
      const file = await makeStory(name, S, locale, a, type, setMaking);
      setVideo(file);
      // "again": the tap is too old by now, so the same button shares the ready video on the next tap.
      if ((await shareFile(file, text)) === "again") setNote(S.ready);
    } finally {
      setMaking(null);
    }
  });

  const onCopy = () => run(async () => {
    await navigator.clipboard.writeText(url);
    setNote(S.copied);
  });

  return (
    <div className="flex flex-col gap-2" data-testid="keypad-share">
      {!open ? (
        <button type="button" className="btn btn-primary w-full md:w-auto md:self-start" onClick={() => setOpen(true)} data-testid="keypad-share-open">
          <Share2 className="h-4 w-4 shrink-0" aria-hidden />{S.share}
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:gap-2.5">
          <button type="button" className="btn btn-primary max-md:col-span-2" onClick={onImage} data-testid="keypad-share-image"><ImageIcon className="h-4 w-4 shrink-0" aria-hidden />{S.shareImage}</button>
          {canVideo && (
            <button type="button" className="btn btn-primary max-md:col-span-2" onClick={onVideo} disabled={making !== null} aria-busy={making !== null} data-testid="keypad-share-video">
              <Film className="h-4 w-4 shrink-0" aria-hidden />{making !== null ? `${S.making} ${Math.round(making * 100)}%` : S.shareVideo}
            </button>
          )}
          <a className="btn btn-outline max-md:gap-1.5 max-md:px-2" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" data-testid="keypad-share-whatsapp"><MessageCircle className="h-4 w-4 shrink-0 max-[380px]:hidden" aria-hidden />{S.shareWhatsapp}</a>
          <button type="button" className="btn btn-outline max-md:gap-1.5 max-md:px-2" onClick={onCopy} data-testid="keypad-share-copy"><Copy className="h-4 w-4 shrink-0 max-[380px]:hidden" aria-hidden />{S.shareCopy}</button>
        </div>
      )}
      <p className="m-0 min-h-6 text-[14px] text-ink-2" role="status">{note}</p>
    </div>
  );
}
