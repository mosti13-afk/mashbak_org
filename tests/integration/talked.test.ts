import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { as, expectDenied, makeMember, service } from "./helpers";

// «تحدّثتما؟» (D121, migration 0052): only the asker of an accepted تشبيك answers, the answer is theirs alone (the other
// member and anyone else read nothing), «نعم» is final, and the table is written through answer_talked() only.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const asMember = <T,>(id: string, fn: () => Promise<T>) => { signIn(id); return fn(); };

async function connection(status: "pending" | "accepted" | "declined" = "accepted", days = 8) {
  const [a, b] = [await makeMember(), await makeMember()];
  const id = (await service<{ id: string }>(
    "insert into connections (requester_id, recipient_id, message, status, responded_at) values ($1, $2, 'Hello, a short chat?', $3::connection_status, case when $3::text = 'pending' then null else now() - make_interval(days => $4) end) returning id",
    [a, b, status, days])).rows[0].id;
  return { id, a, b };
}

beforeEach(() => { viewer.mockReset(); signIn(null); });
afterAll(closePools);

describe("answerTalked and listTalked", () => {
  it("the asker answers «ليس بعد», then «نعم»; «نعم» is final and another «ليس بعد» changes nothing", async () => {
    const { id, a } = await connection();
    expect(await asMember(a, () => repo.answerTalked(id, a, false))).toBe(true);
    let mine = await asMember(a, () => repo.listTalked(a));
    expect(mine).toEqual([{ connection_id: id, answer: "not_yet", answered_at: expect.any(String) }]);
    const first = mine[0].answered_at;
    // a second «ليس بعد» does not restart the week of the reminder
    expect(await asMember(a, () => repo.answerTalked(id, a, false))).toBe(true);
    expect((await asMember(a, () => repo.listTalked(a)))[0].answered_at).toBe(first);
    expect(await asMember(a, () => repo.answerTalked(id, a, true))).toBe(true);
    expect(await asMember(a, () => repo.answerTalked(id, a, false))).toBe(true);
    mine = await asMember(a, () => repo.listTalked(a));
    expect(mine.map((x) => x.answer)).toEqual(["yes"]);
  });

  it("refuses the other member, a stranger, a signed-out caller, and requests that were not accepted", async () => {
    const { id, a, b } = await connection();
    const stranger = await makeMember();
    expect(await asMember(b, () => repo.answerTalked(id, b, true))).toBe(false);
    expect(await asMember(stranger, () => repo.answerTalked(id, stranger, true))).toBe(false);
    signIn(null);
    expect(await repo.answerTalked(id, a, true).catch(() => false)).toBe(false);
    expect(await asMember(a, () => repo.answerTalked("not-a-uuid", a, true))).toBe(false);
    for (const status of ["pending", "declined"] as const) {
      const p = await connection(status);
      expect(await asMember(p.a, () => repo.answerTalked(p.id, p.a, true))).toBe(false);
    }
    // accepted only two days ago: Home does not ask yet, and the server refuses too
    const fresh = await connection("accepted", 2);
    expect(await asMember(fresh.a, () => repo.answerTalked(fresh.id, fresh.a, false))).toBe(false);
    expect((await service("select 1 from connection_talked where connection_id = $1", [id])).rowCount).toBe(0);
  });

  it("follows Home's Jerusalem calendar days: day 6 is refused even after 6 full days, day 7 is answered at any hour", async () => {
    const at = async (days: number, time: string) => {
      const c = await connection();
      await service(
        "update connections set responded_at = (((now() at time zone 'Asia/Jerusalem')::date - $2::int) + $3::time) at time zone 'Asia/Jerusalem' where id = $1",
        [c.id, days, time]);
      return c;
    };
    // 6 calendar days ago at 00:00:01: more than 6 days have usually passed, but Home does not ask until day 7
    const early = await at(6, "00:00:01");
    expect(await asMember(early.a, () => repo.answerTalked(early.id, early.a, false))).toBe(false);
    // 7 calendar days ago at 23:59:59: Home asks today, so the tap counts even just after midnight
    const late = await at(7, "23:59:59");
    expect(await asMember(late.a, () => repo.answerTalked(late.id, late.a, false))).toBe(true);
  });

  it("the answer is private to the asker: the other member and a stranger read nothing, and no one writes the table directly", async () => {
    const { id, a, b } = await connection();
    const stranger = await makeMember();
    expect(await asMember(a, () => repo.answerTalked(id, a, true))).toBe(true);
    expect(await asMember(b, () => repo.listTalked(b))).toEqual([]);
    expect((await as(b, "select * from connection_talked where connection_id = $1", [id])).rowCount).toBe(0);
    expect((await as(stranger, "select * from connection_talked")).rows.filter((r) => r.connection_id === id)).toEqual([]);
    await expectDenied(as(a, "insert into connection_talked (connection_id, member_id, answer) values ($1, $2, 'yes')", [id, a]));
    await expectDenied(as(a, "update connection_talked set answer = 'not_yet' where connection_id = $1", [id]));
    await expectDenied(as(a, "delete from connection_talked where connection_id = $1", [id]));
  });

  it("goes with the connection when it is deleted", async () => {
    const { id, a } = await connection();
    await asMember(a, () => repo.answerTalked(id, a, true));
    await service("delete from connections where id = $1", [id]);
    expect((await service("select 1 from connection_talked where connection_id = $1", [id])).rowCount).toBe(0);
  });
});
