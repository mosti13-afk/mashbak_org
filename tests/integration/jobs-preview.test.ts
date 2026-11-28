import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.hoisted(() => { process.env.CAREERS_FIXTURES = "tests/fixtures/careers"; });
vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { POST as preview } from "@/app/api/jobs/preview/route";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// A5, Q27: POST /api/jobs/preview (docs/plans/M4.md decision 7, task A2.7), on the fixture fetcher (no network).
// MASHBAK_TEST_DB=mashbak_test_a3.

const viewer = vi.mocked(getViewer);
const ORIGIN = "http://localhost:3000";
const JOB = "https://boards.greenhouse.io/e2e-mashbak/jobs/1001";
const profiles: Record<"member" | "suspended" | "pending" | "admin", Profile> = {} as never;
const loadProfile = async (id: string) => (await service("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile;
function req(body: unknown, origin: string | null = ORIGIN) {
  const headers: Record<string, string> = { host: "localhost:3000", "content-type": "application/json" };
  if (origin) headers.origin = origin;
  return new Request(`${ORIGIN}/api/jobs/preview`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
}
const call = async (body: unknown, origin?: string | null) => { const r = await preview(req(body, origin)); return { status: r.status, body: await r.json() }; };

beforeAll(async () => {
  profiles.member = await loadProfile(await makeMember({ name: "Sharer" }));
  profiles.suspended = await loadProfile(await makeMember({ status: "suspended" }));
  profiles.pending = await loadProfile(await makeMember({ status: "pending" }));
  profiles.admin = await loadProfile(await makeMember({ role: "admin", status: "pending" }));
  await service("delete from rate_limits where key like 'preview:%'");
});
beforeEach(() => viewer.mockReset());
afterAll(async () => { await closePools(); });

describe("POST /api/jobs/preview", () => {
  it("401 anonymously and for suspended or pending members", async () => {
    viewer.mockResolvedValue(null);
    expect(await call({ url: JOB })).toEqual({ status: 401, body: { ok: false, error: "auth" } });
    viewer.mockResolvedValue(profiles.suspended);
    expect((await call({ url: JOB })).status).toBe(401);
    viewer.mockResolvedValue(profiles.pending);
    expect((await call({ url: JOB })).status).toBe(401);
  });

  it("403 cross-origin or without an origin", async () => {
    viewer.mockResolvedValue(profiles.member);
    expect(await call({ url: JOB }, "https://evil.example.com")).toEqual({ status: 403, body: { ok: false, error: "origin" } });
    expect((await call({ url: JOB }, null)).status).toBe(403);
  });

  it.each([
    "http://boards.greenhouse.io/e2e-mashbak/jobs/1001", "https://localhost/jobs/1", "https://169.254.169.254/latest/meta-data/",
    "https://10.0.0.1/x", "https://metadata.google.internal/computeMetadata/v1/", "https://example.com:8443/x", "not a url", "",
  ])("url error for %j", async (url) => {
    viewer.mockResolvedValue(profiles.member);
    expect(await call({ url })).toEqual({ status: 400, body: { ok: false, error: "url" } });
  });

  it("url error for a malformed body", async () => {
    viewer.mockResolvedValue(profiles.member);
    expect((await call("{not json")).body).toEqual({ ok: false, error: "url" });
    expect((await call({ link: JOB })).body).toEqual({ ok: false, error: "url" });
  });

  it("ok with the fixture job for a member and for an admin; read for an unreadable page", async () => {
    viewer.mockResolvedValue(profiles.member);
    expect(await call({ url: JOB })).toEqual({ status: 200, body: { ok: true, job: {
      title: "E2E Frontend Developer", company: "E2E Mashbak", location: "Tel Aviv, Israel", url: JOB, is_managerial: false,
      description: "Build the Mashbak member app with React and TypeScript.",
    } } });
    viewer.mockResolvedValue(profiles.admin);
    expect((await call({ url: JOB })).body.ok).toBe(true);
    viewer.mockResolvedValue(profiles.member);
    expect(await call({ url: "https://careers.example-unknown.com/jobs/1" })).toEqual({ status: 200, body: { ok: false, error: "read" } });
  });

  it("C12: a chunked body over 4 KB without Content-Length is refused unread", async () => {
    viewer.mockResolvedValue(profiles.member);
    const big = new TextEncoder().encode(JSON.stringify({ url: JOB, pad: "x".repeat(8000) }));
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        if (pulled >= big.length) return c.close();
        c.enqueue(big.slice(pulled, pulled + 1024));
        pulled += 1024;
      },
    });
    const r = await preview(new Request(`${ORIGIN}/api/jobs/preview`, {
      method: "POST", headers: { host: "localhost:3000", origin: ORIGIN, "content-type": "application/json" }, body: stream, duplex: "half",
    } as RequestInit & { duplex: "half" }));
    expect(r.headers.get("content-length")).toBeNull();
    expect({ status: r.status, body: await r.json() }).toEqual({ status: 400, body: { ok: false, error: "url" } });
    expect(pulled).toBeLessThan(big.length);
  });

  it("C9: one preview in flight per member; the next one after it is fine", async () => {
    const m = await loadProfile(await makeMember({ name: "Double clicker" }));
    viewer.mockResolvedValue(m);
    const both = await Promise.all([call({ url: JOB }), call({ url: JOB })]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 429]);
    expect(both.find((x) => x.status === 429)?.body).toEqual({ ok: false, error: "rate" });
    expect((await call({ url: JOB })).status).toBe(200);
  });

  it("rate after 30 calls per member per hour", async () => {
    const m = await loadProfile(await makeMember({ name: "Heavy sharer" }));
    viewer.mockResolvedValue(m);
    for (let i = 0; i < 30; i++) expect((await call({ url: JOB })).status).toBe(200);
    expect(await call({ url: JOB })).toEqual({ status: 429, body: { ok: false, error: "rate" } });
  });
});
