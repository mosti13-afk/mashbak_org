import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Company, Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import type { SyncedJobRow } from "@/lib/data/repo";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Careers import store (spec D2, CL-7 data side; docs/plans/M4.md decision 4): upsert by external id, close what
// disappeared, never reopen an admin-archived job, guard against failed and suspicious syncs, stamp last_sync_*.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);

async function company(o: { url?: string | null; synced?: string | null; enabled?: boolean } = {}): Promise<Company> {
  const slug = `store-${randomUUID().slice(0, 8)}`;
  const row = (
    await service(
      `insert into companies (slug, name, careers_url, sync_enabled, last_synced_at)
       values ($1, $2, $3, $4, case when $5::text is null then null else now() - $5::interval end) returning *`,
      [slug, `Store ${slug}`, o.url === undefined ? "https://example.wd3.myworkdayjobs.com/External" : o.url, o.enabled ?? true, o.synced ?? null],
    )
  ).rows[0];
  return { ...row, created_at: String(row.created_at) } as unknown as Company;
}
const job = (n: number, title = `Engineer ${n}`): SyncedJobRow => ({
  external_id: `ext-${n}`, title, url: `https://example.org/jobs/${n}`, location: "Tel Aviv, Israel", description: `Role ${n}`, is_managerial: n === 3,
});
const jobsOf = async (companyId: string) =>
  (
    await service<{ external_id: string; title: string; is_open: boolean; archived: boolean; source: string; posted_by: string | null; expires_at: Date; last_seen_at: Date }>(
      "select external_id, title, is_open, archived, source, posted_by, expires_at, last_seen_at from jobs where company_id = $1 order by external_id",
      [companyId],
    )
  ).rows;

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(async () => {
  await service("delete from companies where slug like 'store-%'");
  await closePools();
});

describe("saveSyncedJobs (D2, CL-7)", () => {
  it("first save adds 3; then one changed title and one missing: updated 2, closed 1; last_sync_* and expiry set", async () => {
    const c = await company();
    expect(await repo.saveSyncedJobs(c, [job(1), job(2), job(3)], "ok (workday)")).toEqual({ added: 3, updated: 0, closed: 0 });
    let rows = await jobsOf(c.id);
    expect(rows.map((r) => [r.external_id, r.is_open, r.source, r.posted_by])).toEqual([
      ["ext-1", true, "careers", null], ["ext-2", true, "careers", null], ["ext-3", true, "careers", null],
    ]);
    const days = (rows[0].expires_at.getTime() - Date.now()) / 864e5;
    expect(days).toBeGreaterThan(44.9);
    expect(days).toBeLessThan(45.1);

    await service("update jobs set expires_at = now() + interval '1 day', last_seen_at = now() - interval '2 days' where company_id = $1", [c.id]);
    expect(await repo.saveSyncedJobs(c, [job(1, "Senior Engineer 1"), job(2)], "ok (workday)")).toEqual({ added: 0, updated: 2, closed: 1 });
    rows = await jobsOf(c.id);
    expect(rows.map((r) => [r.external_id, r.title, r.is_open])).toEqual([
      ["ext-1", "Senior Engineer 1", true], ["ext-2", "Engineer 2", true], ["ext-3", "Engineer 3", false],
    ]);
    expect((rows[0].expires_at.getTime() - Date.now()) / 864e5).toBeGreaterThan(44.9);
    expect(Date.now() - rows[0].last_seen_at.getTime()).toBeLessThan(60_000);
    const co = (await service<{ last_synced_at: Date; last_sync_status: string; last_sync_count: number }>("select * from companies where id = $1", [c.id])).rows[0];
    expect(co).toMatchObject({ last_sync_status: "ok (workday)", last_sync_count: 2 });
    expect(Date.now() - co.last_synced_at.getTime()).toBeLessThan(60_000);

    // a job that comes back is reopened
    expect(await repo.saveSyncedJobs(c, [job(1), job(2), job(3)], "ok (workday)")).toEqual({ added: 0, updated: 3, closed: 0 });
    expect((await jobsOf(c.id)).every((r) => r.is_open)).toBe(true);
  });

  it("an admin closing a careers job archives it; the sync never reopens it; reopening clears archived", async () => {
    const c = await company();
    await repo.saveSyncedJobs(c, [job(1), job(2)], "ok (greenhouse)");
    const id = (await service<{ id: string }>("select id from jobs where company_id = $1 and external_id = 'ext-1'", [c.id])).rows[0].id;
    const admin = await makeMember({ role: "admin" });
    signIn(admin);
    await repo.setJobOpen(id, admin, false, true);
    expect((await jobsOf(c.id))[0]).toMatchObject({ is_open: false, archived: true });
    await repo.saveSyncedJobs(c, [job(1), job(2)], "ok (greenhouse)");
    expect((await jobsOf(c.id))[0]).toMatchObject({ is_open: false, archived: true });
    await repo.setJobOpen(id, admin, true, true);
    expect((await jobsOf(c.id))[0]).toMatchObject({ is_open: true, archived: false });
  });

  it("closeMissing false keeps jobs open and the last count; an empty result with 5 or more open is suspicious", async () => {
    const c = await company();
    await repo.saveSyncedJobs(c, [1, 2, 3, 4, 5].map((n) => job(n)), "ok (lever)");
    expect(await repo.saveSyncedJobs(c, [], "error: timeout", { closeMissing: false })).toEqual({ added: 0, updated: 0, closed: 0 });
    let co = (await service<{ last_sync_status: string; last_sync_count: number }>("select * from companies where id = $1", [c.id])).rows[0];
    expect(co).toMatchObject({ last_sync_status: "error: timeout", last_sync_count: 5 });
    expect((await jobsOf(c.id)).filter((r) => r.is_open)).toHaveLength(5);

    expect(await repo.saveSyncedJobs(c, [], "ok (lever)")).toEqual({ added: 0, updated: 0, closed: 0 });
    co = (await service<{ last_sync_status: string; last_sync_count: number }>("select * from companies where id = $1", [c.id])).rows[0];
    expect(co).toMatchObject({ last_sync_status: "error: empty result", last_sync_count: 5 });
    expect((await jobsOf(c.id)).filter((r) => r.is_open)).toHaveLength(5);

    // below the threshold an empty result closes what is left
    const small = await company();
    await repo.saveSyncedJobs(small, [job(1), job(2)], "ok (lever)");
    expect(await repo.saveSyncedJobs(small, [], "ok (lever)")).toEqual({ added: 0, updated: 0, closed: 2 });
  });

  it("duplicate external ids in one batch count once; long titles and descriptions are trimmed", async () => {
    const c = await company();
    const long = { ...job(9), title: "T".repeat(300), description: "D".repeat(7000) };
    expect(await repo.saveSyncedJobs(c, [long, job(9), job(8)], "ok (ashby)")).toEqual({ added: 2, updated: 0, closed: 0 });
    const r = (await service<{ t: number; d: number }>("select length(title) as t, length(description) as d from jobs where company_id = $1 and external_id = 'ext-9'", [c.id])).rows[0];
    expect(r).toEqual({ t: 200, d: 6000 });
  });

  it("imported jobs show in listJobs({ source: 'careers' }) for a member, with no poster", async () => {
    const c = await company();
    await repo.saveSyncedJobs(c, [job(1)], "ok (comeet)");
    const m = await makeMember();
    signIn(m);
    const list = await repo.listJobs({ viewerId: m, source: "careers", companyId: c.id });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ source: "careers", posted_by: null, poster: null, company: c.name, apply_url: "https://example.org/jobs/1" });
  });
});

describe("listSyncableCompanies", () => {
  it("returns due companies only, oldest first, skipping sync off, no URL and recently synced", async () => {
    const never = await company();
    const old30 = await company({ synced: "30 hours" });
    const old25 = await company({ synced: "25 hours" });
    const recent = await company({ synced: "1 hour" });
    const off = await company({ enabled: false });
    const noUrl = await company({ url: null });
    const blank = await company({ url: "" });
    const ids = (await repo.listSyncableCompanies({ olderThanHours: 20, limit: 1000 })).map((c) => c.id);
    const mine = ids.filter((id) => [never.id, old30.id, old25.id, recent.id, off.id, noUrl.id, blank.id].includes(id));
    expect(mine).toEqual([never.id, old30.id, old25.id]);
    expect(ids.indexOf(old30.id)).toBeLessThan(ids.indexOf(old25.id));
    expect((await repo.listSyncableCompanies({ olderThanHours: 0, limit: 1000 })).map((c) => c.id)).toContain(recent.id);
  });
});
