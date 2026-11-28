"use client";

import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { CountedTextarea } from "@/components/ui/CountedTextarea";
import { DRAFT_MAX, DRAFT_STORE } from "@/lib/drafts";

/** The chat request message. When the member arrives from "Send to <name>" in Mashbakni, the drafted text waits in
    session storage for this member: it fills the field once, is removed from storage, and stays editable. `initial`
    is a first sentence the page writes (an offer of help, review 16 Nov 2026 UX-05); a Mashbakni draft wins over it. */
export function ChatMessageField({ memberId, placeholder, draftNote, initial = "", autoFocus }: { memberId: string; placeholder: string; draftNote: string; initial?: string; autoFocus?: boolean }) {
  const [value, setValue] = useState(initial);
  const [drafted, setDrafted] = useState(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_STORE);
      if (!raw) return;
      const d: unknown = JSON.parse(raw);
      if (d && typeof d === "object" && (d as { to?: unknown }).to === memberId && typeof (d as { text?: unknown }).text === "string") {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage exists only in the browser
        setValue(((d as { text: string }).text).slice(0, DRAFT_MAX));
        setDrafted(true);
        sessionStorage.removeItem(DRAFT_STORE);
      }
    } catch { /* storage unavailable or not JSON */ }
  }, [memberId]);
  return (
    <>
      {drafted && <p className="mb-2 flex items-start gap-1.5 text-[14px] leading-5 text-green-deep" data-testid="draft-note"><Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{draftNote}</p>}
      <CountedTextarea name="message" required min={5} max={600} rows={drafted ? 7 : 5} placeholder={placeholder} dir="auto" value={value} onValue={setValue} autoFocus={autoFocus} />
    </>
  );
}
