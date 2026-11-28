import type { Locale } from "@/i18n/config";

// Shared redirect-target validation for server actions (`back` hidden fields), the session guards and the sign-in flow
// (`next`). Not a "use server" module: nothing here is callable from the client. Plain functions so the proxy can use
// them too.

export type Area = "app" | "admin";

/** Request header the proxy sets on /app and /admin requests: the path and query being requested. */
export const PATH_HEADER = "x-mashbak-path";

const BASE = "http://mashbak.invalid";
const FLAG_KEYS = ["saved", "deleted", "updated", "error", "promoted", "result", "name", "code", "sent", "reg", "accepted", "referred"] as const;

/**
 * A same-origin path inside `/<locale>/<area>` (one of `areas`), checked AFTER URL normalisation, so dot segments,
 * percent-encoded dots, backslashes and doubled slashes cannot turn it into another origin (`//evil.com`). Returns the
 * normalised path with its query and hash, or null.
 */
export function safeAreaPath(raw: unknown, locale: Locale, areas: readonly Area[]): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 1024) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  let u: URL;
  try {
    u = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (u.origin !== BASE) return null;
  const path = u.pathname;
  if (path.includes("//") || /%2f|%5c/i.test(path)) return null;
  const inside = areas.some((a) => path === `/${locale}/${a}` || path.startsWith(`/${locale}/${a}/`));
  return inside ? `${path}${u.search}${u.hash}` : null;
}

/** The `back` hidden field of a form when it is a safe path inside this locale's area, else the fallback. */
export function backPath(f: FormData, locale: Locale, area: Area, fallback: string): string {
  return safeAreaPath(f.get("back"), locale, [area]) ?? fallback;
}

/** Adds query flags to a (validated or literal) path, keeping its other query params and dropping old flags. */
export function withFlags(path: string, flags: Record<string, string>, hash = ""): string {
  const u = new URL(path, BASE);
  for (const k of FLAG_KEYS) u.searchParams.delete(k);
  for (const [k, v] of Object.entries(flags)) u.searchParams.set(k, v);
  return `${u.pathname}${u.search}${hash ? `#${hash}` : ""}`;
}

/** The `next` return path after sign-in: only the member or admin area of this locale. */
export function safeNext(raw: unknown, locale: Locale): string | null {
  return safeAreaPath(raw, locale, ["app", "admin"]);
}

/** `/<locale>/login`, with `?next=` when the path is a safe return target. */
export function loginPath(locale: Locale, next?: string | null, extra = ""): string {
  const n = next ? safeNext(next, locale) : null;
  const q = [extra, n ? `next=${encodeURIComponent(n)}` : ""].filter(Boolean).join("&");
  return `/${locale}/login${q ? `?${q}` : ""}`;
}
