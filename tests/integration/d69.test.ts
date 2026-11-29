import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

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
import { createAsk } from "@/server/actions/asks";
import { setJobSearch } from "@/server/actions/profile";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// PLAN D69 (Mostafa, 15 Nov 2026): a post is always a help request, and "are you open to job offers?" is yes or no.
const viewer = vi.mocked(getViewer);
const signIn = (id: string) => viewer.mockResolvedValue({ id, role: "member", status: "active" } as Profile);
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
const jobSearch = async (id: string) => (await service<{ job_search: string | null }>("select job_search from profiles where id = $1", [id])).rows[0].job_search;

beforeEach(() => viewer.mockReset());
afterAll(closePools);

describe("help requests only", () => {
  it("a post sent as an offer (an old page, a hand-made form) is stored as a help request", async () => {
    const a = await makeMember();
    signIn(a);
    await redirected(createAsk({ error: null, values: null, n: 0 }, form({ kind: "offer", title: "I can review CVs for juniors" })));
    expect((await service<{ kind: string }>("select kind from asks where member_id = $1", [a])).rows).toEqual([{ kind: "ask" }]);
  });
});

describe("open to job offers: yes, yes for an exceptional opportunity, or no (D69, D104)", () => {
  it("saves the three answers, goes back to the page the question was on, and ignores any other answer", async () => {
    const a = await makeMember();
    await service("update profiles set job_search = null where id = $1", [a]);
    signIn(a);
    expect(await redirected(setJobSearch(form({ job_search: "sometimes" })))).toBe("/ar/app");
    expect(await jobSearch(a)).toBeNull();
    // the middle answer is back (D104): it is saved again
    expect(await redirected(setJobSearch(form({ job_search: "maybe" })))).toBe("/ar/app");
    expect(await jobSearch(a)).toBe("maybe");
    expect(await redirected(setJobSearch(form({ job_search: "no", back: "jobs" })))).toBe("/ar/app/jobs");
    expect(await jobSearch(a)).toBe("no");
    expect(await redirected(setJobSearch(form({ job_search: "yes" })))).toBe("/ar/app");
    expect(await jobSearch(a)).toBe("yes");
  });

  it("migration 0023 turns the old \"only something exceptional\" into yes and leaves the other answers", async () => {
    const [maybe, no, none] = [await makeMember(), await makeMember(), await makeMember()];
    await service("update profiles set job_search = 'maybe' where id = $1", [maybe]);
    await service("update profiles set job_search = 'no' where id = $1", [no]);
    await service("update profiles set job_search = null where id = $1", [none]);
    await service(readFileSync("db/migrations/0023_job_search_yes_no.sql", "utf8"));
    expect([await jobSearch(maybe), await jobSearch(no), await jobSearch(none)]).toEqual(["yes", "no", null]);
  });
});
