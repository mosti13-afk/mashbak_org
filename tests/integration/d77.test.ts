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

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// PLAN D77: "from my experience", one short line a member writes about their role. Other members read it on the
// profile (member_profiles); it is the member's own to write.
const viewer = vi.mocked(getViewer);
beforeEach(() => viewer.mockReset());
afterAll(closePools);

describe("role_insight", () => {
  it("a member saves it, another member reads it on the profile, and 300 characters is the limit", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    viewer.mockResolvedValue({ id: a, role: "member", status: "active" } as Profile);
    await repo.updateProfile(a, { role_insight: "In QA, ask why before how." });
    viewer.mockResolvedValue({ id: b, role: "member", status: "active" } as Profile);
    expect((await repo.getMember(a, b))?.role_insight).toBe("In QA, ask why before how.");
    await expect(service("update profiles set role_insight = $2 where id = $1", [a, "x".repeat(301)])).rejects.toThrow();
  });
});
