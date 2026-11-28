import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { as, expectDenied, makeMember, service } from "./helpers";

// Asks and offers (spec M6, CL-10 asks part, e2e flow 7 data side; docs/plans/M4.md decision 1). getViewer is
// mocked; RLS and the 0004 grants decide the rest.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const input = (title: string, kind: "ask" | "offer" = "ask") => ({ kind, title, body: "Details", tags: ["Product", "Career"] });

async function post(author: string, title: string, kind: "ask" | "offer" = "ask") {
  signIn(author);
  return repo.createAsk(author, input(title, kind));
}

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(closePools);

describe("asks and offers (M6)", () => {
  it("create, list filters: kinds, others' closed posts hidden, mine includes closed, reply counts", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const askId = await post(a, "Looking for a QA to Product mentor");
    const offerId = await post(a, "Mock interviews for new managers", "offer");
    const closedId = await post(a, "Closed question here");
    signIn(a);
    await repo.setAskStatus(closedId, a, "closed");

    signIn(b);
    const all = await repo.listAsks({ viewerId: b });
    expect(all.map((x) => x.id)).toEqual(expect.arrayContaining([askId, offerId]));
    expect(all.map((x) => x.id)).not.toContain(closedId);
    const mineA = all.find((x) => x.id === askId)!;
    expect(mineA).toMatchObject({ kind: "ask", status: "open", replies: 0, my_reply: false, tags: ["Product", "Career"] });
    expect(mineA.author).toMatchObject({ id: a });
    expect(mineA.author).not.toHaveProperty("email");
    expect((await repo.listAsks({ viewerId: b, kind: "offer" })).every((x) => x.kind === "offer")).toBe(true);
    expect((await repo.listAsks({ viewerId: b, kind: "ask" })).map((x) => x.id)).not.toContain(offerId);

    signIn(a);
    const mine = await repo.listAsks({ viewerId: a, mine: true });
    expect(mine.map((x) => x.id).sort()).toEqual([askId, offerId, closedId].sort());
    expect(mine.find((x) => x.id === closedId)?.closed_at).toEqual(expect.any(String));

    // The member page lists one author's open posts (authorId); a malformed id finds nothing instead of failing
    signIn(b);
    const byA = await repo.listAsks({ viewerId: b, authorId: a });
    expect(byA.map((x) => x.id).sort()).toEqual([askId, offerId].sort());
    expect(await repo.listAsks({ viewerId: a, authorId: b })).toEqual([]);
    expect(await repo.listAsks({ viewerId: b, authorId: "not-a-uuid" })).toEqual([]);

    signIn(b);
    expect(await repo.replyAsk(askId, b, "I made that move two years ago.")).toBe("ok");
    const after = (await repo.listAsks({ viewerId: b })).find((x) => x.id === askId)!;
    expect(after).toMatchObject({ replies: 1, my_reply: true });
  });

  it("replyAsk: ok, then duplicate, own on my post, closed after close, invalid for an unknown id", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const id = await post(a, "Who knows the finance team at a bank?");
    signIn(b);
    expect(await repo.replyAsk(id, b, "I do, happy to help.")).toBe("ok");
    expect(await repo.replyAsk(id, b, "Second reply")).toBe("duplicate");
    signIn(a);
    expect(await repo.replyAsk(id, a, "Replying to myself")).toBe("own");
    await repo.setAskStatus(id, a, "closed");
    const c = await makeMember();
    signIn(c);
    expect(await repo.replyAsk(id, c, "Too late")).toBe("closed");
    expect(await repo.replyAsk("8f9c1f5e-0000-4000-8000-000000000000", c, "Hello there")).toBe("invalid");
    expect(await repo.replyAsk("not-a-uuid", c, "Hello there")).toBe("invalid");
    signIn(a);
    await repo.setAskStatus(id, a, "open");
    signIn(c);
    expect(await repo.replyAsk(id, c, "Reopened, so here I am")).toBe("ok");
  });

  it("two concurrent replies by the same member give one ok and one duplicate", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const id = await post(a, "Concurrent replies test post");
    signIn(b);
    const results = await Promise.all([repo.replyAsk(id, b, "First try"), repo.replyAsk(id, b, "Second try")]);
    expect(results.sort()).toEqual(["duplicate", "ok"]);
    expect((await service<{ n: number }>("select count(*)::int as n from ask_replies where ask_id = $1", [id])).rows[0].n).toBe(1);
  });

  it("getAsk: the author sees every reply, a replier only their own, a third member none but the post", async () => {
    const [a, b, c, d] = [await makeMember(), await makeMember(), await makeMember(), await makeMember()];
    const id = await post(a, "Private replies test post");
    signIn(b);
    await repo.replyAsk(id, b, "Reply from b");
    signIn(c);
    await repo.replyAsk(id, c, "Reply from c");

    signIn(a);
    const forA = await repo.getAsk(id, a);
    expect(forA?.replies.map((r) => r.message)).toEqual(["Reply from b", "Reply from c"]);
    expect(forA?.replies[0].author).toMatchObject({ id: b });
    expect(forA?.ask).toMatchObject({ replies: 2, my_reply: false });
    signIn(b);
    const forB = await repo.getAsk(id, b);
    expect(forB?.replies.map((r) => r.message)).toEqual(["Reply from b"]);
    expect(forB?.ask).toMatchObject({ replies: 2, my_reply: true });
    signIn(d);
    const forD = await repo.getAsk(id, d);
    expect(forD?.ask.title).toBe("Private replies test post");
    expect(forD?.replies).toEqual([]);
    expect(await repo.getAsk("nope", d)).toBeNull();
  });

  it("only the author changes status; a direct title update by the author is denied (column grants)", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const id = await post(a, "Status rules test post");
    signIn(b);
    await expect(repo.setAskStatus(id, b, "closed")).rejects.toThrow("forbidden");
    expect((await service<{ status: string }>("select status from asks where id = $1", [id])).rows[0].status).toBe("open");
    await expectDenied(as(a, "update asks set title = 'changed' where id = $1", [id]));
    await expectDenied(as(a, "update asks set member_id = $2 where id = $1", [id, b]));
    signIn(a);
    await repo.setAskStatus(id, a, "closed");
    expect((await service<{ status: string; closed_at: Date | null }>("select status, closed_at from asks where id = $1", [id])).rows[0]).toMatchObject({
      status: "closed", closed_at: expect.any(Date),
    });
    await repo.setAskStatus(id, a, "open");
    expect((await service<{ closed_at: Date | null }>("select closed_at from asks where id = $1", [id])).rows[0].closed_at).toBeNull();
  });

  it("a suspended author's post is hidden; a deleted author's post shows with author null and takes no replies", async () => {
    const [a, gone, b] = [await makeMember(), await makeMember(), await makeMember()];
    const hidden = await post(a, "Post of a member who gets suspended");
    const orphan = await post(gone, "Post of a member who gets deleted");
    await service("update profiles set status = 'suspended' where id = $1", [a]);
    await service("delete from users where id = $1", [gone]);
    expect((await service<{ member_id: string | null }>("select member_id from asks where id = $1", [orphan])).rows[0].member_id).toBeNull();

    signIn(b);
    const list = await repo.listAsks({ viewerId: b });
    expect(list.map((x) => x.id)).not.toContain(hidden);
    expect(list.find((x) => x.id === orphan)).toMatchObject({ author: null, member_id: null });
    expect(await repo.getAsk(hidden, b)).toBeNull();
    expect((await repo.getAsk(orphan, b))?.ask.author).toBeNull();
    expect(await repo.replyAsk(hidden, b, "Hello there")).toBe("invalid");
    expect(await repo.replyAsk(orphan, b, "Hello there")).toBe("closed");
  });
});
