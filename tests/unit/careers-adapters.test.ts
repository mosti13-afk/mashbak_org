import { describe, expect, it } from "vitest";
import { fetchCareers } from "@/server/careers";
import { fixtureFetcher } from "@/server/careers/fixtures";
import type { Fetcher } from "@/server/careers/safe-fetch";

// CL-7, D2 (09-testing "careers adapters on recorded fixtures, one per platform"; docs/plans/M4.md decision 3, task A2.7).

const fx = fixtureFetcher("tests/fixtures/careers");
const run = (url: string, israelOnly = true, fetcher: Fetcher = fx) => fetchCareers(url, { israelOnly, fetcher, budgetMs: 10_000 });

const shape = {
  external_id: expect.any(String), title: expect.any(String), url: expect.stringMatching(/^https:\/\//), is_managerial: expect.any(Boolean),
};

describe("fetchCareers adapters on fixtures", () => {
  it("Greenhouse: normalized jobs, de-duplicated, Israel filter on and off, description stripped", async () => {
    const r = await run("https://boards.greenhouse.io/acme");
    expect(r).toMatchObject({ ok: true, platform: "greenhouse", company: "Acme" });
    expect(r.jobs.map((j) => j.external_id)).toEqual(["4001", "4002"]);
    expect(r.jobs[0]).toMatchObject({ ...shape, title: "Senior Backend Engineer", location: "Tel Aviv-Yafo, Israel", url: "https://boards.greenhouse.io/acme/jobs/4001" });
    expect(r.jobs[0].description).toContain("Build APIs & services.");
    expect(r.jobs[0].description).not.toMatch(/<|&lt;/);
    expect(r.jobs[1].is_managerial).toBe(true);
    const all = await run("https://boards.greenhouse.io/acme", false);
    expect(all.jobs.map((j) => j.external_id)).toEqual(["4001", "4002", "4003", "4004"]);
  });

  it("Lever: commitment and workplace type mapped", async () => {
    const r = await run("https://jobs.lever.co/acme");
    expect(r).toMatchObject({ ok: true, platform: "lever" });
    expect(r.jobs.map((j) => j.title)).toEqual(["Product Manager", "Director of Sales"]);
    expect(r.jobs[0]).toMatchObject({ ...shape, work_mode: "hybrid", job_type: "full_time", is_managerial: false });
    expect(r.jobs[1]).toMatchObject({ is_managerial: true, work_mode: "onsite" });
    const all = await run("https://jobs.lever.co/acme", false);
    expect(all.jobs.find((j) => j.title === "QA Engineer")).toMatchObject({ job_type: "part_time", work_mode: "remote" });
    expect(all.jobs.find((j) => j.title === "Contract Designer")).toMatchObject({ job_type: "contract", location: "Remote" });
  });

  it("SmartRecruiters: country=il when filtering, all postings otherwise", async () => {
    const r = await run("https://jobs.smartrecruiters.com/Acme");
    expect(r).toMatchObject({ ok: true, platform: "smartrecruiters" });
    expect(r.jobs).toHaveLength(3);
    expect(r.jobs[0]).toMatchObject({ ...shape, url: "https://jobs.smartrecruiters.com/Acme/744000001", location: "Petah Tikva, Israel" });
    expect(r.jobs[2]).toMatchObject({ location: "Yokneam, il", job_type: "contract" });
    expect((await run("https://jobs.smartrecruiters.com/Acme", false)).jobs).toHaveLength(4);
  });

  it("Ashby: secondary locations joined, remote flag", async () => {
    const r = await run("https://jobs.ashbyhq.com/acme");
    expect(r.jobs.map((j) => j.title)).toEqual(["Full Stack Engineer", "Intern, Research"]);
    expect(r.jobs[0]).toMatchObject({ ...shape, location: "Tel Aviv, Haifa" });
    expect((await run("https://jobs.ashbyhq.com/acme", false)).jobs[1]).toMatchObject({ work_mode: "remote", is_managerial: true });
  });

  it("Comeet: COMPANY_POSITIONS_DATA, active page preferred", async () => {
    const r = await run("https://www.comeet.com/jobs/acme/A1.B2C");
    expect(r).toMatchObject({ ok: true, platform: "comeet" });
    expect(r.jobs.map((j) => j.external_id)).toEqual(["A1.B01", "A1.B02"]);
    expect(r.jobs[0]).toMatchObject({ url: "https://acme.example.com/careers/?comeet_pos=A1.B01", work_mode: "hybrid" });
    expect(r.jobs[1]).toMatchObject({ is_managerial: true, work_mode: "onsite" });
  });

  it("JSON-LD: @graph and ItemList found, malformed block skipped, relative URLs resolved", async () => {
    const r = await run("https://careers.acme-example.com/jobs", false);
    expect(r).toMatchObject({ ok: true, platform: "jsonld", company: "Acme Bank" });
    expect(r.jobs.map((j) => j.external_id)).toEqual(["77", "78", "79"]);
    expect(r.jobs[0]).toMatchObject({ url: "https://careers.acme-example.com/jobs/77", location: "Nazareth, IL", is_managerial: true, description: "Branch Manager & more." });
    expect(r.jobs[1]).toMatchObject({ job_type: "part_time" });
    expect((await run("https://careers.acme-example.com/jobs")).jobs.map((j) => j.external_id)).toEqual(["77", "78"]);
  });

  it("Workday: pages until a short page, searchText Israel, Illinois dropped", async () => {
    const bodies: string[] = [];
    const spy: Fetcher = (url, init) => { if (init?.body) bodies.push(init.body); return fx(url, init); };
    const r = await run("https://acme.wd3.myworkdayjobs.com/en-US/External", true, spy);
    expect(r).toMatchObject({ ok: true, platform: "workday" });
    expect(bodies).toHaveLength(2);
    expect(JSON.parse(bodies[1])).toMatchObject({ offset: 20, limit: 20, searchText: "Israel" });
    expect(r.jobs[0]).toMatchObject({ ...shape, external_id: "R1001", url: "https://acme.wd3.myworkdayjobs.com/External/job/Israel/Engineer-1_R1001" });
    expect(r.jobs.some((j) => j.location?.includes("Chicago"))).toBe(false);
    expect(r.jobs.some((j) => j.location === "2 Locations")).toBe(false);
    const all = await run("https://acme.wd3.myworkdayjobs.com/en-US/External", false);
    expect(all.jobs).toHaveLength(23);
    expect(all.jobs.find((j) => j.external_id === "R1002")?.is_managerial).toBe(true);
    expect(all.jobs.find((j) => j.external_id === "R1003")?.job_type).toBe("part_time");
  });

  it("caps at 400 jobs and de-duplicates by external_id", async () => {
    const jobs = Array.from({ length: 450 }, (_, i) => ({ id: i % 420, title: `Job ${i}`, absolute_url: `https://boards.greenhouse.io/big/jobs/${i}`, location: { name: "Israel" } }));
    const big: Fetcher = async (url) => ({ status: 200, url, headers: {}, text: JSON.stringify({ jobs }) });
    const r = await run("https://boards.greenhouse.io/big", true, big);
    expect(r.jobs).toHaveLength(400);
    expect(new Set(r.jobs.map((j) => j.external_id)).size).toBe(400);
  });

  it("an HTTP 500 gives ok: false with the status in the error", async () => {
    const r = await run("https://boards.greenhouse.io/broken");
    expect(r).toEqual({ ok: false, platform: "greenhouse", jobs: [], error: "500 (boards-api.greenhouse.io)" });
  });

  it("unknown URLs, invalid JSON, blocked hosts, http:// and an exhausted budget fail without throwing", async () => {
    expect(await run("https://boards.greenhouse.io/nothing-here")).toMatchObject({ ok: false, error: "404 (boards-api.greenhouse.io)" });
    const bad: Fetcher = async (url) => ({ status: 200, url, headers: {}, text: "<html>" });
    expect(await run("https://jobs.lever.co/acme", true, bad)).toMatchObject({ ok: false, error: "invalid JSON (api.lever.co)" });
    expect(await run("https://careers.internal/jobs")).toMatchObject({ ok: false, error: "blocked" });
    expect(await run("http://boards.greenhouse.io/acme")).toMatchObject({ ok: false, platform: null, error: "invalid URL" });
    expect(await fetchCareers("https://boards.greenhouse.io/acme", { fetcher: fx, budgetMs: 0 })).toMatchObject({ ok: false, error: "time budget exceeded" });
  });
});
