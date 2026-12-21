import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { repo } from "@/lib/data";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Q22 B, decision 12: the members Mashbakni may suggest, read as the viewer through assistant_members.
// MASHBAK_TEST_DB=mashbak_test_a2.

const tag = `zq${randomUUID().slice(0, 6)}`; // a company only this file uses
let viewer: string;
let match: string;
let optedOut: string;
let suspended: string;
let pending: string;
let friend: string;

beforeAll(async () => {
  viewer = await makeMember({ name: "Directory Viewer" });
  match = await makeMember({ name: "Company Match" });
  optedOut = await makeMember({ name: "Opted Out" });
  suspended = await makeMember({ name: "Suspended One", status: "suspended" });
  pending = await makeMember({ name: "Pending One", status: "pending" });
  friend = await makeMember({ name: "Accepted Friend" });
  await service("update profiles set company = $2 where id = any($1)", [[match, optedOut, suspended, pending, viewer], `${tag} Labs`]);
  await service("update profiles set ai_opt_out = true where id = $1", [optedOut]);
  await service("update profiles set last_seen_at = now() where id = $1", [friend]);
  await service("insert into connections (requester_id, recipient_id, message, status) values ($1, $2, 'hi', 'accepted')", [viewer, friend]);
});
afterAll(async () => { await closePools(); });

describe("listAssistantMembers (Q22 B)", () => {
  it("puts a matching company first and never lists the viewer", async () => {
    const list = await repo.listAssistantMembers(viewer, { terms: [tag] });
    expect(list[0].id).toBe(match);
    expect(list.some((m) => m.id === viewer)).toBe(false);
    expect(list[0]).toEqual({
      id: match, full_name_ar: "Company Match", full_name_en: "Company Match", headline: null, company: `${tag} Labs`, sector: null, sector_2: null, sector_3: null,
      city: null, years_experience: null, open_to_mentoring: false, connection: null, role_insight: null, expertise: [],
      open_to_chats: expect.any(Boolean), open_to_referrals: expect.any(Boolean), help_offers: [],
    });
  });

  it("ranks by the company's Arabic and Hebrew names and aliases, and by the member's name (review 16 Nov 2026, AI-01)", async () => {
    const slug = `${tag}-co`;
    const co = (await service<{ id: string }>(
      "insert into companies (slug, name, name_ar, name_he, aliases) values ($1, $2, $3, $4, $5) returning id",
      [slug, `${tag}Corp`, `شركة${tag}ع`, `חברה${tag}ע`, [`${tag}alias`]],
    )).rows[0].id;
    const insider = await makeMember({ name: "Linked Insider" });
    await service("update profiles set company = 'Some Text', company_id = $2 where id = $1", [insider, co]);
    for (const term of [`شركة${tag}ع`, `חברה${tag}ע`, `${tag}alias`, `${tag}corp`]) {
      expect((await repo.listAssistantMembers(viewer, { terms: [term] }))[0].id, term).toBe(insider);
    }
    const named = await makeMember({ name: `Nadia ${tag}name` });
    expect((await repo.listAssistantMembers(viewer, { terms: [`${tag}name`] }))[0].id).toBe(named);
  });

  it("carries chats, referrals and up to 3 help offers (AI-03); hiring left with the open-to labels (D93)", async () => {
    const m = await makeMember({ name: "Choices Member" });
    await service(
      "update profiles set company = $2, open_to_chats = false, open_to_referrals = false, help_offers = $3, open_to = $4 where id = $1",
      [m, `${tag}choices`, ["CV review", "Mock interview", "Intros", "Coffee"], ["hiring", "speaking"]],
    );
    const row = (await repo.listAssistantMembers(viewer, { terms: [`${tag}choices`] }))[0];
    expect(row).toMatchObject({ id: m, open_to_chats: false, open_to_referrals: false, help_offers: ["CV review", "Mock interview", "Intros"] });
    expect(row).not.toHaveProperty("hiring");
  });

  it("carries the member's \"from my experience\" line, and not the line of a member who opted out (PLAN D77)", async () => {
    await service("update profiles set role_insight = 'Listening to customers matters more than any tool.' where id = any($1)", [[match, optedOut]]);
    const list = await repo.listAssistantMembers(viewer, { terms: [tag] });
    expect(list.find((m) => m.id === match)?.role_insight).toBe("Listening to customers matters more than any tool.");
    expect(list.some((m) => m.id === optedOut)).toBe(false);
    await service("update profiles set role_insight = null where id = any($1)", [[match, optedOut]]);
  });

  it("never lists opted-out, suspended or pending members, in any ranking", async () => {
    for (const terms of [[tag], [], ["labs"], ["opted"]]) {
      const ids = new Set((await repo.listAssistantMembers(viewer, { terms })).map((m) => m.id));
      expect(ids.has(optedOut)).toBe(false);
      expect(ids.has(suspended)).toBe(false);
      expect(ids.has(pending)).toBe(false);
      expect(ids.has(viewer)).toBe(false);
    }
  });

  it("ranks accepted connections next, with their status", async () => {
    const list = await repo.listAssistantMembers(viewer, { terms: [] });
    expect(list[0]).toMatchObject({ id: friend, connection: "accepted" });
  });

  it("escapes ILIKE wildcards in terms", async () => {
    const pct = await makeMember({ name: "Percent Co" });
    await service("update profiles set company = '100%Corp' where id = $1", [pct]);
    expect((await repo.listAssistantMembers(viewer, { terms: ["%"] }))[0].id).toBe(pct);
    // "_" matches only a literal underscore: the tag company has none, so it is not ranked first.
    expect((await repo.listAssistantMembers(viewer, { terms: ["_"] }))[0].id).not.toBe(match);
  });

  it("returns at most limit (default and maximum 250)", async () => {
    expect(await repo.listAssistantMembers(viewer, { terms: [], limit: 3 })).toHaveLength(3);
    expect((await repo.listAssistantMembers(viewer, { terms: [] })).length).toBeLessThanOrEqual(250);
    expect((await repo.listAssistantMembers(viewer, { terms: [], limit: 10_000 })).length).toBeLessThanOrEqual(250);
  });

  it("is empty for a suspended or pending viewer", async () => {
    expect(await repo.listAssistantMembers(suspended, { terms: [] })).toEqual([]);
    expect(await repo.listAssistantMembers(pending, { terms: [] })).toEqual([]);
  });
});
