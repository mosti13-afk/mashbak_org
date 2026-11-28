"use client";

import { Check, Copy, Save, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DRAFT_STORE, type Draft } from "@/lib/drafts";
import { saveAbout } from "@/server/actions/profile";

export interface DraftCopy {
  send: string; sendHint: string; copy: string; copied: string;
  aboutSave: string; aboutHint: string; aboutSaved: string; aboutEdit: string; aboutFailed: string; aboutCopy: string;
}

/** Under a Mashbakni answer: one row per drafted message. "Send to <name>" keeps the text in this tab's session
    storage and opens that member's page, where the chat request opens with it filled in; nothing is sent until the
    member presses Send there. "Copy" is always offered. A suggested About me (PLAN D95) gets "Save to my profile"
    instead: it replaces the About me on the member's own profile when they press it, and only then. */
export function DraftActions({ drafts, locale, copy }: { drafts: Draft[]; locale: string; copy: DraftCopy }) {
  const router = useRouter();
  const [copied, setCopied] = useState<number | null>(null);
  const [about, setAbout] = useState<Record<number, "saved" | "failed">>({});
  const [saving, startSaving] = useTransition();
  if (!drafts.length) return null;
  const send = (d: Draft) => {
    if (!d.to) return;
    try { sessionStorage.setItem(DRAFT_STORE, JSON.stringify({ to: d.to.id, text: d.text })); } catch { /* storage unavailable: the page opens without the text */ }
    router.push(`/${locale}/app/members/${d.to.id}?draft=1`);
  };
  const copyText = async (d: Draft, i: number) => {
    try { await navigator.clipboard.writeText(d.text); setCopied(i); setTimeout(() => setCopied(null), 2000); } catch { /* clipboard unavailable */ }
  };
  const save = (d: Draft, i: number) => startSaving(async () => {
    const r = await saveAbout(d.text, locale).catch(() => ({ ok: false }));
    setAbout((s) => ({ ...s, [i]: r.ok ? "saved" : "failed" }));
  });
  return (
    <div className="mt-2 space-y-2" data-testid="draft-actions">
      {drafts.map((d, i) => (
        <div key={i}>
          <div className="flex flex-wrap items-center gap-2">
            {d.kind === "about" && about[i] !== "saved" && (
              <button type="button" onClick={() => save(d, i)} disabled={saving} data-testid="about-save" className="btn btn-sm btn-primary h-11">
                <Save className="h-4 w-4" aria-hidden />{copy.aboutSave}
              </button>
            )}
            {d.kind === "about" && about[i] === "saved" && (
              <>
                <span role="status" data-testid="about-saved" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-mint-soft px-3 text-[14px] font-bold text-navy-ink"><Check className="h-4 w-4" aria-hidden />{copy.aboutSaved}</span>
                <Link href={`/${locale}/app/profile/edit/about`} className="btn btn-sm btn-outline h-11">{copy.aboutEdit}</Link>
              </>
            )}
            {d.kind !== "about" && d.to && (
              <button type="button" onClick={() => send(d)} title={copy.sendHint.replaceAll("{name}", d.to.name)} data-testid="draft-send"
                className="btn btn-sm btn-primary h-11"><Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden />{copy.send.replace("{name}", d.to.name)}</button>
            )}
            <button type="button" onClick={() => copyText(d, i)} data-testid="draft-copy" className="btn btn-sm btn-outline h-11" aria-live="polite">
              {copied === i ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}{copied === i ? copy.copied : d.kind === "about" ? copy.aboutCopy : copy.copy}
            </button>
          </div>
          {d.kind === "about" && about[i] !== "saved" && <p className="mt-1.5 text-[12px] leading-5 text-ink-2" data-testid="about-hint">{copy.aboutHint}</p>}
          {d.kind === "about" && about[i] === "failed" && <p role="alert" className="mt-1 text-[14px] text-danger-deep">{copy.aboutFailed}</p>}
        </div>
      ))}
    </div>
  );
}
