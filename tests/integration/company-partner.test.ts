import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_ID } from "@/server/seed/demo";
import { as, expectDenied, makeMember, service } from "./helpers";

// D65: "Co-Impact partner" on companies. Admins set it; a member's "add a company" cannot; the seed and migration 0020
// mark the partners of Mostafa's list; a job carries its company's mark.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(async () => {
  await service("delete from companies where slug like 'partner-test-%'");
  await closePools();
});

describe("Co-Impact partner mark", () => {
  it("the seeded directory has the partners of the list, old rows and new ones", async () => {
    const rows = (await service<{ slug: string; is_partner: boolean }>(
      "select slug, is_partner from companies where slug = any($1::text[]) order by slug",
      [["amdocs", "discount-bank", "el-al", "hp", "nvidia", "the-phoenix", "wix"]],
    )).rows;
    expect(rows).toEqual([
      { slug: "amdocs", is_partner: true }, { slug: "discount-bank", is_partner: true }, { slug: "el-al", is_partner: true },
      { slug: "hp", is_partner: true }, { slug: "nvidia", is_partner: false }, { slug: "the-phoenix", is_partner: true }, { slug: "wix", is_partner: false },
    ]);
    expect((await service<{ n: number }>("select count(*)::int as n from companies where is_partner")).rows[0].n).toBeGreaterThanOrEqual(66);
  });

  it("an admin sets and clears it; members read it on the list and on the company", async () => {
    const slug = `partner-test-${randomUUID().slice(0, 6)}`;
    signIn(DEMO_ADMIN_ID);
    const id = await repo.upsertCompany({ slug, name: "Partner Test", is_partner: true }, DEMO_ADMIN_ID);
    const member = await makeMember();
    signIn(member);
    expect((await repo.getCompany(slug))?.is_partner).toBe(true);
    expect((await repo.listCompanies({ viewerId: member, q: "Partner Test" })).find((c) => c.id === id)?.is_partner).toBe(true);
    signIn(DEMO_ADMIN_ID);
    await repo.upsertCompany({ id, slug, name: "Partner Test" }, DEMO_ADMIN_ID);
    expect((await repo.getCompany(slug))?.is_partner).toBe(false);
  });

  it("a member's company is never a partner, through the app or straight at the table", async () => {
    const member = await makeMember();
    signIn(member);
    const slug = `partner-test-${randomUUID().slice(0, 6)}`;
    const id = await repo.upsertCompany({ slug, name: "Member Partner", is_partner: true }, member);
    expect((await service<{ is_partner: boolean }>("select is_partner from companies where id = $1", [id])).rows[0].is_partner).toBe(false);
    await expectDenied(as(member, "insert into companies (slug, name, created_by, is_partner) values ($1, 'Sneaky', $2, true)", [`partner-test-${randomUUID().slice(0, 6)}`, member]));
    await as(member, "update companies set is_partner = true where id = $1", [id]);
    expect((await service<{ is_partner: boolean }>("select is_partner from companies where id = $1", [id])).rows[0].is_partner).toBe(false);
  });

  it("a job carries its company's mark", async () => {
    const member = await makeMember();
    signIn(member);
    const amdocs = (await repo.getCompany("amdocs"))!;
    const [{ id }] = (await service<{ id: string }>(
      "insert into jobs (title, company, company_id, job_type, work_mode, description, posted_by) values ('Partner job', 'Amdocs', $1, 'full_time', 'hybrid', 'x', $2) returning id",
      [amdocs.id, member],
    )).rows;
    try {
      const job = (await repo.listJobs({ viewerId: member, companyId: amdocs.id })).find((j) => j.id === id);
      expect(job?.company_ref).toMatchObject({ slug: "amdocs", is_partner: true });
    } finally {
      await service("delete from jobs where id = $1", [id]);
    }
  });
});
