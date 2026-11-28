import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.hoisted(() => { process.env.CAREERS_FIXTURES = "tests/fixtures/careers"; });
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => {
  const getViewer = vi.fn();
  return { getViewer, requireMember: vi.fn(() => getViewer()), requireAdmin: vi.fn(() => getViewer()) };
});

import { getViewer } from "@/lib/session";
import { addCompany, createJob } from "@/server/actions/jobs";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// M4 pre-merge review on the member actions (A5, D2): C4 member careers links wait for an admin, C8 one spelling per
// shared job link. MASHBAK_TEST_DB=mashbak_test_a3; fixture fetcher only.

const viewer = vi.mocked(getViewer);
const tag = Date.now().toString(36);
let member = "";
let admin = "";
const signIn = async (id: string) => viewer.mockResolvedValue((await service("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile);
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ locale: "ar", ...o })) f.set(k, v);
  return f;
};
async function redirected(p: Promise<unknown>): Promise<string> {
  const e = (await p.then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url, "expected a redirect").toBeTruthy();
  return e!.url!;
}

beforeAll(async () => {
  member = await makeMember({ name: "Link Sharer" });
  admin = await makeMember({ role: "admin", name: "Careers Approver" });
  await service("delete from rate_limits where key like 'company:add:%'");
});
afterAll(async () => {
  await service("delete from jobs where title like $1", [`%${tag}%`]);
  await service("delete from jobs where company_id in (select id from companies where name like $1)", [`%${tag}%`]);
  await service("delete from companies where name like $1", [`%${tag}%`]);
  await closePools();
});

describe("C4: a member-added careers page waits for an admin", () => {
  it("member: saved with sync off and nothing imported; admin: sync on and the first import runs", async () => {
    await signIn(member);
    await redirected(addCompany(form({ name: `Member Co ${tag}`, careers_url: "https://boards.greenhouse.io/acme" })));
    const [m] = (await service<{ id: string; sync_enabled: boolean; last_synced_at: Date | null; careers_url: string | null }>(
      "select id, sync_enabled, last_synced_at, careers_url from companies where name = $1", [`Member Co ${tag}`])).rows;
    // The link the member gave is kept for the admin's review; sync stays off until an admin switches it on.
    expect(m).toMatchObject({ sync_enabled: false, last_synced_at: null, careers_url: "https://boards.greenhouse.io/acme" });
    expect((await service("select 1 from jobs where company_id = $1", [m.id])).rows).toHaveLength(0);

    await signIn(admin);
    await redirected(addCompany(form({ name: `Admin Co ${tag}`, careers_url: "https://boards.greenhouse.io/acme" })));
    const [a] = (await service<{ id: string; sync_enabled: boolean; last_sync_status: string | null }>(
      "select id, sync_enabled, last_sync_status from companies where name = $1", [`Admin Co ${tag}`])).rows;
    expect(a).toMatchObject({ sync_enabled: true, last_sync_status: "ok (greenhouse)" });
    expect((await service("select 1 from jobs where company_id = $1 and is_open", [a.id])).rows.length).toBeGreaterThan(0);
  });

  it("member: a careers link that is not https is refused and no company is saved", async () => {
    await signIn(member);
    expect(await redirected(addCompany(form({ name: `Plain Co ${tag}`, careers_url: "http://boards.greenhouse.io/acme" })))).toBe("/ar/app/companies?error=careers");
    expect((await service("select 1 from companies where name = $1", [`Plain Co ${tag}`])).rows).toHaveLength(0);
  });
});

describe("C8: shared job links are normalised before save and lookup", () => {
  const job = (external_url: string) => form({
    title: `Shared role ${tag}`, company: `Link Co ${tag}`, job_type: "full_time", work_mode: "hybrid",
    description: "A role shared from a link for the review test.", external_url,
  });

  it("saves the clean link; the same link with tracking, a fragment, another host case or a trailing slash lands on it", async () => {
    await signIn(member);
    // A board this file never imports (the C4 test imports acme, whose job 4001 would already match).
    const clean = `https://boards.greenhouse.io/review-${tag}/jobs/4001`;
    const posted = await redirected(createJob(job(`https://Boards.Greenhouse.io/review-${tag}/jobs/4001/?utm_source=x&gh_src=y#apply`)));
    expect(posted).toMatch(/\/ar\/app\/jobs\/[0-9a-f-]{36}\?posted=1$/);
    const id = posted.match(/jobs\/([0-9a-f-]{36})/)![1];
    const [row] = (await service<{ external_url: string; apply_url: string }>("select external_url, apply_url from jobs where id = $1", [id])).rows;
    expect(row).toEqual({ external_url: clean, apply_url: clean });

    for (const again of [clean, `${clean}/`, `https://BOARDS.greenhouse.io/review-${tag}/jobs/4001?utm_medium=li`]) {
      expect(await redirected(createJob(job(again)))).toBe(`/ar/app/jobs/${id}?exists=1`);
    }
    expect((await service("select 1 from jobs where title = $1", [`Shared role ${tag}`])).rows).toHaveLength(1);
  });

  it("a link saved before normalisation (raw spelling) is still found", async () => {
    await signIn(member);
    const raw = `https://careers.acme-example.com/jobs/${tag}/`;
    const { rows } = await service<{ id: string }>(
      "insert into jobs (title, company, description, external_url, apply_url, source, posted_by, is_open) values ($1, $2, 'Legacy row', $3, $3, 'link', $4, true) returning id",
      [`Legacy role ${tag}`, `Link Co ${tag}`, raw, member]);
    expect(await redirected(createJob(job(raw)))).toBe(`/ar/app/jobs/${rows[0].id}?exists=1`);
  });
});
