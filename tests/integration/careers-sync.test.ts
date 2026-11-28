import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.CAREERS_FIXTURES = "tests/fixtures/careers";
  process.env.CRON_SECRET = "int-cron-secret";
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { GET as cronCareers } from "@/app/api/cron/careers/route";
import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import type { Company, Profile } from "@/lib/types";
import { syncCompany, syncDue } from "@/server/careers/sync";
import type { Fetcher } from "@/server/careers/safe-fetch";
import { claimLease, releaseLease } from "@/server/cron";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// D2, CL-7: careers import saved through repo.saveSyncedJobs (docs/plans/M4.md decisions 4 to 6, task A2.7).
// MASHBAK_TEST_DB=mashbak_test_a3. Fixture fetchers only, never the network.

const board = (token: string, jobs: { id: number; title: string; loc: string }[]) => JSON.stringify({
  jobs: jobs.map((j) => ({ id: j.id, title: j.title, absolute_url: `https://boards.greenhouse.io/${token}/jobs/${j.id}`, location: { name: j.loc }, content: "&lt;p&gt;Role.&lt;/p&gt;" })),
});
/** Answers the Greenhouse board API for each token from the map; status 500 for "broken". */
function boards(map: Record<string, string>): Fetcher {
  return async (url) => {
    const token = url.match(/boards\/([^/]+)\/jobs/)?.[1] ?? "";
    if (token === "broken") return { status: 500, url, headers: {}, text: "" };
    return map[token] ? { status: 200, url, headers: {}, text: map[token] } : { status: 404, url, headers: {}, text: "" };
  };
}

let member = "";
const tag = Date.now().toString(36);
const created: string[] = []; // companies this file inserts, deleted in afterAll
async function company(slug: string, careers: string | null, extra: Partial<Company> = {}): Promise<Company> {
  const { rows } = await service<{ id: string }>(
    "insert into companies (slug, name, careers_url, sync_enabled, location_filter, aliases) values ($1, $2, $3, $4, $5, '{}') returning id",
    [`${slug}-${tag}`, `Co ${slug} ${tag}`, careers, extra.sync_enabled ?? true, extra.location_filter ?? "israel"]);
  created.push(rows[0].id);
  return (await repo.getCompany(rows[0].id))!;
}
const openJobs = async (companyId: string) =>
  (await service<{ external_id: string }>("select external_id from jobs where company_id = $1 and is_open order by external_id", [companyId])).rows.map((r) => r.external_id);
const cronReq = (auth?: string) => new Request("http://localhost:3000/api/cron/careers", { headers: auth ? { authorization: auth } : {} });

beforeAll(async () => {
  member = await makeMember({ name: "Careers Reader" });
  // repo.getCompany reads as the session viewer: an admin here (the sync itself never needs one).
  const admin = await makeMember({ role: "admin", name: "Careers Admin" });
  vi.mocked(getViewer).mockResolvedValue((await service("select * from profiles where id = $1", [admin])).rows[0] as unknown as Profile);
  // Only this file's companies are due: every other company counts as freshly synced.
  await service("update companies set last_synced_at = now()");
  await service("delete from cron_leases where name = 'careers'");
});
afterAll(async () => {
  await service("delete from jobs where company_id = any($1::uuid[])", [created]);
  await service("delete from companies where id = any($1::uuid[])", [created]);
  await closePools();
});

describe("syncCompany", () => {
  it("imports the Israeli jobs only; a member sees them under source careers", async () => {
    const c = await company("gh-il", "https://boards.greenhouse.io/acme-il");
    const f = boards({ "acme-il": board("acme-il", [{ id: 1, title: "Engineer", loc: "Tel Aviv, Israel" }, { id: 2, title: "Engineering Manager", loc: "Haifa" }, { id: 3, title: "Analyst", loc: "Chicago, IL, United States" }, { id: 4, title: "Sales", loc: "London, UK" }]) });
    const r = await syncCompany(c, { fetcher: f });
    expect(r).toMatchObject({ ok: true, platform: "greenhouse", total: 2, added: 2, closed: 0 });
    const seen = await repo.listJobs({ viewerId: member, companyId: c.id, source: "careers" });
    expect(seen.map((j) => j.title).sort()).toEqual(["Engineer", "Engineering Manager"]);
    expect(seen.find((j) => j.title === "Engineering Manager")).toMatchObject({ source: "careers", is_managerial: true, posted_by: null, external_url: "https://boards.greenhouse.io/acme-il/jobs/2" });
    expect((await repo.listJobs({ viewerId: member, companyId: c.id, source: "member" }))).toHaveLength(0);
    const after = await repo.getCompany(c.id);
    expect(after).toMatchObject({ last_sync_status: "ok (greenhouse)", last_sync_count: 2 });
    expect(after?.last_synced_at).toBeTruthy();

    // A second sync without job 2 closes it; job 1 stays open and is updated, not duplicated.
    const r2 = await syncCompany(c, { fetcher: boards({ "acme-il": board("acme-il", [{ id: 1, title: "Engineer II", loc: "Tel Aviv, Israel" }]) }) });
    expect(r2).toMatchObject({ ok: true, total: 1, added: 0, updated: 1, closed: 1 });
    expect(await openJobs(c.id)).toEqual(["1"]);
    expect((await service("select count(*)::int as n from jobs where company_id = $1", [c.id])).rows[0].n).toBe(2);
  });

  it("imports jobs in Israel only, even for a company still marked \"all\" (12 Nov 2026)", async () => {
    const c = await company("gh-all", "https://boards.greenhouse.io/acme-all", { location_filter: "all" });
    const r = await syncCompany(c, { fetcher: boards({ "acme-all": board("acme-all", [{ id: 1, title: "A", loc: "London, UK" }, { id: 2, title: "B", loc: "Haifa" }]) }) });
    expect(r).toMatchObject({ ok: true, total: 1 });
    expect(await openJobs(c.id)).toEqual(["2"]);
  });

  it("a 500 leaves the jobs open and stamps an error status", async () => {
    const c = await company("gh-err", "https://boards.greenhouse.io/acme-err");
    await syncCompany(c, { fetcher: boards({ "acme-err": board("acme-err", [{ id: 1, title: "A", loc: "Israel" }, { id: 2, title: "B", loc: "Israel" }]) }) });
    const broken = { ...c, careers_url: "https://boards.greenhouse.io/broken" };
    const r = await syncCompany(broken, { fetcher: boards({}) });
    expect(r).toMatchObject({ ok: false, error: "500 (boards-api.greenhouse.io)", added: 0, closed: 0 });
    expect(await openJobs(c.id)).toEqual(["1", "2"]);
    expect((await repo.getCompany(c.id))?.last_sync_status).toMatch(/^error: 500/);
  });

  it("an empty result while 5 jobs are open closes nothing and reports a failure", async () => {
    const c = await company("gh-empty", "https://boards.greenhouse.io/acme-empty");
    const five = [1, 2, 3, 4, 5].map((id) => ({ id, title: `Role ${id}`, loc: "Israel" }));
    expect(await syncCompany(c, { fetcher: boards({ "acme-empty": board("acme-empty", five) }) })).toMatchObject({ ok: true, added: 5 });
    const r = await syncCompany(c, { fetcher: boards({ "acme-empty": board("acme-empty", []) }) });
    expect(r).toMatchObject({ ok: false, closed: 0, error: "empty result" });
    expect(await openJobs(c.id)).toHaveLength(5);
    expect((await repo.getCompany(c.id))?.last_sync_status).toBe("error: empty result");
  });

  it("an admin-closed import stays closed on the next sync", async () => {
    const admin = await makeMember({ role: "admin" });
    const c = await company("gh-arch", "https://boards.greenhouse.io/acme-arch");
    const f = boards({ "acme-arch": board("acme-arch", [{ id: 1, title: "A", loc: "Israel" }, { id: 2, title: "B", loc: "Israel" }]) });
    await syncCompany(c, { fetcher: f });
    const [job] = (await service<{ id: string }>("select id from jobs where company_id = $1 and external_id = '1'", [c.id])).rows;
    await repo.setJobOpen(job.id, admin, false, true);
    await syncCompany(c, { fetcher: f });
    expect(await openJobs(c.id)).toEqual(["2"]);
    // Review R2 with M4 decision 4: closed_by_admin alone also keeps the import closed.
    await service("update jobs set archived = false, closed_by_admin = true where id = $1", [job.id]);
    await syncCompany(c, { fetcher: f });
    expect(await openJobs(c.id)).toEqual(["2"]);
  });

  it("C7: a result cut at the 400-job cap closes nothing", async () => {
    const c = await company("gh-cap", "https://boards.greenhouse.io/acme-cap");
    await syncCompany(c, { fetcher: boards({ "acme-cap": board("acme-cap", [{ id: 9001, title: "Old role", loc: "Israel" }]) }) });
    const many = Array.from({ length: 450 }, (_, i) => ({ id: i + 1, title: `Role ${i + 1}`, loc: "Haifa" }));
    const r = await syncCompany(c, { fetcher: boards({ "acme-cap": board("acme-cap", many) }) });
    expect(r).toMatchObject({ ok: true, total: 400, added: 400, closed: 0 });
    expect(await openJobs(c.id)).toContain("9001");
    // A complete result still closes what disappeared.
    const r2 = await syncCompany(c, { fetcher: boards({ "acme-cap": board("acme-cap", many.slice(0, 10)) }) });
    expect(r2.closed).toBe(391);
    expect(await openJobs(c.id)).toHaveLength(10);
  });

  it("C2: the attempt is stamped before the fetch, so a fetch that never ends leaves the company out of the next run", async () => {
    const c = await company("gh-hang", "https://boards.greenhouse.io/acme-hang");
    let stamped: { last_synced_at: Date | null; last_sync_status: string | null } | undefined;
    const hang: Fetcher = async () => {
      // Seen from another connection while the fetch is still running: the attempt is already committed.
      stamped = (await service<{ last_synced_at: Date | null; last_sync_status: string | null }>(
        "select last_synced_at, last_sync_status from companies where id = $1", [c.id])).rows[0];
      return new Promise(() => {}); // never answers; the per-call budget ends it
    };
    const r = await syncCompany(c, { fetcher: hang, budgetMs: 50 });
    expect(stamped?.last_synced_at).toBeTruthy();
    expect(stamped?.last_sync_status).toBe("error: sync did not finish");
    expect(r.ok).toBe(false);
    const due = await repo.listSyncableCompanies({ olderThanHours: 20, limit: 1000 });
    expect(due.map((x) => x.id)).not.toContain(c.id);
  });

  it("no careers URL: nothing fetched or saved", async () => {
    const c = await company("none", null);
    expect(await syncCompany(c)).toMatchObject({ ok: false, error: "no careers URL" });
  });
});

describe("syncDue and the cron route", () => {
  it("skips fresh companies and companies with sync off; budget 0 starts none", async () => {
    const due = await company("due", "https://boards.greenhouse.io/acme-due");
    const off = await company("off", "https://boards.greenhouse.io/acme-off", { sync_enabled: false });
    const fresh = await company("fresh", "https://boards.greenhouse.io/acme-fresh");
    await service("update companies set last_synced_at = now() - interval '1 hour' where id = $1", [fresh.id]);
    await service("update companies set last_synced_at = now() where id <> all($1::uuid[])", [[due.id, off.id, fresh.id]]);
    const f = boards({ "acme-due": board("acme-due", [{ id: 1, title: "A", loc: "Israel" }]) });

    const none = await syncDue({ budgetMs: 0, fetcher: f });
    expect(none).toMatchObject({ synced: 0, failed: 0, results: [] });
    expect(none.remaining).toBe(1);

    const r = await syncDue({ budgetMs: 30_000, fetcher: f });
    expect(r.results.map((x) => x.slug)).toEqual([due.slug]);
    expect(r).toMatchObject({ synced: 1, failed: 0, remaining: 0 });
    expect(await syncDue({ budgetMs: 30_000, fetcher: f })).toMatchObject({ synced: 0, remaining: 0, results: [] });
  });

  it("two concurrent claims: exactly one gets the lease", async () => {
    await service("delete from cron_leases where name = 'careers-test'");
    const got = await Promise.all([claimLease("careers-test", 60), claimLease("careers-test", 60)]);
    expect(got.filter(Boolean)).toHaveLength(1);
    await releaseLease("careers-test");
  });

  it("answers 401 without the bearer, busy while the lease is held, a summary otherwise", async () => {
    expect((await cronCareers(cronReq())).status).toBe(401);
    expect((await cronCareers(cronReq("Bearer wrong"))).status).toBe(401);
    await service("delete from cron_leases where name = 'careers'");
    const held = await claimLease("careers", 60);
    expect(held).toEqual(expect.any(String));
    const busy = await cronCareers(cronReq("Bearer int-cron-secret"));
    expect(await busy.json()).toEqual({ busy: true });
    await releaseLease("careers", held);
    await service("update companies set last_synced_at = now()");
    const ok = await cronCareers(cronReq("Bearer int-cron-secret"));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(await ok.json()).toMatchObject({ synced: 0, failed: 0, remaining: 0, results: [] });
    // The lease is released at the end, so the next run can start.
    const next = await claimLease("careers", 1);
    expect(next).toEqual(expect.any(String));
    await releaseLease("careers", next);
  });
});
