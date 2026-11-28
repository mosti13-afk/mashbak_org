import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => ({ withService: vi.fn() }));

// Signed unsubscribe tokens (docs/plans/M4.md decision 13): round trip, tampering and foreign secrets refused with a
// timing-safe compare, only the digest and news categories, URLs to the page and the one-click endpoint.
const ID = "3f2a6c1e-8b4d-4c2a-9e1f-0a1b2c3d4e5f";

async function load(secret = "unit-session-secret-0123456789abcdef") {
  vi.resetModules();
  vi.stubEnv("SESSION_SECRET", secret);
  vi.stubEnv("SITE_URL", "https://mashbak.org");
  return import("@/server/notify/unsubscribe");
}

describe("unsubscribe tokens", () => {
  beforeEach(() => vi.unstubAllEnvs());
  afterEach(() => vi.unstubAllEnvs());

  it("round-trips member and category", async () => {
    const u = await load();
    for (const cat of ["digest", "news"] as const) expect(u.readUnsubscribeToken(u.unsubscribeToken(ID, cat))).toEqual({ memberId: ID, category: cat });
  });

  it("refuses tampered, truncated, malformed and foreign-secret tokens", async () => {
    const u = await load();
    const t = u.unsubscribeToken(ID, "digest");
    const [p, s] = t.split(".");
    const otherPayload = Buffer.from(`${ID}.news`).toString("base64url");
    expect(u.readUnsubscribeToken(`${otherPayload}.${s}`)).toBeNull();
    expect(u.readUnsubscribeToken(`${p}.${s.slice(0, -2)}`)).toBeNull();
    expect(u.readUnsubscribeToken(`${p}.${s[0] === "A" ? "B" : "A"}${s.slice(1)}`)).toBeNull();
    for (const bad of ["", "abc", `${p}`, `${p}.${s}.x`, "!!.??", "a".repeat(500)]) expect(u.readUnsubscribeToken(bad)).toBeNull();
    const other = await load("another-secret-0123456789abcdefghij");
    expect(other.readUnsubscribeToken(t)).toBeNull();
  });

  it("accepts only the digest and news categories and uuid member ids, even with a valid signature", async () => {
    const u = await load();
    const { createHmac } = await import("node:crypto");
    const key = createHmac("sha256", "unit-session-secret-0123456789abcdef").update("mashbak-unsubscribe-v1").digest();
    const forge = (payload: string) =>
      `${Buffer.from(payload).toString("base64url")}.${createHmac("sha256", key).update(payload).digest().subarray(0, 16).toString("base64url")}`;
    expect(u.readUnsubscribeToken(forge(`${ID}.digest`))).toEqual({ memberId: ID, category: "digest" });
    expect(u.readUnsubscribeToken(forge(`${ID}.requests`))).toBeNull();
    expect(u.readUnsubscribeToken(forge(`not-a-uuid.digest`))).toBeNull();
  });

  it("builds the page URL per locale and the one-click API URL", async () => {
    const u = await load();
    expect(u.unsubscribeUrl(ID, "news", "he")).toMatch(/^https:\/\/mashbak\.org\/he\/unsubscribe\?t=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(u.unsubscribeApiUrl(ID, "digest")).toMatch(/^https:\/\/mashbak\.org\/api\/unsubscribe\?t=/);
    expect(u.unsubCategoryOf("weekly_digest")).toBe("digest");
    expect(u.unsubCategoryOf("broadcast")).toBe("news");
    // the optional messages share the weekly email's switch (site review, 13 Nov 2026)
    for (const t of ["request_waiting", "request_no_answer", "monthly_thanks"]) expect(u.unsubCategoryOf(t)).toBe("digest");
    for (const t of ["ask_reply", "connection_request", "event_reminder", "application_approved", "nope", null]) expect(u.unsubCategoryOf(t)).toBeNull();
  });
});
