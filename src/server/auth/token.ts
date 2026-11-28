import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "mb_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
export const SESSION_REFRESH_UNDER = 60 * 60 * 24 * 7;
export type SessionClaims = { sub: string; sv: number; iat: number; exp: number };

function key(secret = process.env.SESSION_SECRET): Uint8Array {
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set (at least 32 characters)");
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(sub: string, sv: number, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  return new SignJWT({ sv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + SESSION_MAX_AGE)
    .sign(key());
}

export async function verifySessionToken(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.sv !== "number" || !payload.iat || !payload.exp) return null;
    return { sub: payload.sub, sv: payload.sv, iat: payload.iat, exp: payload.exp };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(siteUrl = process.env.SITE_URL ?? "") {
  return { httpOnly: true, secure: siteUrl.startsWith("https://"), sameSite: "lax" as const, path: "/", maxAge: SESSION_MAX_AGE };
}
