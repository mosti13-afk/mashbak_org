"use client";

import { Camera, LoaderCircle } from "lucide-react";
import { useId, useRef, useState, type JSX } from "react";
import { Avatar } from "@/components/ui";
import { PhotoCropper, type CropLabels } from "./PhotoCropper";
import { useUpload } from "./useUpload";

/**
 * Profile photo upload (docs/plans/M3.md decision 9, Q25 B). accept="image/*" lets phones offer the camera and the
 * library; the member crops the photo in the browser first (PhotoCropper, 12 Nov 2026; without `crop` labels the file
 * goes up as chosen); the server resizes to 512 x 512 and strips the location data. The whole control is one 44 px+ button.
 * With a photo and a `remove` label, a second button removes it and the default picture for the member's gender comes back.
 */
export function AvatarUpload(p: { current: string | null; name: string; gender?: string | null; labels: { change: string; remove?: string; uploading: string; error: string; crop?: CropLabels } }): JSX.Element {
  const { state, url, upload, remove } = useUpload("/api/upload/avatar");
  const [has, setHas] = useState(!!p.current);
  const [picked, setPicked] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const busy = state === "uploading";
  return (
    <div id="photo" className="flex min-w-0 scroll-mt-24 items-center gap-4" data-testid="avatar-upload">
      <Avatar src={has ? url ?? p.current : null} name={p.name} size={72} gender={p.gender} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} aria-disabled={busy}
            className="btn btn-outline btn-sm min-h-11 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navy aria-disabled:pointer-events-none aria-disabled:opacity-60">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Camera className="h-4 w-4" aria-hidden />}
            <span>{busy ? p.labels.uploading : p.labels.change}</span>
            <input ref={input} id={id} type="file" accept="image/*" className="sr-only" disabled={busy} data-testid="avatar-input"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (input.current) input.current.value = "";
                if (!f) return;
                if (p.labels.crop) setPicked(f);
                else if (await upload(f)) setHas(true);
              }} />
          </label>
          {has && p.labels.remove && (
            <button type="button" className="btn btn-ghost btn-sm min-h-11 text-danger" disabled={busy} data-testid="avatar-remove"
              onClick={async () => { if (await remove()) setHas(false); }}>
              {p.labels.remove}
            </button>
          )}
        </div>
        <p role="status" aria-live="polite" className="mt-1 text-sm text-danger">{state === "error" ? p.labels.error : ""}</p>
      </div>
      {picked && p.labels.crop && (
        <PhotoCropper file={picked} labels={p.labels.crop} onCancel={() => setPicked(null)}
          onDone={async (f) => { setPicked(null); if (await upload(f)) setHas(true); }} />
      )}
    </div>
  );
}
