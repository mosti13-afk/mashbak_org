import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { verifyGoogleIdToken } from "@/server/auth/google";

// Google ID token verification (CL-6; docs/plans/M2.md decision 2), against a local key set: no network calls.

const CLIENT = "test-client.apps.googleusercontent.com";
const NONCE = "nonce-0123456789abcdef";
let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" }] });
});

const now = () => Math.floor(Date.now() / 1000);
function token(claims: JWTPayload = {}, o: { key?: CryptoKey | Uint8Array; alg?: string } = {}) {
  return new SignJWT({ email: "Member@Mashbak.test", email_verified: true, nonce: NONCE, ...claims })
    .setProtectedHeader({ alg: o.alg ?? "RS256", kid: "k1" })
    .setIssuer((claims.iss as string) ?? "https://accounts.google.com")
    .setAudience((claims.aud as string) ?? CLIENT)
    .setSubject("google-sub-1")
    .setIssuedAt()
    .setExpirationTime((claims.exp as number) ?? now() + 3600)
    .sign(o.key ?? privateKey);
}
const verify = async (t: string, nonce = NONCE) => verifyGoogleIdToken(t, { clientId: CLIENT, nonce, jwks });

describe("verifyGoogleIdToken (CL-6)", () => {
  it("accepts a valid token and returns sub and the lowercased email", async () => {
    expect(await verify(await token())).toEqual({ sub: "google-sub-1", email: "member@mashbak.test" });
  });

  it("accepts both Google issuer spellings", async () => {
    expect(await verify(await token({ iss: "accounts.google.com" }))).not.toBeNull();
  });

  it("allows 60 s of clock skew on exp", async () => {
    expect(await verify(await token({ exp: now() - 30 }))).not.toBeNull();
  });

  it.each([
    ["wrong audience", { aud: "someone-else.apps.googleusercontent.com" }],
    ["wrong issuer", { iss: "https://evil.example" }],
    ["expired", { exp: now() - 120 }],
    ["email not verified", { email_verified: false }],
    ["email_verified as a string", { email_verified: "true" }],
    ["no email", { email: undefined }],
  ] as const)("rejects a token with %s", async (_, claims) => {
    expect(await verify(await token(claims as JWTPayload))).toBeNull();
  });

  it("rejects a nonce mismatch and a missing nonce", async () => {
    expect(await verify(await token(), "another-nonce")).toBeNull();
    expect(await verify(await token({ nonce: undefined }))).toBeNull();
    expect(await verify(await token(), "")).toBeNull();
  });

  it("rejects an HS256-signed token", async () => {
    const hs = await token({}, { key: new TextEncoder().encode("a-shared-secret-of-sufficient-length-0123"), alg: "HS256" });
    expect(await verify(hs)).toBeNull();
  });

  it("rejects a token signed by another key and garbage input", async () => {
    const other = await generateKeyPair("RS256");
    expect(await verify(await token({}, { key: other.privateKey }))).toBeNull();
    expect(await verify("not.a.jwt")).toBeNull();
    expect(await verifyGoogleIdToken(await token(), { clientId: "", nonce: NONCE, jwks })).toBeNull();
  });
});
