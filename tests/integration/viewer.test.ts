import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePools, withService, withViewer } from "@/server/db";
import { makeMember, service } from "./helpers";

// withViewer is transaction-scoped (docs/plans/M1.md decision 2): identity never outlives its transaction.
let a: string;
let b: string;

beforeAll(async () => {
  a = await makeMember();
  b = await makeMember();
  await service("insert into notifications (member_id, kind, title) values ($1, 'system', '{\"en\":\"for A\"}'), ($2, 'system', '{\"en\":\"for B\"}')", [a, b]);
});

afterAll(async () => {
  delete process.env.DB_POOL_MAX;
  await closePools();
});

describe("withViewer", () => {
  it("auth.uid() is the viewer inside withViewer(id) and null for an anonymous visitor", async () => {
    expect(await withViewer(a, async (c) => (await c.query("select auth.uid() as uid")).rows[0].uid)).toBe(a);
    expect(await withViewer(null, async (c) => (await c.query("select auth.uid() as uid")).rows[0].uid)).toBeNull();
  });

  it("does not leak the identity to the next request on the same pooled connection", async () => {
    await closePools();
    process.env.DB_POOL_MAX = "1";
    const first = await withViewer(a, async (c) => (await c.query("select auth.uid() as uid, pg_backend_pid() as pid")).rows[0]);
    const next = await withViewer(null, async (c) => (await c.query("select auth.uid() as uid, pg_backend_pid() as pid")).rows[0]);
    expect(first.uid).toBe(a);
    expect(next.pid).toBe(first.pid);
    expect(next.uid).toBeNull();
    expect(await withViewer(null, async (c) => (await c.query("select count(*)::int as n from notifications")).rows[0].n)).toBe(0);
  });

  it("rolls back on error and leaves the connection usable", async () => {
    await expect(
      withViewer(a, async (c) => {
        await c.query("update profiles set bio = 'should not stay' where id = $1", [a]);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect((await service<{ bio: string | null }>("select bio from profiles where id = $1", [a])).rows[0].bio).toBeNull();
    expect(await withViewer(null, async (c) => (await c.query("select auth.uid() as uid")).rows[0].uid)).toBeNull();
  });

  it("withService sees every row; a member sees only their own notifications", async () => {
    const all = await withService(async (c) => (await c.query("select count(*)::int as n from notifications where member_id = any($1)", [[a, b]])).rows[0].n);
    const mine = await withViewer(a, async (c) => (await c.query("select count(*)::int as n from notifications where member_id = any($1)", [[a, b]])).rows[0].n);
    expect(all).toBe(2);
    expect(mine).toBe(1);
  });
});
