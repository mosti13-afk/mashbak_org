import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { SPAM_NAME_MIN } from "@/lib/data/pg/content";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_ID, DEMO_MEMBER_ID } from "@/server/seed/demo";
import { service } from "./helpers";

// Contact form spam (PLAN D63, Mostafa 14 Nov 2026: the same name, different emails): an admin marks one message or
// every unanswered one from the same name; marked messages leave the inbox count; a name marked three times files new
// messages as spam on arrival; "not spam" and "delete all spam"; members cannot do any of it.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const asAdmin = () => signIn(DEMO_ADMIN_ID);
const visitor = () => signIn(null);

/** A sender name nobody else uses, so runs do not meet. */
const sender = () => `Robert ${randomUUID().slice(0, 8)}`;
const send = async (name: string) => {
  visitor();
  const email = `spam-${randomUUID().slice(0, 10)}@mashbak.test`;
  const { spam } = await repo.createContactMessage({ name, email, phone: null, subject: null, message: "Buy now", locale: "en" });
  return { email, spam };
};
const rowOf = async (email: string) =>
  (await service<{ id: string; spam: boolean; spam_auto: boolean; replied: boolean }>(
    "select id, spam_at is not null as spam, spam_auto, replied_at is not null as replied from contact_messages where email = $1", [email],
  )).rows[0];

beforeEach(() => {
  viewer.mockReset();
  visitor();
});
afterAll(async () => {
  await service("delete from contact_messages where email like 'spam-%@mashbak.test'");
  await closePools();
});

describe("marking", () => {
  it("one message: out of the unanswered count, in the list with spam_at, one audit row; \"not spam\" brings it back", async () => {
    const a = await send(sender());
    expect(a.spam).toBe(false);
    asAdmin();
    const before = await repo.countUnrepliedMessages();
    const { id } = await rowOf(a.email);
    expect(await repo.markMessageSpam(id, false)).toBe(1);
    expect(await repo.countUnrepliedMessages()).toBe(before - 1);
    expect((await repo.listMessages()).find((m) => m.id === id)).toMatchObject({ spam_auto: false, spam_at: expect.stringMatching(/Z$/) });
    expect(await repo.markMessageSpam(id, false)).toBe(0); // already spam
    await repo.unmarkMessageSpam(id);
    expect(await rowOf(a.email)).toMatchObject({ spam: false, spam_auto: false });
    expect(await repo.countUnrepliedMessages()).toBe(before);
    const actions = (await service<{ action: string }>("select action from audit_log where detail ->> 'id' = $1 order by id", [id])).rows.map((r) => r.action);
    expect(actions).toEqual(["message.spam", "message.not_spam"]);
  });

  it("all from one name: every unanswered message with that name (spaces and case aside), not the answered one, not other names", async () => {
    const name = sender();
    const one = await send(name);
    const two = await send(`  ${name.toUpperCase().replace(" ", "   ")} `);
    const answered = await send(name);
    const other = await send(sender());
    asAdmin();
    await repo.markMessageReplied((await rowOf(answered.email)).id);
    expect(await repo.markMessageSpam((await rowOf(one.email)).id, true)).toBe(2);
    expect((await rowOf(one.email)).spam).toBe(true);
    expect((await rowOf(two.email)).spam).toBe(true);
    expect((await rowOf(answered.email)).spam).toBe(false);
    expect((await rowOf(other.email)).spam).toBe(false);
  });

  it("a member cannot mark, restore or delete, and a visitor cannot either", async () => {
    const a = await send(sender());
    const { id } = await rowOf(a.email);
    for (const who of [DEMO_MEMBER_ID, null]) {
      signIn(who);
      expect(await repo.markMessageSpam(id, true)).toBe(0);
      expect(await repo.deleteSpamMessages()).toBe(0);
    }
    expect((await rowOf(a.email)).spam).toBe(false);
  });
});

describe("a name marked three times", () => {
  it("files the next message from that name as spam on arrival; fewer marks do not; \"not spam\" takes a mark back", async () => {
    expect(SPAM_NAME_MIN).toBe(3);
    const name = sender();
    const first = [await send(name), await send(name), await send(name)];
    asAdmin();
    expect(await repo.markMessageSpam((await rowOf(first[0].email)).id, false)).toBe(1);
    expect(await repo.markMessageSpam((await rowOf(first[1].email)).id, false)).toBe(1);
    // Two marks: the next one still reaches the inbox
    const third = await send(name);
    expect(third.spam).toBe(false);
    asAdmin();
    expect(await repo.markMessageSpam((await rowOf(first[2].email)).id, true)).toBe(2); // first[2] and third
    const filed = await send(name.toLowerCase());
    expect(filed.spam).toBe(true);
    expect(await rowOf(filed.email)).toMatchObject({ spam: true, spam_auto: true });
    // Filed messages are not marks: restoring two marked ones leaves two marks, and the name is let in again
    asAdmin();
    await repo.unmarkMessageSpam((await rowOf(first[0].email)).id);
    await repo.unmarkMessageSpam((await rowOf(first[1].email)).id);
    expect((await send(name)).spam).toBe(false);
  });

  it("marks older than 180 days no longer count", async () => {
    const name = sender();
    const old = [await send(name), await send(name), await send(name)];
    asAdmin();
    expect(await repo.markMessageSpam((await rowOf(old[0].email)).id, true)).toBe(3);
    expect((await send(name)).spam).toBe(true);
    await service("update contact_messages set spam_at = now() - interval '181 days' where email = any($1::text[])", [old.map((o) => o.email)]);
    expect((await send(name)).spam).toBe(false);
  });
});

describe("emptying Spam", () => {
  it("deletes spam only and says how many", async () => {
    const name = sender();
    const junk = [await send(name), await send(name)];
    const keep = await send(sender());
    asAdmin();
    await repo.markMessageSpam((await rowOf(junk[0].email)).id, true);
    const n = await repo.deleteSpamMessages();
    expect(n).toBeGreaterThanOrEqual(2);
    expect(await rowOf(junk[0].email)).toBeUndefined();
    expect(await rowOf(junk[1].email)).toBeUndefined();
    expect(await rowOf(keep.email)).toMatchObject({ spam: false });
  });
});
