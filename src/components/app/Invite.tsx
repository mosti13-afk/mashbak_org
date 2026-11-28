"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

/** Invite a colleague (product review 11 Nov 2026): shares the application link through the phone's share sheet, or
    copies the invitation text with the link where sharing is not available. Nothing is sent by Mashbak itself. */
export function InviteRow({ url, text, title, sub, copied }: { url: string; text: string; title: string; sub: string; copied: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ text, url }); return; }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch { /* the member closed the share sheet */ }
  };
  return (
    <button type="button" onClick={share} data-testid="invite" className="row w-full text-start">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-mint-soft text-green-deep" aria-hidden>{done ? <Check className="h-[18px] w-[18px]" /> : <Share2 className="h-[18px] w-[18px]" />}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold text-ink">{title}</span>
        <span className="block text-[14px] leading-5 text-ink-2" aria-live="polite">{done ? copied : sub}</span>
      </span>
    </button>
  );
}
