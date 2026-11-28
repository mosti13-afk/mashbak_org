"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { AssistantDict } from "@/i18n/member";

// Profile writer (docs/plans/M5.md decision 16; spec A2, CL-14, flow 9), ported from H/06-source-code/src/components/app/
// ProfileWriter.tsx. Changes: copy from assistant.json writer.* (passed by ProfileForm); the form is reached through this
// component's own ref (its enclosing form's named elements), not document.querySelector; a fresh requestId per call
// (lesson a); a failure message instead of silence. The suggestion fills the headline and bio fields only on "Use this
// suggestion"; nothing is saved until the member presses Save.
// PLAN D95 (Mostafa, 22 Nov 2026: "improve the about me suggestion"): three short questions instead of one empty box
// (what the member does today, what sets them apart, what members should know). All optional; the answers go to the
// model with the question each one answers, next to the profile, the areas of expertise and the CV.

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export const WRITER_ANSWER_MAX = 300;
/** What each answer answers, in English for the model (the answers stay in the member's words). */
const ASKED = ["What I do today", "What sets me apart in my field", "What members should know about me"];
/** The three answers as the notes the writer reads; an empty answer adds no line. */
export const writerNotes = (answers: string[]) =>
  answers.map((a, i) => ({ a: a.replace(/\s+/g, " ").trim().slice(0, WRITER_ANSWER_MAX), q: ASKED[i] })).filter((x) => x.a && x.q).map((x) => `${x.q}: ${x.a}`).join("\n");

export function ProfileWriter({ locale, copy }: { locale: Locale; copy: AssistantDict["writer"] }) {
  const L = copy;
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<string[]>(["", "", ""]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [out, setOut] = useState<{ headline: string; bio: string } | null>(null);
  const field = (n: string) => {
    const el = root.current?.closest("form")?.elements.namedItem(n);
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ? (el as Field) : null;
  };

  async function run() {
    setBusy(true);
    setFailed(false);
    setOut(null);
    try {
      const r = await fetch("/api/mashbakni/profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: crypto.randomUUID(), locale, notes: writerNotes(answers),
          headline: (field("headline")?.value ?? "").slice(0, 120), company: (field("company")?.value ?? "").slice(0, 120),
          sector: (field("sector")?.value ?? "").slice(0, 80), years: /^\d{0,2}$/.test(field("years_experience")?.value ?? "") ? field("years_experience")?.value ?? "" : "",
        }),
      });
      const j = r.ok ? ((await r.json()) as { headline?: unknown; bio?: unknown }) : null;
      if (j && typeof j.headline === "string" && typeof j.bio === "string" && (j.headline || j.bio)) setOut({ headline: j.headline, bio: j.bio });
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  function use() {
    if (!out) return;
    const h = field("headline");
    const b = field("bio");
    if (h && out.headline) h.value = out.headline;
    // On the About part the headline field is hidden and not saved; the applied one goes through writer_headline
    const w = field("writer_headline");
    if (w && out.headline) w.value = out.headline;
    if (b && out.bio) b.value = out.bio;
    setOpen(false);
    setOut(null);
  }

  return (
    <div ref={root} data-testid="profile-writer">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="btn btn-secondary btn-sm min-h-11"><Sparkles className="h-4 w-4" aria-hidden />{L.open}</button>
      ) : (
        <div className="space-y-3 rounded-[20px] bg-sky p-4">
          <p className="text-[14px] leading-6 text-ink-2">{L.intro}</p>
          {L.q.map((q, i) => (
            <label key={q.l} className="block">
              <span className="label">{q.l}</span>
              {/* two lines, so the example is read whole on a phone */}
              <textarea value={answers[i] ?? ""} onChange={(e) => setAnswers((a) => a.map((x, k) => (k === i ? e.target.value : x)))} maxLength={WRITER_ANSWER_MAX} rows={2}
                placeholder={q.ph} className="textarea bg-white text-[16px]" dir="auto" data-testid={`writer-q${i + 1}`} />
            </label>
          ))}
          {!out && (
            <button type="button" onClick={run} disabled={busy} className="btn btn-primary btn-sm min-h-11">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}{L.go}
            </button>
          )}
          {failed && <p role="alert" className="text-[14px] text-danger-deep">{L.failed}</p>}
          {out && (
            <div className="space-y-3" aria-live="polite">
              <div className="rounded-xl bg-white p-3 ring-1 ring-line" data-testid="profile-writer-suggestion">
                <p className="text-[12px] font-bold text-mist">{L.headline}</p><p className="mt-1 break-words font-bold text-ink" dir="auto">{out.headline}</p>
                <p className="mt-3 text-[12px] font-bold text-mist">{L.bio}</p><p className="mt-1 break-words text-[16px] leading-7 text-ink-2" dir="auto">{out.bio}</p>
              </div>
              <p className="text-[12px] text-mist">{L.hint}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={use} className="btn btn-primary btn-sm min-h-11">{L.use}</button>
                <button type="button" onClick={run} disabled={busy} className="btn btn-ghost btn-sm min-h-11">{busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{L.again}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
