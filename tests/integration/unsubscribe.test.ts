import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));

import { GET as digestGET } from "@/app/api/cron/digest/route";
import { GET as outboxGET } from "@/app/api/cron/outbox/route";
import { GET, POST } from "@/app/api/unsubscribe/route";
import { confirmUnsubscribe } from "@/server/actions/unsubscribe";
import { closePools } from "@/server/db";
import { unsubscribeToken } from "@/server/notify/unsubscribe";
import { makeMember, service } from "./helpers";

// One-click unsubscribe (CL-12; docs/plans/M4.md decision 13) and the cron bearer checks of the M4 routes (security).
const prefsOf = async (id: string) =>
  (await service<{ notify_prefs: Record<string, Record<string, boolean>> }>("select notify_prefs from profiles where id = $1", [id])).rows[0].notify_prefs;
const post = (t: string) => POST(new Request(`http://localhost:3000/api/unsubscribe?t=${encodeURIComponent(t)}`, { method: "POST", body: "List-Unsubscribe=One-Click" }));
async function redirected(p: Promise<unknown>): Promise<string> {
  const e = (await p.then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url, "expected a redirect").toBeTruthy();
  return e!.url!;
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());
afterAll(closePools);

describe("unsubscribe", () => {
  it("one-click POST sets digest.email = false, keeps every other choice, and is idempotent", async () => {
    const id = await makeMember();
    await service(`update profiles set notify_prefs = '{"requests":{"email":false},"news":{"whatsapp":true}}'::jsonb where id = $1`, [id]);
    const res = await post(unsubscribeToken(id, "digest"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const p = await prefsOf(id);
    expect(p.digest).toEqual({ email: false, whatsapp: false, sms: false });
    expect(p.requests.email).toBe(false);
    expect(p.news).toEqual({ email: true, whatsapp: true, sms: false });
    expect(p.updates.email).toBe(true);
    expect((await post(unsubscribeToken(id, "digest"))).status).toBe(200);
    expect((await prefsOf(id)).digest.email).toBe(false);
  });

  it("a tampered or foreign token gives 400 and changes nothing", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const t = unsubscribeToken(a, "digest");
    const [, sig] = t.split(".");
    const forged = `${Buffer.from(`${b}.digest`).toString("base64url")}.${sig}`;
    expect((await post(forged)).status).toBe(400);
    expect((await post("garbage")).status).toBe(400);
    expect((await post("")).status).toBe(400);
    expect(await prefsOf(b)).toEqual({});
    vi.stubEnv("SESSION_SECRET", "a-different-session-secret-0123456789");
    expect((await post(t)).status).toBe(400);
    expect(await prefsOf(a)).toEqual({});
  });

  it("GET redirects 303 to the confirmation page in the requested language", async () => {
    const res = await GET(new Request("http://localhost:3000/api/unsubscribe?t=abc.def&l=he"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("http://localhost:3000/he/unsubscribe?t=abc.def");
    const fallback = await GET(new Request("http://localhost:3000/api/unsubscribe?t=x&l=fr"));
    expect(fallback.headers.get("location")).toBe("http://localhost:3000/ar/unsubscribe?t=x");
  });

  it("confirmUnsubscribe turns news email off and redirects to the done state; a bad token redirects with error", async () => {
    const id = await makeMember();
    const t = unsubscribeToken(id, "news");
    const f = new FormData();
    f.set("locale", "en");
    f.set("t", t);
    expect(await redirected(confirmUnsubscribe(f))).toBe(`/en/unsubscribe?t=${encodeURIComponent(t)}&done=1`);
    expect((await prefsOf(id)).news.email).toBe(false);
    expect((await prefsOf(id)).digest.email).toBe(true);
    const bad = new FormData();
    bad.set("locale", "ar");
    bad.set("t", "nope");
    expect(await redirected(confirmUnsubscribe(bad))).toBe("/ar/unsubscribe?t=nope&error=1");
  });
});

describe("cron bearer checks (security)", () => {
  const call = (handler: (r: Request) => Promise<Response>, path: string, auth?: string) =>
    handler(new Request(`http://localhost:3000${path}`, { headers: auth ? { authorization: auth } : {} }));

  it("/api/cron/digest and /api/cron/outbox answer 401 without a bearer, with a wrong one, and without a configured secret", async () => {
    vi.stubEnv("CRON_SECRET", "cron-test-secret");
    for (const [h, path] of [[digestGET, "/api/cron/digest?dry=1"], [outboxGET, "/api/cron/outbox"]] as const) {
      expect((await call(h, path)).status).toBe(401);
      expect((await call(h, path, "Bearer wrong")).status).toBe(401);
      expect((await call(h, path, "cron-test-secret")).status).toBe(401);
    }
    vi.stubEnv("CRON_SECRET", "");
    expect((await call(digestGET, "/api/cron/digest", "Bearer ")).status).toBe(401);
  });

  it("/api/cron/digest?dry=1 with the right bearer answers counts and writes no run", async () => {
    vi.stubEnv("CRON_SECRET", "cron-test-secret");
    await service("delete from cron_leases where name = 'digest'");
    const before = (await service<{ n: number }>("select count(*)::int as n from digest_runs")).rows[0].n;
    const res = await call(digestGET, "/api/cron/digest?dry=1&force=1", "Bearer cron-test-secret");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ week: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), members: expect.any(Number), queued: expect.any(Number) });
    expect((await service<{ n: number }>("select count(*)::int as n from digest_runs")).rows[0].n).toBe(before);
    // a held lease answers busy
    await service("insert into cron_leases (name, until) values ('digest', now() + interval '1 minute') on conflict (name) do update set until = excluded.until");
    expect(await (await call(digestGET, "/api/cron/digest?dry=1", "Bearer cron-test-secret")).json()).toEqual({ busy: true });
    await service("delete from cron_leases where name = 'digest'");
  });
});
