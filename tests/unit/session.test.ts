import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SESSION_MAX_AGE, sessionCookieOptions, signSessionToken, verifySessionToken } from "@/server/auth/token";

// Session cookie token (docs/specs/03-auth.md "Sessions"; sign-in flow CL-6).
const SECRET = "unit-test-session-secret-0123456789abcdef";
const DAY = 60 * 60 * 24;

describe("session token (CL-6)", () => {
  const saved = process.env.SESSION_SECRET;
  beforeEach(() => {
    process.env.SESSION_SECRET = SECRET;
  });
  afterEach(() => {
    process.env.SESSION_SECRET = saved;
  });

  it("round trip keeps the user id and session version, valid for 30 days", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await signSessionToken("6f1c1b8e-0000-4000-8000-000000000001", 3, now);
    expect(await verifySessionToken(token)).toEqual({ sub: "6f1c1b8e-0000-4000-8000-000000000001", sv: 3, iat: now, exp: now + SESSION_MAX_AGE });
    expect(SESSION_MAX_AGE).toBe(30 * DAY);
  });

  it("a tampered token is rejected", async () => {
    const [header, payload, signature] = (await signSessionToken("member-a", 1)).split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...claims, sub: "member-b" })).toString("base64url");
    expect(await verifySessionToken(`${header}.${forged}.${signature}`)).toBeNull();
    expect(await verifySessionToken(`${header}.${payload}.${signature.slice(0, -2)}xx`)).toBeNull();
    expect(await verifySessionToken("not-a-token")).toBeNull();
  });

  it("a token signed with another secret is rejected", async () => {
    process.env.SESSION_SECRET = "another-secret-another-secret-another-secret";
    const token = await signSessionToken("member-a", 1);
    process.env.SESSION_SECRET = SECRET;
    expect(await verifySessionToken(token)).toBeNull();
  });

  it("an expired token is rejected", async () => {
    const token = await signSessionToken("member-a", 1, Math.floor(Date.now() / 1000) - 31 * DAY);
    expect(await verifySessionToken(token)).toBeNull();
  });

  it("refuses a missing or short secret", async () => {
    process.env.SESSION_SECRET = "too-short";
    await expect(signSessionToken("member-a", 1)).rejects.toThrow(/SESSION_SECRET/);
    delete process.env.SESSION_SECRET;
    await expect(signSessionToken("member-a", 1)).rejects.toThrow(/SESSION_SECRET/);
  });

  it("cookie is httpOnly and lax, Secure only on https sites", () => {
    expect(sessionCookieOptions("https://mashbak.org")).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
    expect(sessionCookieOptions("http://localhost:3000").secure).toBe(false);
  });
});
