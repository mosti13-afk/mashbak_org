"use client";

import { ImagePlus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type JSX } from "react";

/**
 * The photo of a new event, chosen before the event is saved (Mostafa, 12 Nov 2026: "upload a photo, not a link").
 * The file travels with the form: the browser first scales it to at most 1600 px wide (JPEG), so it stays far below the
 * size a form may carry, and saveEvent stores it like the cover upload does. An event that already exists keeps using
 * EventCoverUpload, which uploads at once.
 */
export function NewEventPhoto({ labels }: { labels: { title: string; upload: string; hint: string; remove: string } }): JSX.Element {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  // The form's reset (React, after a save the server refused) empties the file field: the preview must not stay and
  // make a form without a photo look complete (review of D96)
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const drop = () => setPreview(null);
    form.addEventListener("reset", drop);
    return () => form.removeEventListener("reset", drop);
  }, []);

  async function shrink(file: File): Promise<File> {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      const scale = Math.min(1, 1600 / bmp.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      for (const q of [0.85, 0.7, 0.55]) {
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
        if (blob && blob.size <= 800_000) return new File([blob], "event.jpg", { type: "image/jpeg" });
      }
    } catch { /* a format the browser cannot read: send the file as chosen */ }
    return file;
  }

  return (
    <div className="min-w-0 space-y-2" data-testid="new-event-photo">
      <p className="label">{labels.title}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {preview ? <img src={preview} alt="" className="max-h-72 w-auto max-w-full rounded-[20px] border border-line object-contain sm:max-w-md" /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={id} className="btn btn-outline btn-sm min-h-11 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navy">
          <ImagePlus className="h-4 w-4" aria-hidden /><span>{labels.upload}</span>
          <input ref={input} id={id} name="cover" type="file" accept="image/*" className="sr-only" aria-describedby={`${id}-hint`} data-testid="new-cover-input"
            onChange={async (e) => {
              const el = e.currentTarget;
              const f = el.files?.[0];
              if (!f) return setPreview(null);
              const small = await shrink(f);
              if (small !== f) {
                const dt = new DataTransfer();
                dt.items.add(small);
                el.files = dt.files;
              }
              setPreview(URL.createObjectURL(small));
            }} />
        </label>
        {preview && (
          <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => { if (input.current) input.current.value = ""; setPreview(null); }}>
            <X className="h-4 w-4" aria-hidden />{labels.remove}
          </button>
        )}
        <span id={`${id}-hint`} className="text-sm text-ink-2">{labels.hint}</span>
      </div>
    </div>
  );
}
