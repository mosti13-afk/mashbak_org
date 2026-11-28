import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Locale } from "@/i18n/config";
import { mapProfile } from "@/lib/data/pg/map";
import { readSessionClaims } from "@/server/auth/session";
import { loginPath, PATH_HEADER } from "@/server/actions/back";
import { withService } from "@/server/db";
import type { Profile } from "./types";

/** The signed-in member, or null. Rejects revoked sessions and suspended members. Cached per request. */
export const getViewer = cache(async (): Promise<Profile | null> => {
  const claims = await readSessionClaims();
  if (!claims) return null;
  const row = await withService(async (c) =>
    (await c.query("select p.*, u.session_version from users u join profiles p on p.id = u.id where u.id = $1", [claims.sub])).rows[0],
  );
  if (!row || row.session_version !== claims.sv || row.status === "suspended") return null;
  return mapProfile(row);
});

/** The page being requested, set by the proxy for /app and /admin (validated again by loginPath). */
async function requestedPath(): Promise<string | null> {
  try {
    return (await headers()).get(PATH_HEADER);
  } catch {
    return null;
  }
}

/** R23: an anonymous visitor goes to sign-in with `?next=` (same-origin /<locale>/app or /admin path only), so a scanned
 * check-in QR comes back to its code after sign-in. */
/** A form sent through a server action (Next sets the Next-Action header on those posts). */
async function isServerAction(): Promise<boolean> {
  try {
    return (await headers()).has("next-action");
  } catch {
    return false;
  }
}

export async function requireMember(locale: Locale): Promise<Profile> {
  const v = await getViewer();
  // A form sent after the session ended (A11Y-12, review 16 Nov 2026): the proxy lets the action through, and the redirect
  // here is a real navigation to sign-in that says why (?expired=1) and comes back to the same page.
  if (!v) redirect(loginPath(locale, await requestedPath(), (await isServerAction()) ? "expired=1" : ""));
  if (v.status !== "active" && v.role !== "admin") redirect(`/${locale}/login?pending=1`);
  return v;
}

export async function requireAdmin(locale: Locale): Promise<Profile> {
  const v = await requireMember(locale);
  if (v.role !== "admin") redirect(`/${locale}/app`);
  return v;
}
