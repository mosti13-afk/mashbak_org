import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Chat requests (CL-10 chat part, spec story M5, docs/plans/M3.md decision 3): request_connection result codes,
// cooldown after a decline, the spam threshold under concurrency, and who may answer.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
/** Every getViewer call in this test resolves to the given member (concurrent calls included). */
const asMember = <T>(id: string, fn: () => Promise<T>) => {
  signIn(id);
  return fn();
};
const MSG = "Hello, could we have a short chat?";
const connId = async (from: string, to: string) =>
  (await service<{ id: string }>("select id from connections where requester_id = $1 and recipient_id = $2 order by created_at desc limit 1", [from, to])).rows[0].id;

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(closePools);

describe("request_connection", () => {
  it("ok, then exists while pending (both directions), accept, exists after acceptance", async () => {
    const a = await makeMember();
    const b = await makeMember();
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("ok");
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("exists");
    expect(await asMember(b, () => repo.requestConnection(b, a, MSG))).toBe("exists");
    const id = await connId(a, b);
    expect(await asMember(b, () => repo.respondConnection(id, b, true))).toBe(true);
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("exists");
    expect(await asMember(b, () => repo.requestConnection(b, a, MSG))).toBe("exists");
  });

  it("cooldown for 7 days after a decline (measured from responded_at), ok afterwards", async () => {
    const a = await makeMember();
    const b = await makeMember();
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("ok");
    const id = await connId(a, b);
    expect(await asMember(b, () => repo.respondConnection(id, b, false))).toBe(true);
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("cooldown");
    await service("update connections set responded_at = now() - interval '6 days' where id = $1", [id]);
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("cooldown");
    await service("update connections set responded_at = now() - interval '8 days' where id = $1", [id]);
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("ok");
    // the declined member may still ask the other way round
    const c = await makeMember();
    expect(await asMember(c, () => repo.requestConnection(c, a, MSG))).toBe("ok");
    const ca = await connId(c, a);
    expect(await asMember(a, () => repo.respondConnection(ca, a, false))).toBe(true);
    expect(await asMember(a, () => repo.requestConnection(a, c, MSG))).toBe("ok");
  });

  it("rate: the 21st request within 24 hours is refused", async () => {
    const a = await makeMember();
    const targets = await Promise.all(Array.from({ length: 21 }, () => makeMember()));
    for (const t of targets.slice(0, 20)) expect(await asMember(a, () => repo.requestConnection(a, t, MSG))).toBe("ok");
    expect(await asMember(a, () => repo.requestConnection(a, targets[20], MSG))).toBe("rate");
    await service("update connections set created_at = now() - interval '25 hours' where requester_id = $1", [a]);
    expect(await asMember(a, () => repo.requestConnection(a, targets[20], MSG))).toBe("ok");
  });

  it("rate under concurrency: 5 parallel requests at 18 never store more than 20", async () => {
    const a = await makeMember();
    const targets = await Promise.all(Array.from({ length: 23 }, () => makeMember()));
    for (const t of targets.slice(0, 18)) expect(await asMember(a, () => repo.requestConnection(a, t, MSG))).toBe("ok");
    signIn(a);
    const results = await Promise.all(targets.slice(18).map((t) => repo.requestConnection(a, t, MSG)));
    expect(results.filter((r) => r === "ok")).toHaveLength(2);
    expect(results.filter((r) => r === "rate")).toHaveLength(3);
    expect((await service<{ n: number }>("select count(*)::int as n from connections where requester_id = $1", [a])).rows[0].n).toBe(20);
  });

  it("closed when the target turned off chats; invalid for self, short or long messages, inactive targets", async () => {
    const a = await makeMember();
    const b = await makeMember();
    const pending = await makeMember({ status: "pending" });
    await service("update profiles set open_to_chats = false where id = $1", [b]);
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("closed");
    expect(await asMember(a, () => repo.requestConnection(a, a, MSG))).toBe("invalid");
    const c = await makeMember();
    expect(await asMember(a, () => repo.requestConnection(a, c, "Hi"))).toBe("invalid");
    expect(await asMember(a, () => repo.requestConnection(a, c, "x".repeat(601)))).toBe("invalid");
    expect(await asMember(a, () => repo.requestConnection(a, pending, MSG))).toBe("invalid");
    expect(await asMember(a, () => repo.requestConnection(a, "not-a-uuid", MSG))).toBe("invalid");
  });

  it("a pending (not yet active) member cannot request at all", async () => {
    const p = await makeMember({ status: "pending" });
    const b = await makeMember();
    await expect(asMember(p, () => repo.requestConnection(p, b, MSG))).rejects.toMatchObject({ code: "42501" });
  });
});

describe("respond_connection", () => {
  it("only the recipient answers, and only once", async () => {
    const a = await makeMember();
    const b = await makeMember();
    const c = await makeMember();
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("ok");
    const id = await connId(a, b);
    expect(await asMember(a, () => repo.respondConnection(id, a, true))).toBe(false);
    expect(await asMember(c, () => repo.respondConnection(id, c, true))).toBe(false);
    expect(await asMember(b, () => repo.respondConnection(id, b, true))).toBe(true);
    expect(await asMember(b, () => repo.respondConnection(id, b, false))).toBe(false);
    expect((await service("select status from connections where id = $1", [id])).rows[0].status).toBe("accepted");
  });

  it("listConnections shows both sides with the phone only after acceptance; getMember carries the connection", async () => {
    const a = await makeMember({ phone: "+972500000941" });
    const b = await makeMember({ phone: "+972500000942" });
    expect(await asMember(a, () => repo.requestConnection(a, b, MSG))).toBe("ok");
    const before = await asMember(b, () => repo.listConnections(b));
    expect(before).toHaveLength(1);
    expect(before[0]).toMatchObject({ direction: "incoming", phone: null, other: { id: a } });
    expect(before[0].other).not.toHaveProperty("email");
    expect(await asMember(b, () => repo.respondConnection(before[0].id, b, true))).toBe(true);
    expect((await asMember(a, () => repo.listConnections(a)))[0]).toMatchObject({ direction: "outgoing", status: "accepted", phone: "+972500000942" });
    expect(await asMember(a, () => repo.getMember(b, a))).toMatchObject({ phone: "+972500000942", connection: { status: "accepted" } });
    await service("update profiles set status = 'suspended' where id = $1", [b]);
    expect(await asMember(a, () => repo.listConnections(a))).toEqual([]);
    expect(await asMember(a, () => repo.getMember(b, a))).toBeNull();
  });
});
