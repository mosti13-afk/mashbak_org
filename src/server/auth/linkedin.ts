import "server-only";
import { createRemoteJWKSet } from "jose";
import { verifyIdToken, type Jwks, type VerifiedIdentity } from "./oidc";

// LinkedIn OpenID Connect, authorization code flow (docs/specs/03-auth.md "LinkedIn", docs/plans/M2.md decision 3).
// Enabled only when Co-Impact's LinkedIn app exists (Q20): both LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET set.

/** httpOnly cookie `<state>.<nonce>.<locale>`, path /auth, 10 minutes. */
export const LINKEDIN_COOKIE = "mb_li";
export const LINKEDIN_COOKIE_MAX_AGE = 10 * 60;
const AUTHORIZE_URL = "https://www.linkedin.com/oauth/v2/authorization";
const TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
const ISSUER = "https://www.linkedin.com/oauth";
let linkedinJwks: Jwks | null = null;
const defaultJwks = () => (linkedinJwks ??= createRemoteJWKSet(new URL("https://www.linkedin.com/oauth/openid/jwks")));

const clientId = () => process.env.LINKEDIN_CLIENT_ID ?? "";
const clientSecret = () => process.env.LINKEDIN_CLIENT_SECRET ?? "";

export function linkedinEnabled(): boolean {
  return Boolean(clientId() && clientSecret());
}

/** The callback URL registered in the LinkedIn app (Q20). */
export function linkedinRedirectUri(siteUrl = process.env.SITE_URL ?? "http://localhost:3000"): string {
  return `${siteUrl.replace(/\/$/, "")}/auth/callback?provider=linkedin`;
}

export function linkedinAuthorizeUrl(o: { state: string; nonce: string; redirectUri: string }): string {
  const u = new URL(AUTHORIZE_URL);
  u.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId(),
    redirect_uri: o.redirectUri,
    scope: "openid profile email",
    state: o.state,
    nonce: o.nonce,
  }).toString();
  return u.toString();
}

/** Exchanges the authorization code for the ID token. Null on any failure (never throws). */
export async function exchangeLinkedinCode(code: string, redirectUri: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: clientId(), client_secret: clientSecret() }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { id_token?: unknown };
    return typeof body.id_token === "string" ? body.id_token : null;
  } catch {
    return null;
  }
}

/** LinkedIn sends email_verified as a boolean or as the string "true". */
export function verifyLinkedinIdToken(token: string, o: { clientId: string; nonce: string; jwks?: Jwks; now?: Date }): Promise<VerifiedIdentity | null> {
  return verifyIdToken(token, { jwks: o.jwks ?? defaultJwks(), issuer: ISSUER, audience: o.clientId, nonce: o.nonce, now: o.now, emailVerifiedString: true });
}
