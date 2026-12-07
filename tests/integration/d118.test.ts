import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ set: vi.fn(), get: vi.fn() })) }));
vi.mock("@/lib/session", () => {
  const getViewer = vi.fn();
  return { getViewer, requireMember: vi.fn(() => getViewer()) };
});

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { answerCvShare } from "@/server/actions/account";
import { saveProfile } from "@/server/actions/profile";
import { memberDetail } from "@/server/admin/member-detail";
import { closePools } from "@/server/db";
import { as, makeMember, service } from "./helpers";

// PLAN D118 (Mostafa, 7 Dec 2026: "ask them once ... We don't have to ask them every time"): the member's one-time
// consent that the team may pass the CV to a partner company for a specific job. Home records it once; the profile's
// CV part changes it; admins read it; no other member does.
const viewer = vi.mocked(getViewer);
const row = async (id: string) => (await service<Record<string, unknown>>("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile;
const consent = async (id: string) => (await service<{ s: boolean | null; t: Date | null }>("select cv_share as s, cv_share_at as t from profiles where id = $1", [id])).rows[0];
async function run(action: (f: FormData) => Promise<void>, id: string, fields: Record<string, string>) {
  viewer.mockResolvedValue(await row(id));
  const f = new FormData();
  f.set("locale", "en");
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  const e = (await action(f).then(() => null, (x: unknown) => x)) as { url?: string } | null;
  return e?.url;
}
const answer = (id: string, a: string) => run(answerCvShare, id, { answer: a });
const contact = (id: string, fields: Record<string, string>) => run(saveProfile, id, { section: "contact", ...fields });

beforeEach(() => viewer.mockReset());
afterAll(closePools);

describe("CV consent, asked once (profiles.cv_share)", () => {
  it("Home records the first answer with its time; a card sent again does not change it", async () => {
    const me = await makeMember();
    expect((await consent(me)).s).toBeNull();
    expect(await answer(me, "yes")).toBe("/en/app?cvShare=yes");
    const first = await consent(me);
    expect(first.s).toBe(true);
    expect(first.t).not.toBeNull();
    // sent again from an old tab: nothing changes, and no "Done" notice claims it did
    expect(await answer(me, "no")).toBe("/en/app");
    expect(await consent(me)).toEqual(first);
  });

  it("a no is recorded the same way", async () => {
    const me = await makeMember();
    expect(await answer(me, "no")).toBe("/en/app?cvShare=no");
    expect((await consent(me)).s).toBe(false);
  });

  it("anything but yes or no is not an answer", async () => {
    const me = await makeMember();
    expect(await answer(me, "maybe")).toBe("/en/app");
    expect((await consent(me)).s).toBeNull();
  });

  it("the profile switch records a change only, so saving a phone is never taken as a no", async () => {
    const me = await makeMember();
    expect(await contact(me, { cv_share_shown: "1", cv_share_was: "" })).toBe("/en/app/profile?saved=contact");
    expect((await consent(me)).s).toBeNull();
    await contact(me, { cv_share_shown: "1", cv_share_was: "", cv_share: "on" });
    const on = await consent(me);
    expect(on.s).toBe(true);
    await contact(me, { cv_share_shown: "1", cv_share_was: "1", cv_share: "on" });
    expect(await consent(me)).toEqual(on);
    await contact(me, { cv_share_shown: "1", cv_share_was: "1" });
    expect((await consent(me)).s).toBe(false);
    // a form that did not show the switch leaves it alone
    await contact(me, { cv_share: "on" });
    expect((await consent(me)).s).toBe(false);
  });

  it("a form opened before a Yes on Home (another tab) does not turn it into a No", async () => {
    const me = await makeMember();
    const form = { cv_share_shown: "1", cv_share_was: "" }; // the form showed "not answered", switch off
    await answer(me, "yes");
    await contact(me, form);
    expect((await consent(me)).s).toBe(true);
    // nor does a form that showed Yes, switched off, overwrite a No given since
    await service("update profiles set cv_share = false where id = $1", [me]);
    await contact(me, { cv_share_shown: "1", cv_share_was: "1" });
    expect((await consent(me)).s).toBe(false);
  });

  it("the member's own profile patch cannot set it (server-only, like its time), and no other member reads it", async () => {
    const me = await makeMember();
    const other = await makeMember();
    await repo.updateProfile(me, { cv_share: true, cv_share_at: "2020-01-01T00:00:00Z", bio: "x" } as unknown as Parameters<typeof repo.updateProfile>[1]);
    expect((await consent(me)).s).toBeNull();
    // nor the member's own database login: the trigger refuses it (a consent is a record)
    await expect(as(me, "update profiles set cv_share = true where id = $1", [me])).rejects.toMatchObject({ code: "42501" });
    await expect(as(me, "update profiles set cv_share_at = now() where id = $1", [me])).rejects.toMatchObject({ code: "42501" });
    await answer(me, "yes");
    expect((await as(other, "select cv_share from profiles where id = $1", [me])).rows).toEqual([]);
    for (const view of ["member_profiles", "assistant_members"]) {
      const seen = await as(other, `select * from ${view} where id = $1`, [me]);
      expect(seen.rows).toHaveLength(1);
      expect(seen.fields.map((f) => f.name)).not.toContain("cv_share");
    }
  });

  it("admins see the CV and the consent with its date on the member page", async () => {
    const admin = await makeMember({ role: "admin" });
    const me = await makeMember();
    await service("update profiles set cv_url = 'https://example.com/cv.pdf' where id = $1", [me]);
    let d = await memberDetail(admin, me);
    expect(d).toMatchObject({ has_cv: true, cv_share: null, cv_share_at: null });
    await answer(me, "no");
    d = await memberDetail(admin, me);
    expect(d?.cv_share).toBe(false);
    expect(typeof d?.cv_share_at).toBe("string");
  });
});
