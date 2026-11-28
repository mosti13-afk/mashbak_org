import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// The mixed order of the jobs list (Mostafa, 14 Nov 2026: one company's import filled the first screens, every day
// the same). One job of each company in turn, jobs members posted recently first, the same order for the same seed.
const tag = Date.now().toString(36);
let member: string;
let companies: string[] = [];
let fresh: string;

beforeAll(async () => {
  member = await makeMember();
  vi.mocked(getViewer).mockResolvedValue({ id: member, status: "active", role: "member" } as Profile);
  companies = (await service<{ id: string }>(
    `insert into companies (slug, name) select 'mix-' || $1 || '-' || n, 'Mix Co ' || $1 || ' ' || n from generate_series(1, 3) n returning id`, [tag])).rows.map((r) => r.id);
  // Company 1's import is the newest and the largest: newest first, it fills the top of the list
  for (const [i, n] of [[0, 8], [1, 3], [2, 3]] as const) {
    await service(
      `insert into jobs (title, company, company_id, description, source, created_at)
       select 'Mix role ' || $1 || ' c' || $2::text || ' ' || g, 'Mix Co', $3::uuid, 'A role.', 'careers', now() - make_interval(hours => $2::int * 24 + 1, mins => g)
         from generate_series(1, $4::int) g`, [tag, i, companies[i], n]);
  }
  fresh = (await service<{ id: string }>(
    `insert into jobs (title, company, company_id, description, source, posted_by, created_at)
     values ('Mix role ' || $1 || ' from a member', 'Mix Co', $2::uuid, 'A role.', 'member', $3, now() - interval '2 days') returning id`, [tag, companies[0], member])).rows[0].id;
});
afterAll(async () => {
  await service("delete from jobs where company_id = any($1::uuid[])", [companies]);
  await service("delete from companies where id = any($1::uuid[])", [companies]);
  await closePools();
});

const list = (o: { mix?: string; limit?: number } = {}) => repo.listJobs({ viewerId: member, companyIds: companies, ...o });

describe("jobs list, mixed order", () => {
  it("newest first without a seed: the largest, newest import fills the top", async () => {
    const rows = await list({ limit: 6 });
    expect(rows.map((j) => j.company_id)).toEqual(Array(6).fill(companies[0]));
  });

  it("with a seed: the member's recent post first, then one job of each company in turn", async () => {
    const rows = await list({ mix: `${member}|2026-11-14` });
    expect(rows).toHaveLength(15);
    expect(rows[0].id).toBe(fresh);
    for (const round of [rows.slice(1, 4), rows.slice(4, 7), rows.slice(7, 10)]) expect(new Set(round.map((j) => j.company_id)).size).toBe(3);
    // the two smaller companies have run out: the rest is the large one
    expect(rows.slice(10).map((j) => j.company_id)).toEqual(Array(5).fill(companies[0]));
    expect(new Set(rows.map((j) => j.id)).size).toBe(15);
  });

  it("the same seed gives the same order, so Show more keeps rows in place; another day gives another order", async () => {
    const seed = `${member}|2026-11-14`;
    const all = (await list({ mix: seed })).map((j) => j.id);
    expect((await list({ mix: seed })).map((j) => j.id)).toEqual(all);
    expect((await list({ mix: seed, limit: 6 })).map((j) => j.id)).toEqual(all.slice(0, 6));
    const next = (await list({ mix: `${member}|2026-11-15` })).map((j) => j.id);
    expect(next[0]).toBe(fresh);
    expect([...next].sort()).toEqual([...all].sort());
    expect(next).not.toEqual(all);
  });

  it("a member's post older than 14 days takes its turn like any other job", async () => {
    await service("update jobs set created_at = now() - interval '20 days' where id = $1", [fresh]);
    const rows = await list({ mix: `${member}|2026-11-14` });
    expect(rows).toHaveLength(15);
    for (const round of [rows.slice(0, 3), rows.slice(3, 6), rows.slice(6, 9)]) expect(new Set(round.map((j) => j.company_id)).size).toBe(3);
  });
});
