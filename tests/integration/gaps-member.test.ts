import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { DELETE as removeAvatar, POST as uploadAvatar } from "@/app/api/upload/avatar/route";
import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Design and docs gaps, member area: M4 "Where a member can help" filters in SQL, M5 the directory search matches help
// offers and interests, M6 a member removes their profile photo, M9 the directory takes a row limit. getViewer is
// mocked; RLS decides the rest. Everything this file creates is removed again (later files count the seed).

const viewer = vi.mocked(getViewer);
const tag = `gapm${Date.now().toString(36)}`;
const made: string[] = [];
const member = async (name: string) => {
  const id = await makeMember({ name });
  made.push(id);
  return id;
};
const loadProfile = async (id: string) => (await service("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile;
const signIn = async (id: string | null) => viewer.mockResolvedValue(id ? await loadProfile(id) : null);
const uploads = () => path.resolve(process.env.UPLOADS_DIR!);

beforeEach(() => viewer.mockReset());
afterAll(async () => {
  await service("delete from jobs where title like $1", [`${tag}%`]);
  await service("delete from companies where slug like $1", [`${tag}%`]);
  await service("delete from rate_limits where key = any($1::text[])", [made.map((id) => `upload:${id}`)]);
  await service("delete from users where id = any($1::uuid[])", [made]);
  for (const id of made) rmSync(path.join(uploads(), "avatars", id), { recursive: true, force: true });
  await closePools();
});

describe("M4: listJobs({ withInsiders }) filters in SQL", () => {
  it("returns only jobs with at least one insider, also one that falls outside a small limit without the filter", async () => {
    const [me, insider, closed] = [await member("Jobs Viewer"), await member("Jobs Insider"), await member("Jobs Closed")];
    const company = async (key: string) =>
      (await service<{ id: string }>("insert into companies (slug, name, sync_enabled) values ($1, $2, false) returning id", [`${tag}-${key}`, `${tag} ${key}`])).rows[0].id;
    const [withCo, emptyCo, closedCo, mineCo] = [await company("with"), await company("empty"), await company("closed"), await company("mine")];
    await service("update profiles set company_id = $2, open_to_referrals = true where id = $1", [insider, withCo]);
    await service("update profiles set company_id = $2, open_to_referrals = false where id = $1", [closed, closedCo]);
    await service("update profiles set company_id = $2, open_to_referrals = true where id = $1", [me, mineCo]);
    const job = (key: string, companyId: string | null, age: string) =>
      service("insert into jobs (title, company, company_id, description, source, created_at) values ($1, $2, $3, 'A role for the gaps test.', 'member', now() - $4::interval)",
        [`${tag} ${key}`, `${tag} co`, companyId, age]);
    await job("old with insider", withCo, "20 days");
    await job("nobody there 1", emptyCo, "3 minutes");
    await job("nobody there 2", emptyCo, "2 minutes");
    await job("referrals off", closedCo, "1 minute");
    await job("only the viewer", mineCo, "30 seconds");
    await job("no company", null, "10 seconds");

    await signIn(me);
    expect(await repo.listJobs({ viewerId: me, q: tag })).toHaveLength(6);
    const help = await repo.listJobs({ viewerId: me, q: tag, withInsiders: true });
    expect(help.map((j) => j.title)).toEqual([`${tag} old with insider`]);
    expect(help[0].insiders_count).toBe(1);

    // The 20-day-old job is not among the newest two, but the filter runs before the limit.
    expect((await repo.listJobs({ viewerId: me, q: tag, limit: 2 })).map((j) => j.title)).toEqual([`${tag} no company`, `${tag} only the viewer`]);
    expect((await repo.listJobs({ viewerId: me, q: tag, limit: 2, withInsiders: true })).map((j) => j.title)).toEqual([`${tag} old with insider`]);

    // Same rows as filtering on insiders_count, over the seed too.
    const all = await repo.listJobs({ viewerId: me, limit: 500 });
    const filtered = await repo.listJobs({ viewerId: me, limit: 500, withInsiders: true });
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.map((j) => j.id)).toEqual(all.filter((j) => (j.insiders_count ?? 0) > 0).map((j) => j.id));
  });
});

describe("M5: the directory search matches what members can help with", () => {
  it("finds a member by a term that appears only in their help offers or only in their areas of expertise", async () => {
    const [me, helper, curious, other] = [await member("Search Viewer"), await member("Search Helper"), await member("Search Curious"), await member("Search Other")];
    await service("update profiles set help_offers = $2 where id = $1", [helper, ["Mock interviews", `Salary talks ${tag}xoffer`]]);
    await service("update profiles set interests = $2 where id = $1", [curious, [`Climate tech ${tag}xinterest`]]);
    await service("update profiles set help_offers = $2, interests = $2 where id = $1", [other, ["CV review"]]);

    await signIn(me);
    expect((await repo.listMembers({ viewerId: me, q: `${tag}xoffer` })).map((m) => m.id)).toEqual([helper]);
    expect((await repo.listMembers({ viewerId: me, q: `salary TALKS ${tag}` })).map((m) => m.id)).toEqual([helper]); // case-insensitive, like the other fields
    // interests are private since PLAN D93: the directory no longer finds a member by them, and finds one by expertise
    expect(await repo.listMembers({ viewerId: me, q: `${tag}xinterest` })).toEqual([]);
    await service("update profiles set expertise = $2 where id = $1", [curious, [`Climate tech ${tag}xexpert`]]);
    expect((await repo.listMembers({ viewerId: me, q: `${tag}xexpert` })).map((m) => m.id)).toEqual([curious]);
    expect(await repo.listMembers({ viewerId: me, q: `${tag}xnothing` })).toEqual([]);
    expect(await repo.listMembers({ viewerId: me, q: "%" })).toEqual([]); // still literal: % is not a wildcard
    // The other filters still apply on top of the search.
    expect(await repo.listMembers({ viewerId: me, q: `${tag}xoffer`, sector: "No such sector" })).toEqual([]);
  });
});

describe("M6: DELETE /api/upload/avatar", () => {
  const ORIGIN = "http://localhost:3000";
  const photo = () => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array(readFileSync("tests/fixtures/uploads/photo.jpg"))], "p.jpg", { type: "image/jpeg" }));
    return new Request(`${ORIGIN}/api/upload/avatar`, { method: "POST", body: form, headers: { host: "localhost:3000", origin: ORIGIN } });
  };
  const del = (origin: string | null = ORIGIN) =>
    new Request(`${ORIGIN}/api/upload/avatar`, { method: "DELETE", headers: { host: "localhost:3000", ...(origin ? { origin } : {}) } });
  const avatarOf = async (id: string) => (await service<{ avatar_url: string | null }>("select avatar_url from profiles where id = $1", [id])).rows[0].avatar_url;
  const fileOf = (url: string) => path.join(uploads(), url.replace("/api/media/avatar/", "avatars/"));

  it("the owner removes the photo: avatar_url is cleared and the stored file is gone; another member's photo stays", async () => {
    const [a, b] = [await member("Photo Owner"), await member("Photo Other")];
    await signIn(a);
    expect((await uploadAvatar(photo())).status).toBe(200);
    await signIn(b);
    expect((await uploadAvatar(photo())).status).toBe(200);
    const [urlA, urlB] = [(await avatarOf(a))!, (await avatarOf(b))!];
    expect(urlA).toMatch(new RegExp(`^/api/media/avatar/${a}/[0-9a-f-]{36}\\.webp$`));
    expect(existsSync(fileOf(urlA))).toBe(true);

    await signIn(a);
    const res = await removeAvatar(del());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, url: null });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await avatarOf(a)).toBeNull();
    expect(existsSync(fileOf(urlA))).toBe(false);
    expect(await avatarOf(b)).toBe(urlB);
    expect(existsSync(fileOf(urlB))).toBe(true);

    // Removing again (nothing stored) still answers ok.
    await signIn(a);
    expect((await removeAvatar(del())).status).toBe(200);
    expect(await avatarOf(a)).toBeNull();
  });

  it("refuses a caller without a session, a member who is not active and a cross-origin call, and changes nothing", async () => {
    const a = await member("Photo Keeper");
    await signIn(a);
    expect((await uploadAvatar(photo())).status).toBe(200);
    const url = (await avatarOf(a))!;

    await signIn(null);
    const anon = await removeAvatar(del());
    expect(anon.status).toBe(401);
    expect(await anon.json()).toEqual({ error: "auth" });

    viewer.mockResolvedValue({ ...(await loadProfile(a)), status: "suspended" });
    expect((await removeAvatar(del())).status).toBe(401);

    await signIn(a);
    const cross = await removeAvatar(del("https://evil.example"));
    expect(cross.status).toBe(403);
    expect(await cross.json()).toEqual({ error: "origin" });

    expect(await avatarOf(a)).toBe(url);
    expect(existsSync(fileOf(url))).toBe(true);
  });

  it("clears a photo that is not one of our files (an imported link) without touching storage", async () => {
    const a = await member("Photo Linked");
    await service("update profiles set avatar_url = 'https://example.org/p.jpg' where id = $1", [a]);
    await signIn(a);
    expect((await removeAvatar(del())).status).toBe(200);
    expect(await avatarOf(a)).toBeNull();
  });
});

describe("M9: listMembers takes a row limit", () => {
  it("returns at most `limit` rows, the newest first", async () => {
    const me = await member("Limit Viewer");
    await signIn(me);
    const all = await repo.listMembers({ viewerId: me });
    expect(all.length).toBeGreaterThan(2);
    const two = await repo.listMembers({ viewerId: me, limit: 2 });
    expect(two).toHaveLength(2);
    expect(two.map((m) => m.id)).toEqual(all.slice(0, 2).map((m) => m.id));
  });
});
