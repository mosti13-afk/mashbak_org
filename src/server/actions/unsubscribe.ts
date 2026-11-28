"use server";

import { redirect } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { applyUnsubscribe, readUnsubscribeToken } from "@/server/notify/unsubscribe";

// Unsubscribe confirmation (docs/plans/M4.md decision 13). No session: the signed token is the authority, as for the
// one-click endpoint. confirmUnsubscribe: /<l>/unsubscribe?t=&done=1, or ?t=&error=1 when the token or the write fails.

export async function confirmUnsubscribe(f: FormData): Promise<void> {
  const raw = String(f.get("locale") ?? "");
  const locale = isLocale(raw) ? raw : "ar";
  const token = String(f.get("t") ?? "").slice(0, 200);
  const parsed = readUnsubscribeToken(token);
  let ok = false;
  if (parsed) {
    try {
      ok = await applyUnsubscribe(parsed.memberId, parsed.category);
    } catch (e) {
      console.error(JSON.stringify({ severity: "ERROR", message: "unsubscribe failed", error: e instanceof Error ? e.message : String(e) }));
    }
  }
  redirect(`/${locale}/unsubscribe?t=${encodeURIComponent(token)}&${ok ? "done" : "error"}=1`);
}
