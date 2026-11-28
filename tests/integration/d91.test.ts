import { afterAll, describe, expect, it } from "vitest";
import type { Fetcher } from "@/server/careers/safe-fetch";
import { closePools } from "@/server/db";
import { jobDescription } from "@/server/job-description";
import { service } from "./helpers";

// PLAN D91: a careers job listed without its text gets it from the job's own page the first time it is opened; the
// text is kept, a page without text is not read again for a week, and a later sync without text keeps it.
const created: string[] = [];
afterAll(async () => {
  await service("delete from jobs where id = any($1::uuid[])", [created]);
  await closePools();
});

async function careersJob(url: string) {
  const id = (await service<{ id: string }>(
    `insert into jobs (company, title, description, source, external_id, external_url, apply_url, is_open)
     values ('Acme', 'Community Manager', '', 'careers', $1, $1, $1, true) returning id`, [url])).rows[0].id;
  created.push(id);
  return id;
}
const row = async (id: string) => (await service<{ description: string; checked: boolean }>(
  "select description, description_checked_at is not null as checked from jobs where id = $1", [id])).rows[0];

describe("job text", () => {
  it("reads the job's page once and keeps the text", async () => {
    const url = `https://boards.greenhouse.io/acme/jobs/${Date.now()}`;
    const id = await careersJob(url);
    let calls = 0;
    const fetcher: Fetcher = async (u) => {
      calls++;
      return { status: 200, url: u, headers: {}, text: JSON.stringify({ id: 1, title: "Community Manager", absolute_url: url, location: { name: "Tel Aviv" }, content: "&lt;p&gt;Lead our member community.&lt;/p&gt;" }) };
    };
    const text = await jobDescription({ id, description: "", external_url: url, source: "careers" }, { fetcher });
    expect(text).toContain("Lead our member community");
    expect(await row(id)).toEqual({ description: expect.stringContaining("Lead our member community"), checked: true });
    expect(await jobDescription({ id, description: (await row(id)).description, external_url: url, source: "careers" }, { fetcher })).toContain("Lead our member community");
    expect(calls).toBe(1);
  });

  it("does not read a page without text again within a week, and leaves member jobs alone", async () => {
    const url = `https://boards.greenhouse.io/acme/jobs/${Date.now() + 1}`;
    const id = await careersJob(url);
    let calls = 0;
    const fetcher: Fetcher = async (u) => { calls++; return { status: 404, url: u, headers: {}, text: "" }; };
    expect(await jobDescription({ id, description: "", external_url: url, source: "careers" }, { fetcher })).toBeNull();
    expect(await row(id)).toEqual({ description: "", checked: true });
    const checked = new Date().toISOString();
    expect(await jobDescription({ id, description: "", external_url: url, source: "careers", description_checked_at: checked }, { fetcher })).toBeNull();
    expect(calls).toBe(1);
    expect(await jobDescription({ id, description: "", external_url: url, source: "member" }, { fetcher })).toBeNull();
    expect(calls).toBe(1);
  });
});
