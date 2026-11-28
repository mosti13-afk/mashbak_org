import { describe, expect, it } from "vitest";
import { detect, fetchCareers, fetchJobFromLink, inIsrael, normalizeJobUrl } from "@/server/careers";
import type { Fetcher, FetchInit } from "@/server/careers/safe-fetch";

// M4 pre-merge review, careers engine (CL-7, D2, A5): C1 ReDoS, C3 Illinois, C5 link schemes, C6 malformed postings,
// C7 the 400 cap, C8 link normalisation, C11 Workday ids, C12 detection. No network: fetchers answer in memory.

const MB = 1024 * 1024;
/** Answers every request with this body (status 200). */
const page = (text: string): Fetcher => async (url) => ({ status: 200, url, headers: {}, text });
const json = (o: unknown) => page(JSON.stringify(o));
async function timed<T>(fn: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const s = performance.now();
  const value = await fn();
  return { ms: performance.now() - s, value };
}
/** JSON for a script block: "<" escaped as pages do, so a "</script>" inside a string does not end the block. */
const ldJson = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");
const ld = (job: Record<string, unknown>) => `<html><head><script type="application/ld+json">${ldJson({ "@type": "JobPosting", ...job })}</script></head></html>`;

describe("C1: adversarial 1 MB pages are read in linear time", () => {
  // Linear parsing takes a few ms per MB; the old quadratic regexes took tens of seconds, so 1 s still
  // separates them while leaving room for a loaded machine running the whole suite in parallel.
  const LIMIT = 1000;
  const cases: [string, string][] = [
    ["unclosed <style> repeated", "<style>".repeat(Math.ceil(MB / 7))],
    ["unclosed <script> repeated", "<script>".repeat(Math.ceil(MB / 8))],
    ["unclosed ld+json script repeated", '<script type="application/ld+json">'.repeat(Math.ceil(MB / 35))],
    ["repeated meta attributes, no closing >", `<meta ${"name='og:title' ".repeat(Math.ceil(MB / 16))}`],
    ["repeated meta attributes, closed", `<meta ${"name='og:title' ".repeat(Math.ceil(MB / 16))}>`],
    ["many short meta tags", "<meta name='og:title' content='x'>".repeat(Math.ceil(MB / 34))],
    ["meta with unclosed quotes", `<meta ${"a=\"".repeat(Math.ceil(MB / 3))}>`],
    ["meta attribute names without =", `<meta ${"a".repeat(1999)}>`.repeat(Math.ceil(MB / 2006))],
    ["< without >", "<".repeat(MB)],
    ["<title repeated", "<title".repeat(Math.ceil(MB / 6))],
    ["<script open tags without >", "<script ".repeat(Math.ceil(MB / 8))],
    ["Comeet data without the closing ];", `COMPANY_POSITIONS_DATA = [${"{".repeat(MB)}`],
    ["Comeet name repeated", "COMPANY_POSITIONS_DATA".repeat(Math.ceil(MB / 22))],
  ];

  it.each(cases)("job from link: %s", async (_name, body) => {
    const { ms } = await timed(() => fetchJobFromLink("https://careers.example.com/jobs/1", { fetcher: page(body) }));
    expect(ms).toBeLessThan(LIMIT);
  });

  it.each(cases)("careers import (JSON-LD and Comeet): %s", async (_name, body) => {
    const a = await timed(() => fetchCareers("https://careers.example.com/jobs", { fetcher: page(body), budgetMs: 5_000 }));
    const b = await timed(() => fetchCareers("https://www.comeet.com/jobs/acme/A1.B2C", { fetcher: page(body), budgetMs: 5_000 }));
    expect(a.ms).toBeLessThan(LIMIT);
    expect(b.ms).toBeLessThan(LIMIT);
  });

  it.each([
    ["unclosed <style>", "<style>".repeat(Math.ceil(MB / 7))],
    ["newlines between long space runs", `\n${" ".repeat(MB / 2)}\n${" ".repeat(MB / 2)}`],
    ["<br followed by spaces", `<br${" ".repeat(MB)}`],
    ["< without >", "<".repeat(MB)],
  ])("descriptions in JSON-LD, the og fallback and API content: %s", async (_name, evil) => {
    const ldPage = await timed(() => fetchJobFromLink("https://careers.example.com/jobs/1", { fetcher: page(ld({ title: "Engineer", description: evil })) }));
    const og = await timed(() => fetchJobFromLink("https://careers.example.com/jobs/2", {
      fetcher: page(`<meta property="og:title" content="Engineer"><meta name="description" content="${evil.replace(/"/g, "")}">`),
    }));
    const api = await timed(() => fetchCareers("https://boards.greenhouse.io/acme", {
      fetcher: json({ jobs: [{ id: 1, title: "Engineer", absolute_url: "https://boards.greenhouse.io/acme/jobs/1", location: { name: "Haifa" }, content: evil }] }),
    }));
    for (const r of [ldPage, og, api]) expect(r.ms).toBeLessThan(LIMIT);
    const r = api;
    expect(r.value.ok).toBe(true);
    expect((r.value.jobs[0].description ?? "").length).toBeLessThanOrEqual(6000);
  });

  it("a 3 MB page is cut at 2 MB, not refused: a JobPosting near the top is still read", async () => {
    const body = ld({ title: "Risk Analyst", jobLocation: { address: { addressLocality: "Tel Aviv", addressCountry: "IL" } } }) + "x".repeat(3 * MB);
    const { ms, value } = await timed(() => fetchJobFromLink("https://careers.example.com/jobs/3", { fetcher: page(body) }));
    expect(ms).toBeLessThan(LIMIT);
    expect(value).toMatchObject({ title: "Risk Analyst", location: "Tel Aviv, IL" });
  });

  it("the rewritten parsers keep their results: script blocks dropped, meta attributes in any order, entities", async () => {
    const html = `<head><title>Fallback</title><meta content='Data &amp; AI Lead' property="og:title"/><meta name=description content=Short>
      <meta property="og:site_name" content="Acme"></head>`;
    expect(await fetchJobFromLink("https://careers.example.com/jobs/4", { fetcher: page(html) })).toMatchObject({
      title: "Data & AI Lead", description: "Short", company: "Acme", is_managerial: true,
    });
    const desc = "<p>Build things.</p><style>p{color:red}</style><script>alert(1)</script><ul><li>Node</li></ul>\n\n\n\nEnd";
    const r = await fetchJobFromLink("https://careers.example.com/jobs/5", { fetcher: page(ld({ title: "Engineer", description: desc })) });
    expect(r?.description).toBe("Build things.\n Node\n\nEnd"); // same as the old regex chain
  });
});

describe("C3: the Israel filter never takes Illinois for Israel", () => {
  it.each(["Chicago, IL", "Chicago, IL 60601", "IL 60601", "Springfield, IL", "Chicago, IL 60601-1234", "Austin, TX; IL", "Remote, Chicago, IL", "Peoria IL"])(
    "%j fails", (loc) => expect(inIsrael(loc)).toBe(false));
  it.each(["IL", "ISR", "Remote, ISR", "ISR - Remote", "Remote - IL", "Hybrid, IL", "IL (Remote)", "Haifa, IL", "Tel Aviv, IL", "Israel, IL", "Nazareth, IL 1610000"])(
    "%j passes", (loc) => expect(inIsrael(loc)).toBe(true));
  it("a location that is not a string counts as none", () => {
    expect(inIsrael(["Haifa"])).toBe(true);
    expect(inIsrael({ name: "Chicago, IL" })).toBe(true);
  });
});

describe("C5, C6, C11: untrusted posting data", () => {
  it("one malformed posting is skipped, never the whole sync; non-strings are coerced; postings without an id are dropped", async () => {
    const r = await fetchCareers("https://boards.greenhouse.io/acme", { israelOnly: false, fetcher: json({ jobs: [
      { id: 1, title: "Backend Engineer", absolute_url: "https://boards.greenhouse.io/acme/jobs/1", location: { name: "Haifa" }, content: "<p>Hi</p>" },
      { id: 2, title: { en: "Object title" }, absolute_url: "https://boards.greenhouse.io/acme/jobs/2" },
      null, 5, "text",
      { id: 3, title: "Data Analyst", absolute_url: 42, location: { name: ["Haifa"] }, content: 7, updated_at: { x: 1 } },
      { title: "No id", absolute_url: "https://boards.greenhouse.io/acme/jobs/9" },
      { id: null, title: "Null id" },
    ], company_name: 5 }) });
    expect(r.ok).toBe(true);
    expect(r.jobs.map((j) => [j.external_id, j.title])).toEqual([["1", "Backend Engineer"], ["3", "Data Analyst"]]);
    expect(r.jobs[1]).toMatchObject({ location: null, description: "7", url: "https://boards.greenhouse.io/acme" });
    expect(r.jobs.some((j) => j.external_id === "undefined")).toBe(false);
  });

  it("a non-array or null answer is an empty result, not a crash", async () => {
    for (const body of [{ jobs: { a: 1 } }, null, { jobs: "x" }]) {
      expect(await fetchCareers("https://boards.greenhouse.io/acme", { fetcher: json(body) })).toMatchObject({ ok: true, jobs: [] });
    }
    expect(await fetchCareers("https://jobs.lever.co/acme", { fetcher: json({ not: "a list" }) })).toMatchObject({ ok: true, jobs: [] });
    expect(await fetchCareers("https://jobs.lever.co/acme", { israelOnly: false, fetcher: json([
      { id: "a", text: "QA Engineer", hostedUrl: "https://jobs.lever.co/acme/a", createdAt: 1e20, categories: { allLocations: "Haifa", commitment: 3 } },
      { id: "b", text: "Designer", hostedUrl: "https://jobs.lever.co/acme/b", categories: null },
    ]) })).toMatchObject({ ok: true, jobs: [{ external_id: "a", posted_at: null, job_type: "full_time" }, { external_id: "b" }] });
  });

  it("javascript:, data: and other non-http links fall back to the careers page", async () => {
    const html = `<script type="application/ld+json">${ldJson({ "@graph": [
      { "@type": "JobPosting", title: "One", identifier: "1", url: "javascript:alert(document.cookie)" },
      { "@type": "JobPosting", title: "Two", identifier: "2", url: "data:text/html,<script>alert(1)</script>" },
      { "@type": "JobPosting", title: "Three", identifier: "3", url: "/jobs/3" },
      { "@type": "JobPosting", title: "Four", identifier: { value: 4 }, url: "http://careers.example.com/jobs/4" },
    ] })}</script>`;
    const r = await fetchCareers("https://careers.example.com/jobs", { israelOnly: false, fetcher: page(html) });
    expect(r.jobs.map((j) => [j.external_id, j.url])).toEqual([
      ["1", "https://careers.example.com/jobs"], ["2", "https://careers.example.com/jobs"],
      ["3", "https://careers.example.com/jobs/3"], ["4", "http://careers.example.com/jobs/4"],
    ]);
    const gh = await fetchCareers("https://boards.greenhouse.io/acme", { israelOnly: false, fetcher: json({ jobs: [
      { id: 1, title: "A", absolute_url: "javascript:alert(1)" }, { id: 2, title: "B", absolute_url: "vbscript:x" },
    ] }) });
    expect(gh.jobs.map((j) => j.url)).toEqual(["https://boards.greenhouse.io/acme", "https://boards.greenhouse.io/acme"]);
  });

  it("Workday: an empty first bullet field falls back to the path; a posting without a path is skipped", async () => {
    const r = await fetchCareers("https://acme.wd3.myworkdayjobs.com/External", { israelOnly: false, fetcher: json({ total: 4, jobPostings: [
      { title: "Engineer", externalPath: "/job/Haifa/Engineer_R1", bulletFields: [""] },
      { title: "Analyst", externalPath: "/job/Haifa/Analyst_R2", bulletFields: ["R2"] },
      { title: "Designer", externalPath: "/job/Haifa/Designer_R3", bulletFields: "R3" },
      { title: "No path", bulletFields: ["R4"] },
    ] }) });
    expect(r.jobs.map((j) => j.external_id)).toEqual(["/job/Haifa/Engineer_R1", "R2", "/job/Haifa/Designer_R3"]);
  });
});

describe("C7: a result cut at the 400-job cap is marked truncated", () => {
  const board = (n: number) => json({ jobs: Array.from({ length: n }, (_, i) => ({ id: i + 1, title: `Job ${i + 1}`, absolute_url: `https://boards.greenhouse.io/acme/jobs/${i + 1}`, location: { name: "Haifa" } })) });

  it("Greenhouse with 450 Israeli jobs: 400 kept, truncated; with 400: not truncated", async () => {
    expect(await fetchCareers("https://boards.greenhouse.io/acme", { fetcher: board(450) })).toMatchObject({ ok: true, truncated: true, jobs: expect.any(Array) });
    expect((await fetchCareers("https://boards.greenhouse.io/acme", { fetcher: board(450) })).jobs).toHaveLength(400);
    expect(await fetchCareers("https://boards.greenhouse.io/acme", { fetcher: board(400) })).toMatchObject({ truncated: false });
  });

  it("Workday paging that stops at the cap with more postings left is truncated; a short last page is not", async () => {
    let calls = 0;
    const endless: Fetcher = async (url, init?: FetchInit) => {
      calls++;
      const offset = JSON.parse(init?.body ?? "{}").offset as number;
      const jobPostings = Array.from({ length: 20 }, (_, i) => ({ title: `Job ${offset + i}`, externalPath: `/job/Haifa/J${offset + i}`, bulletFields: [`R${offset + i}`] }));
      return { status: 200, url, headers: {}, text: JSON.stringify({ total: 1000, jobPostings }) };
    };
    const r = await fetchCareers("https://acme.wd3.myworkdayjobs.com/External", { fetcher: endless });
    expect(r).toMatchObject({ ok: true, truncated: true });
    expect(r.jobs).toHaveLength(400);
    expect(calls).toBe(20);
    const short = await fetchCareers("https://acme.wd3.myworkdayjobs.com/External", { fetcher: json({ total: 1, jobPostings: [{ title: "Engineer", externalPath: "/job/Haifa/E" }] }) });
    expect(short).toMatchObject({ ok: true, truncated: false, jobs: [{ external_id: "/job/Haifa/E" }] });
  });
});

describe("C8: normalizeJobUrl", () => {
  it.each([
    ["https://Boards.Greenhouse.IO/acme/jobs/1001", "https://boards.greenhouse.io/acme/jobs/1001"],
    ["https://boards.greenhouse.io/acme/jobs/1001/", "https://boards.greenhouse.io/acme/jobs/1001"],
    ["https://boards.greenhouse.io/acme/jobs/1001#apply", "https://boards.greenhouse.io/acme/jobs/1001"],
    ["https://boards.greenhouse.io/acme/jobs/1001?gh_src=abc&utm_source=li&utm_medium=x", "https://boards.greenhouse.io/acme/jobs/1001"],
    ["https://jobs.lever.co/acme/abc-1/?lever-source=LinkedIn&lever-origin=applied", "https://jobs.lever.co/acme/abc-1"],
    ["https://careers.acme.com/job?id=7&utm_campaign=x&fbclid=1", "https://careers.acme.com/job?id=7"],
    ["https://boards.greenhouse.io/acme?gh_jid=1001", "https://boards.greenhouse.io/acme?gh_jid=1001"],
    ["  https://careers.acme.com/  ", "https://careers.acme.com/"],
    ["https://boards.greenhouse.io/e2e-mashbak/jobs/1001?p=desktop", "https://boards.greenhouse.io/e2e-mashbak/jobs/1001?p=desktop"],
  ])("%s -> %s", (raw, want) => expect(normalizeJobUrl(raw)).toBe(want));

  it("spellings of the same link agree", () => {
    const a = normalizeJobUrl("https://Jobs.Lever.co/acme/abc-1/?utm_source=x#top");
    expect(a).toBe(normalizeJobUrl("https://jobs.lever.co/acme/abc-1"));
  });
});

describe("C12: detection", () => {
  it.each(["http://boards.greenhouse.io/acme", "http://careers.example.com/jobs"])("http %s is not a careers source", (u) => expect(detect(u)).toBeNull());
  it("hosts that only end in an ATS name are plain JSON-LD sites", () => {
    expect(detect("https://evilmyworkdayjobs.com/External")?.platform).toBe("jsonld");
    expect(detect("https://notsmartrecruiters.com/Acme")?.platform).toBe("jsonld");
    expect(detect("https://acme.wd3.myworkdayjobs.com/External")?.platform).toBe("workday");
    expect(detect("https://smartrecruiters.com/Acme")?.platform).toBe("smartrecruiters");
  });
});
