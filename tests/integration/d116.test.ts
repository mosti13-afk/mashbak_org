import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// D116 (UI-31): an on/off setting in admin Settings is a switch whose "true" or "false" goes through saveSettingJson
// and is stored as a JSON boolean. requireAdmin runs for real: the session claims and request headers are the mocks.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()), cookies: vi.fn(async () => ({ get: () => undefined })) }));
vi.mock("@/server/auth/session", () => ({ readSessionClaims: vi.fn(async () => null) }));

import { readSessionClaims } from "@/server/auth/session";
import { saveSettingJson } from "@/server/actions/admin";
import { closePools } from "@/server/db";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

const claims = vi.mocked(readSessionClaims);
const signIn = (id: string | null) => claims.mockResolvedValue(id ? ({ sub: id, sv: 1 } as Awaited<ReturnType<typeof readSessionClaims>>) : null);
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries({ locale: "ar", ...o })) f.set(k, v); return f; };
async function redirected(p: Promise<unknown>): Promise<string> {
  const e = (await p.then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url, "expected a redirect").toBeTruthy();
  return e!.url!;
}
const stored = async () => (await service<{ value: unknown }>("select value from site_settings where key = 'COMING_EVENT'")).rows[0]?.value;

let t0: Date;
let before: unknown;
beforeAll(async () => { t0 = await dbNow(); before = await stored(); });
beforeEach(() => claims.mockReset());
afterAll(async () => {
  if (before === undefined) await service("delete from site_settings where key = 'COMING_EVENT'");
  else await service("update site_settings set value = $1 where key = 'COMING_EVENT'", [JSON.stringify(before)]);
  await cleanupSince(t0);
  await closePools();
});

describe("the COMING_EVENT switch (D116)", () => {
  it("an admin saves off and on, stored as a JSON boolean", async () => {
    const admin = await makeMember({ role: "admin" });
    signIn(admin);
    expect(await redirected(saveSettingJson(form({ key: "COMING_EVENT", value: "false" })))).toContain("saved=1");
    expect(await stored()).toBe(false);
    expect(await redirected(saveSettingJson(form({ key: "COMING_EVENT", value: "true" })))).toContain("saved=1");
    expect(await stored()).toBe(true);
  });
  it("a member, another member and a signed-out caller cannot change it", async () => {
    const was = await stored();
    signIn(await makeMember());
    await redirected(saveSettingJson(form({ key: "COMING_EVENT", value: was === true ? "false" : "true" })));
    signIn(null);
    await redirected(saveSettingJson(form({ key: "COMING_EVENT", value: was === true ? "false" : "true" })));
    expect(await stored()).toBe(was);
  });
  it("anything but true or false is refused", async () => {
    signIn(await makeMember({ role: "admin" }));
    expect(await redirected(saveSettingJson(form({ key: "COMING_EVENT", value: "\"yes\"" })))).toContain("error=");
  });
});
