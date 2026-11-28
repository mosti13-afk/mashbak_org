import type { AdminDict } from "@/i18n/admin";

/** The ?error= codes saveEvent redirects with, as copy. */
export function eventError(code: string | undefined, A: AdminDict): string | null {
  if (!code) return null;
  return { before_start: A.events.errBeforeStart, after_start: A.events.errAfterStart, online: A.events.errOnline }[code] ?? A.ui.error;
}
