"use client";

import { ImagePlus, LoaderCircle } from "lucide-react";
import { useId, useRef, type JSX } from "react";
import { useUpload } from "./useUpload";

/** Admin event cover upload (docs/plans/M3.md decision 9): the server keeps the photo whole (at most
 *  1600 px on its longer side, WebP) and sets events.cover_url. The preview shows it in its own proportions. */
export function EventCoverUpload(p: { eventId: string; current: string | null; labels: { upload: string; uploading: string; error: string; hint: string } }): JSX.Element {
  const { state, url, upload } = useUpload("/api/upload/event-cover");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const busy = state === "uploading";
  const src = url ?? p.current;
  return (
    <div className="min-w-0 space-y-2">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="max-h-72 w-auto max-w-full rounded-[20px] border border-line object-contain sm:max-w-md" />
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={id} aria-disabled={busy}
          className="btn btn-outline btn-sm min-h-11 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navy aria-disabled:pointer-events-none aria-disabled:opacity-60">
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
          <span>{busy ? p.labels.uploading : p.labels.upload}</span>
          <input ref={input} id={id} type="file" accept="image/*" className="sr-only" disabled={busy} aria-describedby={`${id}-hint`} data-testid="cover-input"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await upload(f, { event_id: p.eventId });
              if (input.current) input.current.value = "";
            }} />
        </label>
        <span id={`${id}-hint`} className="text-sm text-ink-2">{p.labels.hint}</span>
      </div>
      <p role="status" aria-live="polite" className="text-sm text-danger">{state === "error" ? p.labels.error : ""}</p>
    </div>
  );
}
