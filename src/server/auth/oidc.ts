import "server-only";
import { timingSafeEqual } from "node:crypto";
import { jwtVerify, type JWTVerifyGetKey } from "jose";

// Shared OpenID Connect ID token check for Google and LinkedIn (docs/plans/M2.md decisions 2 and 3).

export type Jwks = JWTVerifyGetKey;
export type VerifiedIdentity = { sub: string; email: string };

/** Constant-time string comparison (state and nonce values). */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

/**
 * RS256 only; issuer, audience, expiry (60 s tolerance), nonce and a verified email are all required.
 * Returns null on any failure (never throws), so callers map every problem to one "oauth" error.
 */
export async function verifyIdToken(
  token: string,
  o: { jwks: Jwks; issuer: string | string[]; audience: string; nonce: string; now?: Date; emailVerifiedString?: boolean },
): Promise<VerifiedIdentity | null> {
  if (!token || !o.audience || !o.nonce) return null;
  try {
    const { payload } = await jwtVerify(token, o.jwks, {
      algorithms: ["RS256"],
      issuer: o.issuer,
      audience: o.audience,
      clockTolerance: 60,
      requiredClaims: ["exp", "sub"],
      ...(o.now ? { currentDate: o.now } : {}),
    });
    const verified = payload.email_verified === true || (o.emailVerifiedString === true && payload.email_verified === "true");
    if (!verified) return null;
    if (typeof payload.nonce !== "string" || !safeEqual(payload.nonce, o.nonce)) return null;
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!payload.sub || !email || email.length > 254) return null;
    return { sub: payload.sub, email };
  } catch {
    return null;
  }
}
