import { createHash } from "node:crypto";
import type { L10n } from "@/i18n/config";

// An event cancelled or moved (review 16 Nov 2026, BUG-05 and ADM-08). Pure: which notice an admin's save calls for,
// comparing the event before and after. Only a published event that has not started yet: a draft never had seats,
// and nobody needs a notice about an event that is over.

export interface EventSnapshot {
  id: string; status: string; starts_at: Date | string; location: L10n | null; is_online: boolean; online_url: string | null;
}
export type EventChange = "cancelled" | "changed";

const MINUTE = 60_000;
const place = (l: L10n | null | undefined) => ["ar", "en", "he"].map((k) => (l?.[k as keyof L10n] ?? "").trim()).join("\u0000");

/** Whether the start moved (by a minute or more, the form's precision) or the place changed. */
export function timeOrPlaceChanged(before: EventSnapshot, after: EventSnapshot): boolean {
  if (Math.abs(new Date(before.starts_at).getTime() - new Date(after.starts_at).getTime()) >= MINUTE) return true;
  if (before.is_online !== after.is_online) return true;
  return after.is_online ? (before.online_url ?? "") !== (after.online_url ?? "") : place(before.location) !== place(after.location);
}

/** The notice a save calls for, or null. */
export function eventChangeKind(before: EventSnapshot | null, after: EventSnapshot | null, now = new Date()): EventChange | null {
  if (!before || !after || before.status !== "published") return null;
  if (after.status === "cancelled") return new Date(before.starts_at).getTime() > now.getTime() ? "cancelled" : null;
  if (after.status !== "published" || new Date(after.starts_at).getTime() <= now.getTime()) return null;
  return timeOrPlaceChanged(before, after) ? "changed" : null;
}

/** The once key of one notice to one member: a second save of the same new time and place sends nothing again. */
export function changeOnceKey(kind: EventChange, e: EventSnapshot, memberId: string, window: string): string {
  // One notice per member per new time or place within a 10-minute window (window, from changeWindow): a double or
  // retried save sends once, and a later move back to an earlier time is told again (code review of PR #40).
  const h = createHash("sha256").update([new Date(e.starts_at).toISOString(), e.is_online ? "1" : "0", e.online_url ?? "", place(e.location), window].join("\u0001"))
    .digest("hex").slice(0, 16);
  return `ev:${kind}:${e.id}:${h}:${memberId}`;
}

/** The 10-minute window a change notice is deduplicated in (see changeOnceKey). Pure. */
export const changeWindow = (now: Date): string => String(Math.floor(now.getTime() / 600_000));
