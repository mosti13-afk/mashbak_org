import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { as, makeMember, service } from "./helpers";

// PLAN D108: "I'm looking for a mentor" is saved by the member and never reaches another member.
const viewer = vi.mocked(getViewer);
beforeEach(() => viewer.mockReset());
afterAll(closePools);

describe("looking for a mentor (profiles.mentee_requested_at)", () => {
  it("the member switches it on and off; another member cannot read it", async () => {
    const me = await makeMember();
    const other = await makeMember();
    viewer.mockResolvedValue({ id: me } as Profile);
    const at = "2026-12-02T10:00:00.000Z";
    await repo.updateProfile(me, { mentee_requested_at: at });
    expect((await service<{ t: Date | null }>("select mentee_requested_at as t from profiles where id = $1", [me])).rows[0].t?.toISOString()).toBe(at);

    expect((await as(other, "select mentee_requested_at from profiles where id = $1", [me])).rows).toEqual([]);
    const seen = await as(other, "select * from member_profiles where id = $1", [me]);
    expect(seen.fields.map((f) => f.name)).not.toContain("mentee_requested_at");

    await repo.updateProfile(me, { mentee_requested_at: null });
    expect((await service<{ t: Date | null }>("select mentee_requested_at as t from profiles where id = $1", [me])).rows[0].t).toBeNull();
  });
});
