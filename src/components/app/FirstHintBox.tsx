"use client";

import { Info, X } from "lucide-react";
import { useEffect, useState } from "react";
import { HINTS_COOKIE } from "@/lib/hints";
import { dismissHint } from "@/server/actions/hints";

const YEAR = 365 * 24 * 60 * 60;
// Until 16 Nov 2026 the choice lived in localStorage under this key; a hint closed then is moved to the cookie.
const OLD_KEY = (id: string) => `mbk-hint-${id}`;

function remember(id: string) {
  const now = (document.cookie.match(new RegExp(`(?:^|; )${HINTS_COOKIE}=([^;]*)`))?.[1] ?? "").split(",").filter(Boolean);
  if (!now.includes(id)) now.push(id);
  document.cookie = `${HINTS_COOKIE}=${now.join(",")}; Max-Age=${YEAR}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
}

export function FirstHintBox({ id, text, ok }: { id: string; text: string; ok: string }) {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(OLD_KEY(id)) === "1") {
        remember(id);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage exists only in the browser
        setClosed(true);
      }
    } catch { /* storage unavailable */ }
  }, [id]);
  if (closed) return null;
  return (
    <div role="note" data-testid={`hint-${id}`} className="mb-4 flex items-start gap-3 rounded-[20px] bg-mint-soft p-4 text-navy-ink">
      <Info className="mt-0.5 h-5 w-5 shrink-0 text-green-deep" aria-hidden />
      <p className="min-w-0 flex-1 text-[14px] leading-6">{text}</p>
      {/* A form, so a tap before the page is interactive still works (the server action sets the same cookie) */}
      <form action={dismissHint} className="contents">
        <input type="hidden" name="id" value={id} />
        <button type="submit" aria-label={ok} title={ok} className="-m-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-white/60"
          onClick={(e) => { e.preventDefault(); remember(id); setClosed(true); }}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </form>
    </div>
  );
}
