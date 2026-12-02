import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// PLAN D111: the home profile bar is put away for two weeks by a cookie on the device. The action is for signed-in
// members only: a signed-out caller is sent to sign in and no cookie is set.
const h = vi.hoisted(() => ({
  viewer: null as null | { id: string; role: string; status: string },
  jar: [] as { name: string; value: string; opts: Record<string, unknown> }[],
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ set: (name: string, value: string, opts: Record<string, unknown>) => void h.jar.push({ name, value, opts }) })),
}));
// As the real session guard: no member, no action (it redirects to the sign-in page)
vi.mock("@/lib/session", () => ({
  getViewer: vi.fn(async () => h.viewer),
  requireMember: vi.fn(async (locale: string) => {
    if (!h.viewer || h.viewer.status !== "active") throw Object.assign(new Error("NEXT_REDIRECT"), { url: `/${locale}/login` });
    return h.viewer;
  }),
}));

import { PROFILE_BAR_COOKIE } from "@/lib/hints";
import { hideProfileBar } from "@/server/actions/account";
import { closePools } from "@/server/db";
import { makeMember } from "./helpers";

const form = () => {
  const f = new FormData();
  f.set("locale", "ar");
  return f;
};
const to = (p: Promise<unknown>) => p.then(() => null, (e: { url?: string }) => e?.url ?? null);

beforeEach(() => {
  h.jar.length = 0;
});
afterAll(async () => {
  await closePools();
});

describe("hideProfileBar (D111)", () => {
  it("a signed-out caller and a suspended member are sent to sign in, and no cookie is set", async () => {
    h.viewer = null;
    expect(await to(hideProfileBar(form()))).toBe("/ar/login");
    const id = await makeMember({ status: "suspended" });
    h.viewer = { id, role: "member", status: "suspended" };
    expect(await to(hideProfileBar(form()))).toBe("/ar/login");
    expect(h.jar).toEqual([]);
  });

  it("a member puts the bar away for two weeks on this device and returns to Home", async () => {
    const id = await makeMember();
    h.viewer = { id, role: "member", status: "active" };
    expect(await to(hideProfileBar(form()))).toBe("/ar/app");
    expect(h.jar).toHaveLength(1);
    expect(h.jar[0]).toMatchObject({ name: PROFILE_BAR_COOKIE, value: "1", opts: { maxAge: 14 * 24 * 60 * 60, httpOnly: true, sameSite: "lax", path: "/" } });
  });
});
