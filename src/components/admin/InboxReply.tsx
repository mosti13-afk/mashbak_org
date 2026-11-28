"use client";

import { Send } from "lucide-react";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { Notice } from "@/components/ui";
import type { AdminDict } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { replyAction, type ReplyState } from "@/server/actions/wa-inbox";

type L = AdminDict["notifications"]["inbox"];

/** The reply box of one conversation (PLAN D83). Closed with a note after 24 hours (WhatsApp's rule). */
export function InboxReply({ locale, phone, open, L }: { locale: Locale; phone: string; open: boolean; L: L }) {
  const [state, action] = useActionState(replyAction, {} satisfies ReplyState);
  if (!open) return <p className="rounded-[14px] bg-sky px-4 py-3 text-sm leading-6 text-ink-2" data-testid="inbox-window">{L.window}</p>;
  return (
    <form key={state.n ?? 0} action={action} className="space-y-2" data-testid="inbox-reply">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="phone" value={phone} />
      {state.result === "failed" && <Notice tone="red">{L.failed}</Notice>}
      {state.result === "window" && <Notice tone="amber">{L.window}</Notice>}
      {state.result === "simulated" && <Notice tone="amber">{L.simulated}</Notice>}
      {state.result === "invalid" && <Notice tone="red">{L.invalid}</Notice>}
      <div className="flex items-end gap-2">
        <textarea name="text" required maxLength={4096} rows={2} defaultValue={state.text ?? ""} aria-label={L.reply} placeholder={L.reply}
          className="min-h-12 flex-1 resize-y rounded-[14px] border border-line bg-white px-3 py-2 text-[15px] leading-6" data-testid="inbox-text" />
        <SendButton label={L.send} />
      </div>
    </form>
  );
}

function SendButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-primary h-12 shrink-0 gap-1.5 px-4" data-testid="inbox-send">
      <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden />{label}
    </button>
  );
}

/** Reloads the page data every 20 seconds while the tab is visible, so new messages appear without a click. */
export function InboxRefresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 20_000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
