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
  return { getViewer, requireMember: vi.fn(() => getViewer()) };
});

import { getViewer } from "@/lib/session";
import { saveProfile } from "@/server/actions/profile";
import { closePools } from "@/server/db";
import { as, makeMember, service } from "./helpers";

// PLAN D108: "I'm looking for a mentor" is saved by the member through the private part of the profile and never
// reaches another member.
const viewer = vi.mocked(getViewer);
const row = async (id: string) => (await service<Record<string, unknown>>("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile;
async function looking(id: string, fields: Record<string, string>) {
  viewer.mockResolvedValue(await row(id));
  const f = new FormData();
  f.set("locale", "en");
  f.set("section", "looking");
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  const e = (await saveProfile(f).then(() => null, (x: unknown) => x)) as { url?: string } | null;
  return e?.url;
}
const at = async (id: string) => (await service<{ t: Date | null }>("select mentee_requested_at as t from profiles where id = $1", [id])).rows[0].t;

beforeEach(() => viewer.mockReset());
afterAll(closePools);

describe("looking for a mentor (profiles.mentee_requested_at)", () => {
  it("on keeps the day it was first switched on, and off clears it", async () => {
    const me = await makeMember();
    expect(await looking(me, { mentee_request: "on" })).toBe("/en/app/profile?saved=looking");
    const first = await at(me);
    expect(first).not.toBeNull();
    await looking(me, { mentee_request: "on" });
    expect((await at(me))?.toISOString()).toBe(first?.toISOString());
    await looking(me, {});
    expect(await at(me)).toBeNull();
  });

  it("another member reads it nowhere: not the table, not the two views", async () => {
    const me = await makeMember();
    const other = await makeMember();
    await looking(me, { mentee_request: "on" });
    expect((await as(other, "select mentee_requested_at from profiles where id = $1", [me])).rows).toEqual([]);
    for (const view of ["member_profiles", "assistant_members"]) {
      const seen = await as(other, `select * from ${view} where id = $1`, [me]);
      expect(seen.rows).toHaveLength(1);
      expect(seen.fields.map((f) => f.name)).not.toContain("mentee_requested_at");
    }
  });
});
