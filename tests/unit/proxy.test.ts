import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSessionToken, verifySessionToken } from "@/server/auth/token";

// Session refresh in the proxy (docs/specs/03-auth.md "Sessions": 30 days, refreshed when under 7 days remain; CL-6).
const SECRET = "unit-test-session-secret-0123456789abcdef";
const DAY = 60 * 60 * 24;
const request = (token: string) => new NextRequest("http://localhost:3000/ar/app", { headers: { cookie: `${SESSION_COOKIE}=${token}` } });

describe("proxy session refresh (CL-6)", () => {
  const saved = process.env.SESSION_SECRET;
  beforeEach(() => {
    process.env.SESSION_SECRET = SECRET;
  });
  afterEach(() => {
    process.env.SESSION_SECRET = saved;
  });

  it("re-signs a session with less than 7 days left, for the same user and session version", async () => {
    const now = Math.floor(Date.now() / 1000);
    const old = await signSessionToken("member-a", 4, now - 25 * DAY);
    const cookie = (await proxy(request(old))).cookies.get(SESSION_COOKIE);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.value).not.toBe(old);
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
    const claims = await verifySessionToken(cookie!.value);
    expect(claims).toMatchObject({ sub: "member-a", sv: 4 });
    expect(claims!.exp).toBeGreaterThanOrEqual(now + SESSION_MAX_AGE);
  });

  it("leaves a session with more than 7 days left as it is", async () => {
    const fresh = await signSessionToken("member-a", 4, Math.floor(Date.now() / 1000) - 20 * DAY);
    expect((await proxy(request(fresh))).cookies.get(SESSION_COOKIE)).toBeUndefined();
  });

  it("does not re-sign an invalid or expired token", async () => {
    const expired = await signSessionToken("member-a", 4, Math.floor(Date.now() / 1000) - 31 * DAY);
    expect((await proxy(request(expired))).cookies.get(SESSION_COOKIE)).toBeUndefined();
    expect((await proxy(request("not-a-token"))).cookies.get(SESSION_COOKIE)).toBeUndefined();
  });
});

describe("proxy noindex (docs/plans/M2.md decision 7)", () => {
  const saved = { APP_ENV: process.env.APP_ENV, SITE_URL: process.env.SITE_URL };
  beforeEach(() => {
    process.env.SITE_URL = "https://mashbak.org";
  });
  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const robotsHeader = async (path: string, origin = "https://mashbak.org") =>
    (await proxy(new NextRequest(`${origin}${path}`))).headers.get("X-Robots-Tag");

  it("marks member and admin areas noindex in production", async () => {
    process.env.APP_ENV = "production";
    expect(await robotsHeader("/ar/app")).toBe("noindex, nofollow");
    expect(await robotsHeader("/en/app/jobs")).toBe("noindex, nofollow");
    expect(await robotsHeader("/he/admin/members")).toBe("noindex, nofollow");
  });

  it("leaves public pages indexable in production", async () => {
    process.env.APP_ENV = "production";
    expect(await robotsHeader("/ar")).toBeNull();
    expect(await robotsHeader("/ar/about")).toBeNull();
    expect(await robotsHeader("/en/our_programs/app")).toBeNull();
  });

  it("marks every page noindex outside production", async () => {
    process.env.APP_ENV = "staging";
    expect(await robotsHeader("/ar/about")).toBe("noindex, nofollow");
  });

  it("marks production noindex on a run.app address, before and after the domain cutover", async () => {
    process.env.APP_ENV = "production";
    const runApp = "https://mashbak-379450422296.europe-west1.run.app";
    expect(await robotsHeader("/ar/about", runApp)).toBe("noindex, nofollow"); // alias after the cutover
    process.env.SITE_URL = runApp;
    expect(await robotsHeader("/ar/about", runApp)).toBe("noindex, nofollow"); // before the cutover
  });
});

describe("proxy language redirect (site review, 13 Nov 2026)", () => {
  const go = (path: string, cookie?: string) =>
    proxy(new NextRequest(`https://mashbak.org${path}`, cookie ? { headers: { cookie } } : undefined));

  it("moves an old address without a language to Arabic for good (308), with the query kept", async () => {
    const res = await go("/about?x=1");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("https://mashbak.org/ar/about?x=1");
    expect(res.headers.get("cache-control")).toBe("private, max-age=3600");
  });

  it("keeps the temporary redirect for the root and for a visitor who chose a language", async () => {
    expect((await go("/")).status).toBe(307);
    const he = await go("/about", "mb_locale=he");
    expect(he.status).toBe(307);
    expect(he.headers.get("location")).toBe("https://mashbak.org/he/about");
    expect(he.headers.get("cache-control")).toBeNull();
  });
});

describe("proxy staging basic auth gate (docs/plans/M4.md decision 13, review A8)", () => {
  const saved = process.env.STAGING_BASIC_AUTH;
  beforeEach(() => {
    process.env.STAGING_BASIC_AUTH = "staging:secret-for-unit-test";
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.STAGING_BASIC_AUTH;
    else process.env.STAGING_BASIC_AUTH = saved;
  });
  const status = async (path: string, method = "GET") => (await proxy(new NextRequest(`http://localhost:3000${path}`, { method }))).status;

  it("lets the one-click unsubscribe endpoint through without credentials", async () => {
    expect(await status("/api/unsubscribe", "POST")).not.toBe(401);
    expect(await status("/api/unsubscribe?t=abc")).not.toBe(401);
  });

  it("lets webhook routes through without credentials (docs/plans/M5.md decision 8)", async () => {
    expect(await status("/api/webhooks/whatsapp", "POST")).not.toBe(401);
    expect(await status("/api/webhooks/whatsapp?hub.mode=subscribe")).not.toBe(401);
  });

  it("gates paths that only look like the webhook prefix", async () => {
    for (const p of ["/api/webhooks", "/api/webhooksx/whatsapp", "/api/webhook/whatsapp"]) expect(await status(p), p).toBe(401);
  });

  it("gates paths that only start with /api/unsubscribe, and pages", async () => {
    for (const p of ["/api/unsubscribe-admin", "/api/unsubscribex", "/api/unsubscribe/extra", "/ar/app"]) expect(await status(p), p).toBe(401);
  });
});

describe("signed-out member-app links and forms (review 16 Nov 2026)", () => {
  const ID = "7aac0663-1111-4111-8111-111111111111";
  const go = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
    proxy(new NextRequest(`http://localhost:3000${path}`, init));
  const where = (r: Response) => (r.headers.get("location") ? new URL(r.headers.get("location")!).pathname : null);

  it("SEO-02: an app event link without a session goes to the public event page", async () => {
    const res = await go(`/ar/app/events/${ID}`);
    expect(res.status).toBe(307);
    expect(where(res)).toBe(`/ar/events/${ID}`);
    expect(new URL(res.headers.get("location")!).search).toBe("?from=app"); // sign-in and back when the event is not public
    expect(where(await go(`/he/app/events/${ID}?utm_source=whatsapp&fbclid=x`))).toBe(`/he/events/${ID}`);
  });

  it("SEO-02: other app pages, a link with its own query and a signed-in member keep today's behaviour", async () => {
    expect(where(await go(`/ar/app/events/${ID}?survey=1`))).toBe("/ar/login");
    expect(where(await go(`/ar/app/events/${ID}/door?code=1`))).toBe("/ar/login");
    expect(where(await go("/ar/app/events/not-a-uuid"))).toBe("/ar/login");
    expect(where(await go("/ar/app/members"))).toBe("/ar/login");
    expect(where(await go(`/ar/app/events/${ID}`, { headers: { cookie: `${SESSION_COOKIE}=x` } }))).toBeNull();
  });

  it("A11Y-12: a server action posted without a session is let through for requireMember to answer", async () => {
    const res = await go("/ar/app/asks/new", { method: "POST", headers: { "next-action": "abc123" } });
    expect(where(res)).toBeNull();
    expect(res.status).toBe(200);
    // a plain page request still goes to sign-in
    expect(where(await go("/ar/app/asks/new"))).toBe("/ar/login");
  });
});
