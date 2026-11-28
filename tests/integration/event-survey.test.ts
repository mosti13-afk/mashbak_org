import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { as, expectDenied, makeMember, service } from "./helpers";

// The survey after each event (Mostafa, 13 Nov 2026): the answer is saved and replaced, the home card asks once, and
// the admin results carry no names. RLS: members see only their own answer.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const H = 3_600_000;

async function pastEvent(hoursAgo: number) {
  const now = Date.now();
  return (await service<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status) values ('{"ar":"استبيان","en":"Survey test","he":"סקר"}', '{"en":"Haifa"}', $1, $2, 'published') returning id`,
    [new Date(now - (hoursAgo + 2) * H), new Date(now - hoursAgo * H)])).rows[0].id;
}
async function register(ev: string) {
  const m = await makeMember();
  await service("insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [ev, m]);
  return m;
}

beforeEach(() => { viewer.mockReset(); signIn(null); });
afterAll(closePools);

describe("event survey", () => {
  it("saves, replaces, keeps the texts when only a rating comes; the home card asks until answered", async () => {
    const ev = await pastEvent(3);
    const [a, b] = [await register(ev), await register(ev)];
    signIn(a);
    expect((await repo.pendingSurvey(a))?.id).toBe(ev);
    await repo.saveSurvey(a, ev, { rating: 2 });
    await repo.saveSurvey(a, ev, { rating: 5, comment: "The panel", improve: "More time for questions" });
    await repo.saveSurvey(a, ev, { rating: 4 });
    expect(await repo.mySurvey(a, ev)).toEqual({ rating: 4, comment: "The panel", improve: "More time for questions" });
    expect(await repo.pendingSurvey(a)).toBeNull();
    signIn(b);
    await repo.saveSurvey(b, ev, { rating: 3, comment: "" });
    // RLS: another member's answer stays out of reach
    expect((await as(b, "select member_id from event_reviews where event_id = $1", [ev])).rows).toEqual([{ member_id: b }]);
    await expectDenied(as(b, "insert into event_reviews (event_id, member_id, rating) values ($1, $2, 1)", [ev, a]));
  });

  it("an event older than two weeks no longer asks on the home page", async () => {
    const ev = await pastEvent(15 * 24);
    const m = await register(ev);
    signIn(m);
    expect(await repo.pendingSurvey(m)).toBeNull();
  });

  it("admin results: count, average, distribution and the texts, without names", async () => {
    const ev = await pastEvent(5);
    const [a, b] = [await register(ev), await register(ev)];
    await service("insert into event_reviews (event_id, member_id, rating, comment, improve) values ($1, $2, 5, 'The panel', 'Start on time'), ($1, $3, 2, null, null)", [ev, a, b]);
    signIn(await makeMember({ role: "admin" }));
    const r = await repo.surveyResults(ev);
    expect(r).toMatchObject({ count: 2, average: 3.5, byRating: [0, 1, 0, 0, 1] });
    expect(r.answers).toEqual([{ comment: "The panel", improve: "Start on time", at: expect.any(String) }]);
    expect(JSON.stringify(r)).not.toContain(a);
  });
});
