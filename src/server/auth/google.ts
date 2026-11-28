import "server-only";
import { createRemoteJWKSet } from "jose";
import { verifyIdToken, type Jwks, type VerifiedIdentity } from "./oidc";

// Google Identity Services ID tokens (docs/specs/03-auth.md "Google", docs/plans/M2.md decision 2).

export const GOOGLE_NONCE_COOKIE = "mb_g_nonce";
const GOOGLE_ISSUERS = ["accounts.google.com", "https://accounts.google.com"];
// jose caches the keys and refetches on an unknown kid
let googleJwks: Jwks | null = null;
const defaultJwks = () => (googleJwks ??= createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs")));

/** Verifies a Google ID token for our client id and the nonce from the httpOnly cookie. Null on any failure. */
export function verifyGoogleIdToken(
  token: string,
  o: { clientId: string; nonce: string; jwks?: Jwks; now?: Date },
): Promise<VerifiedIdentity | null> {
  return verifyIdToken(token, { jwks: o.jwks ?? defaultJwks(), issuer: GOOGLE_ISSUERS, audience: o.clientId, nonce: o.nonce, now: o.now });
}
