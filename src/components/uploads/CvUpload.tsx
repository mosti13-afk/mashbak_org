"use client";

import { FileText, LoaderCircle, Upload } from "lucide-react";
import { useId, useRef, useState, type JSX } from "react";
import { useUpload } from "./useUpload";

/**
 * PDF CV upload (docs/plans/M3.md decision 9, Q25 B): at most 5 MB, visible only to the insiders a member asks and to
 * admins. "View" opens /api/cv/me, which redirects to a 5-minute signed link.
 */
export function CvUpload(p: {
  hasFile: boolean;
  labels: { title: string; hint: string; upload: string; replace: string; remove: string; view: string; uploading: string; error: string };
}): JSX.Element {
  const { state, upload, remove } = useUpload("/api/upload/cv");
  const [has, setHas] = useState(p.hasFile);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const busy = state === "uploading";
  const pick = has ? p.labels.replace : p.labels.upload;
  return (
    <div className="min-w-0 rounded-[20px] border border-line bg-white p-4">
      <div className="flex items-start gap-3">
        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-navy" aria-hidden />
        <div className="min-w-0">
          <p className="font-bold text-ink">{p.labels.title}</p>
          <p id={`${id}-hint`} className="text-sm text-ink-2">{p.labels.hint}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor={id} aria-disabled={busy}
          className="btn btn-outline btn-sm min-h-11 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navy aria-disabled:pointer-events-none aria-disabled:opacity-60">
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
          <span>{busy ? p.labels.uploading : pick}</span>
          <input ref={input} id={id} type="file" accept="application/pdf" className="sr-only" disabled={busy} aria-describedby={`${id}-hint`}
            data-testid="cv-input"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f && (await upload(f))) setHas(true);
              if (input.current) input.current.value = "";
            }} />
        </label>
        {has && (
          <>
            <a href="/api/cv/me" target="_blank" rel="noopener" className="btn btn-ghost btn-sm min-h-11">{p.labels.view}</a>
            <button type="button" className="btn btn-ghost btn-sm min-h-11 text-danger" disabled={busy}
              onClick={async () => { if (await remove()) setHas(false); }}>
              {p.labels.remove}
            </button>
          </>
        )}
      </div>
      <p role="status" aria-live="polite" className="mt-1 text-sm text-danger">{state === "error" ? p.labels.error : ""}</p>
    </div>
  );
}
