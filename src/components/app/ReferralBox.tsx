"use client";

import clsx from "clsx";
import { ChevronDown, Loader2, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { Avatar } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { CountedTextarea } from "@/components/ui/CountedTextarea";
import { KeptForm } from "@/components/ui/KeptForm";
import assistant from "@/i18n/messages/assistant.json";

// Request a referral (A5, spec 7.5, decision 4), ported from H/06-source-code/src/components/app/ReferralBox.tsx.
// Changes: native radios per insider (data-insider-id), the CV choice of Q25 B (uploaded PDF, link, none), a message
// counter. M5 (decision 16): "Draft it with Mashbakni" needs a chosen insider and shows the draft in a card under the
// message box; the message changes only on "Use this draft" (the counter follows, the textarea is controlled). The
// draft copy comes from assistant.json pitch.* (imported here: the job page passes the same props as before).

export interface InsiderView { id: string; name: string; headline: string | null; avatar: string | null; signal: string; helped: string | null; tag?: string | null }
export interface ReferralCopy {
  choose: string; message: string; messagePh: string; showMore: string; send: string;
  cvTitle: string; cvFile: string; cvLink: string; cvNone: string; cvLinkLabel: string; cvHint: string;
}

export function ReferralBox({ action, locale, jobId, insiders, copy, cv, back, upload, restore = false }: {
  action: (f: FormData) => Promise<void>; locale: string; jobId: string; insiders: InsiderView[]; copy: ReferralCopy;
  cv: { hasFile: boolean; url: string | null }; back?: string;
  /** Shown when the member has no uploaded CV: where to upload one (the CV is a PDF in the profile, never a link; 12 Nov 2026). */
  upload?: { text: string; cta: string; href: string };
  /** The page came back with an error: put back the message, the insider and the CV choice (BUG-04). */
  restore?: boolean;
}) {
  const [picked, setPicked] = useState(insiders[0]?.id ?? "");
  const [all, setAll] = useState(false);
  const [choice, setChoice] = useState<"file" | "none">(cv.hasFile ? "file" : "none");
  const choices = [...(cv.hasFile ? (["file"] as const) : []), "none"] as const;
  const label = { file: copy.cvFile, none: copy.cvNone };
  const A = assistant[(locale in assistant ? locale : "ar") as keyof typeof assistant];
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<{ text: string; failed?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef<AbortController | null>(null);

  async function makeDraft() {
    if (!picked || busy) return;
    setBusy(true);
    setDraft(null);
    const ac = new AbortController();
    inFlight.current = ac;
    try {
      const r = await fetch("/api/mashbakni/pitch", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: ac.signal,
        body: JSON.stringify({ requestId: crypto.randomUUID(), locale, jobId, insiderId: picked }),
      });
      const j = r.ok ? ((await r.json()) as { text?: unknown }) : null;
      setDraft(typeof j?.text === "string" && j.text.trim() ? { text: j.text.trim().slice(0, 1500) } : { text: A.chat.error, failed: true });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setDraft({ text: A.chat.connection, failed: true });
    } finally {
      setBusy(false);
      inFlight.current = null;
    }
  }

  return (
    <KeptForm keep={`referral-${jobId}`} restore={restore} action={action} className="space-y-5" id="ask" data-testid="referral-box">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="job_id" value={jobId} />
      {back && <input type="hidden" name="back" value={back} />}
      <fieldset className="min-w-0">
        <legend className="mb-2 px-1 text-[14px] font-bold text-ink">{copy.choose}</legend>
        <div className="list">
          {insiders.map((i, n) => (
            <label key={i.id} data-insider-id={i.id} className={clsx("row w-full cursor-pointer", picked === i.id && "bg-mint-soft", !all && n >= 3 && "hidden")}>
              <Avatar src={i.avatar} name={i.name} size={44} />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5"><span className="row-title">{i.name}</span>{i.tag && <span className="badge badge-navy shrink-0 py-0">{i.tag}</span>}</span>
                {i.headline && <span className="row-sub block" dir="auto">{i.headline}</span>}
                <span className="block truncate text-[12px] text-green-deep">{i.signal}{i.helped ? ` · ${i.helped}` : ""}</span>
              </span>
              <input type="radio" name="insider_id" value={i.id} checked={picked === i.id} onChange={() => setPicked(i.id)} className="h-6 w-6 shrink-0 accent-navy" />
            </label>
          ))}
        </div>
        {insiders.length > 3 && !all && (
          <button type="button" onClick={() => setAll(true)} className="mt-2 flex min-h-11 items-center gap-1 px-1 text-[14px] text-navy">
            <ChevronDown className="h-4 w-4" />{copy.showMore} (<span dir="ltr">{insiders.length - 3}</span>)
          </button>
        )}
      </fieldset>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1">
          <label htmlFor="referral-message" className="text-[14px] font-bold text-ink">{copy.message}</label>
          <button type="button" onClick={makeDraft} disabled={busy || !picked} data-testid="referral-draft"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-mint-soft px-4 text-[14px] text-navy disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
            {busy ? A.pitch.drafting : A.pitch.draft}
          </button>
        </div>
        <CountedTextarea id="referral-message" name="message" required min={5} max={1500} rows={6} placeholder={copy.messagePh} dir="auto"
          value={message} onValue={setMessage} />
        {draft && (
          <div className="mt-3 rounded-[20px] bg-sky p-4 ring-1 ring-line" data-testid="referral-draft-card" aria-live="polite">
            <p className={clsx("whitespace-pre-wrap break-words text-[16px] leading-7", draft.failed ? "text-danger-deep" : "text-ink-2")} dir="auto" role={draft.failed ? "alert" : undefined}>{draft.text}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!draft.failed && (
                <button type="button" className="btn btn-primary btn-sm min-h-11" onClick={() => { setMessage(draft.text); setDraft(null); }}>{A.pitch.use}</button>
              )}
              <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={makeDraft} disabled={busy || !picked}>{A.pitch.again}</button>
            </div>
          </div>
        )}
      </div>

      <fieldset className="min-w-0">
        <legend className="mb-2 px-1 text-[14px] font-bold text-ink">{copy.cvTitle}</legend>
        <div className="flex flex-wrap gap-2">
          {choices.map((c) => (
            <label key={c} className={clsx("chip h-11 cursor-pointer px-4 text-[14px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy has-[:focus-visible]:ring-offset-2", choice === c && "chip-on")}>
              <input type="radio" name="cv" value={c} checked={choice === c} onChange={() => setChoice(c)} className="sr-only" />
              {label[c]}
            </label>
          ))}
        </div>
        {!cv.hasFile && upload && (
          <p className="mt-3 px-1 text-[14px] leading-6 text-ink-2" data-testid="cv-upload-first">
            {upload.text} <a href={upload.href} className="font-bold text-navy underline underline-offset-2">{upload.cta}</a>
          </p>
        )}
      </fieldset>

      <SubmitButton className="btn btn-primary btn-lg w-full">{copy.send}</SubmitButton>
    </KeptForm>
  );
}
