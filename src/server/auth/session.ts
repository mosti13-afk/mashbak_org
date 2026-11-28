import "server-only";
import { cookies } from "next/headers";
import { withService } from "@/server/db";
import { SESSION_COOKIE, sessionCookieOptions, signSessionToken, verifySessionToken, type SessionClaims } from "./token";

/** Starts a session for an existing user (caller already checked the sign-in gate). */
export async function createSession(userId: string): Promise<void> {
  const sv = await withService(async (c) =>
    (await c.query<{ session_version: number }>("update users set last_sign_in_at = now() where id = $1 returning session_version", [userId])).rows[0]?.session_version,
  );
  if (sv === undefined) throw new Error("createSession: unknown user");
  (await cookies()).set(SESSION_COOKIE, await signSessionToken(userId, sv), sessionCookieOptions());
}

/**
 * Revokes a session by bumping session_version (getViewer then rejects every token signed with the old version,
 * on all devices). Only bumps when the version still matches, so a stale token cannot revoke a newer session.
 */
export async function revokeSession(userId: string, sv: number): Promise<void> {
  await withService((c) => c.query("update users set session_version = session_version + 1 where id = $1 and session_version = $2", [userId, sv]));
}

/** Signs out: revokes the token server side (a copied cookie stops working too) and deletes the cookie. */
export async function destroySession(): Promise<void> {
  const claims = await readSessionClaims();
  if (claims) await revokeSession(claims.sub, claims.sv);
  (await cookies()).delete(SESSION_COOKIE);
}

export async function readSessionClaims(): Promise<SessionClaims | null> {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  return t ? verifySessionToken(t) : null;
}
