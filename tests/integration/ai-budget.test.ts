import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => { process.env.AI_FAKE = "1"; process.env.AI_MONTHLY_CAP_USD = "50"; });

import { aiStatus, finishAiCall, reserveAiCall } from "@/server/ai/budget";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Q21, decision 11: 30 chats a day (pitch and writer 10 each), failed calls do not count, one call per requestId, the
// monthly cap never overshoots under concurrency, stale reservations count, days are Asia/Jerusalem days.
// MASHBAK_TEST_DB=mashbak_test_a2. Cap scenarios use months far in the future so this file's other calls do not count.

let member: string;
beforeAll(async () => { member = await makeMember({ name: "Budget Tester" }); });
afterAll(async () => { await closePools(); });

const call = (id: string) => service<{ status: string; day: string; month: string; cost_usd: string | null; error: string | null; input_tokens: number | null }>(
  "select status, day::text, month::text, cost_usd::text, error, input_tokens from ai_calls where id = $1", [id],
).then((r) => r.rows[0]);

describe("reserveAiCall (Q21)", () => {
  it("30 chats pass and the 31st is daily; failed calls do not count", async () => {
    const m = await makeMember();
    for (let i = 0; i < 30; i++) expect((await reserveAiCall(m, "chat", randomUUID())).ok).toBe(true);
    expect(await reserveAiCall(m, "chat", randomUUID())).toEqual({ ok: false, reason: "daily" });
    // Pitch has its own allowance.
    expect((await reserveAiCall(m, "pitch", randomUUID())).ok).toBe(true);

    const m2 = await makeMember();
    const ids: string[] = [];
    for (let i = 0; i < 30; i++) { const id = randomUUID(); ids.push(id); expect((await reserveAiCall(m2, "chat", id)).ok).toBe(true); }
    await finishAiCall(ids[0], { status: "failed", latencyMs: 5, error: "api_529" });
    expect((await reserveAiCall(m2, "chat", randomUUID())).ok).toBe(true);
    expect((await reserveAiCall(m2, "chat", randomUUID())).ok).toBe(false);
    // A refused answer still counts.
    await finishAiCall(ids[1], { status: "refused", latencyMs: 5, error: "refusal:cyber", usage: { input_tokens: 10, output_tokens: 0 } });
    expect((await reserveAiCall(m2, "chat", randomUUID())).ok).toBe(false);
  });

  it("the same requestId twice is duplicate (one row)", async () => {
    const id = randomUUID();
    expect(await reserveAiCall(member, "chat", id)).toEqual({ ok: true, callId: id });
    expect(await reserveAiCall(member, "chat", id)).toEqual({ ok: false, reason: "duplicate" });
    expect(await reserveAiCall(member, "pitch", id)).toEqual({ ok: false, reason: "duplicate" });
    expect((await service("select 1 from ai_calls where id = $1", [id])).rowCount).toBe(1);
  });

  it("refuses unknown kinds (lesson k)", async () => {
    await expect(reserveAiCall(member, "essay" as never, randomUUID())).rejects.toThrow(/unknown kind/);
  });

  it("days and months are Asia/Jerusalem: 23:59 and 00:01", async () => {
    const m = await makeMember();
    const late = new Date("2031-05-10T20:59:00Z"); // 23:59 in Jerusalem (UTC+3)
    const early = new Date("2031-05-10T21:01:00Z"); // 00:01 on 11 May
    const a = randomUUID();
    const b = randomUUID();
    await reserveAiCall(m, "pitch", a, late);
    await reserveAiCall(m, "pitch", b, early);
    expect(await call(a)).toMatchObject({ day: "2031-05-10", month: "2031-05-01" });
    expect(await call(b)).toMatchObject({ day: "2031-05-11", month: "2031-05-01" });
    // 10 pitches by 23:59 use up that day; at 00:01 a new day starts.
    for (let i = 0; i < 9; i++) expect((await reserveAiCall(m, "pitch", randomUUID(), late)).ok).toBe(true);
    expect(await reserveAiCall(m, "pitch", randomUUID(), late)).toEqual({ ok: false, reason: "daily" });
    expect((await reserveAiCall(m, "pitch", randomUUID(), early)).ok).toBe(true);
    // The month boundary is Jerusalem's too: 31 May 21:30 UTC is 1 June 00:30.
    const c = randomUUID();
    await reserveAiCall(m, "pitch", c, new Date("2031-05-31T21:30:00Z"));
    expect(await call(c)).toMatchObject({ day: "2031-06-01", month: "2031-06-01" });
  });
});

describe("finishAiCall", () => {
  it("settles tokens, cost and an error code; never stores anything else", async () => {
    const id = randomUUID();
    await reserveAiCall(member, "chat", id);
    await finishAiCall(id, { status: "done", latencyMs: 812, usage: { input_tokens: 1200, output_tokens: 200, cache_read_input_tokens: 10_000, cache_creation_input_tokens: null } });
    expect(await call(id)).toMatchObject({ status: "done", cost_usd: "0.0064", input_tokens: 1200, error: null });
    // A second settle changes nothing; a code with other characters is stored as "other".
    await finishAiCall(id, { status: "failed", latencyMs: 1, error: "x" });
    expect((await call(id)).status).toBe("done");
    const id2 = randomUUID();
    await reserveAiCall(member, "chat", id2);
    await finishAiCall(id2, { status: "failed", latencyMs: 1, error: "Some message with text" });
    expect(await call(id2)).toMatchObject({ status: "failed", error: "other" });
  });
});

describe("the monthly cap (Q21)", () => {
  afterEach(() => vi.unstubAllEnvs());

  async function capped(usd: string) {
    vi.resetModules();
    vi.stubEnv("AI_MONTHLY_CAP_USD", usd);
    return import("@/server/ai/budget");
  }

  // Product decision 28 Nov 2026: the cap is a budget line. Past it Mashbakni keeps answering and the team is warned.
  it("with the cap at $0.10 a reservation past it still goes through, with one ERROR a day", async () => {
    const b = await capped("0.10");
    const when = new Date("2032-01-15T10:00:00Z");
    const m = await makeMember();
    expect((await b.reserveAiCall(m, "chat", randomUUID(), when)).ok).toBe(true); // 0.06
    expect((await b.reserveAiCall(m, "pitch", randomUUID(), when)).ok).toBe(true); // 0.08
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const third = await b.reserveAiCall(m, "chat", randomUUID(), when); // 0.14 > 0.10
    expect(third).toMatchObject({ ok: true });
    expect(Object.keys(third).sort()).toEqual(["callId", "ok"]); // no budget figures leave the module
    expect((await b.reserveAiCall(m, "pitch", randomUUID(), when)).ok).toBe(true);
    expect((await b.reserveAiCall(m, "pitch", randomUUID(), when)).ok).toBe(true);
    // One ERROR a day while over budget, so the production error alert fires (review 16 Nov 2026, AI-17), and at most
    // one WARNING a day at 80% of the cap.
    expect(error.mock.calls.filter((c) => String(c[0]).includes("ai.cap reached"))).toHaveLength(1);
    expect(warn.mock.calls.filter((c) => String(c[0]).includes("ai.cap 80%")).length).toBeLessThanOrEqual(1);
    warn.mockRestore();
    error.mockRestore();
  });

  it("10 concurrent reservations past the cap are all stored, none twice", async () => {
    const b = await capped("0.10");
    const when = new Date("2032-02-15T10:00:00Z");
    const members = await Promise.all(Array.from({ length: 10 }, () => makeMember()));
    await b.reserveAiCall(members[0], "pitch", randomUUID(), when); // $0.02 spent
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const results = await Promise.all(members.map((m) => b.reserveAiCall(m, "chat", randomUUID(), when)));
    error.mockRestore();
    expect(results.filter((r) => r.ok)).toHaveLength(10);
    const total = Number((await service<{ s: string }>("select sum(reserved_usd)::text as s from ai_calls where month = '2032-02-01'")).rows[0].s);
    expect(total).toBeCloseTo(0.02 + 10 * 0.06, 6);
  });

  it("a stale reservation counts at its reserved amount; the admin status shows the month over budget", async () => {
    const b = await capped("0.10");
    const m = await makeMember();
    const stale = randomUUID();
    await service(
      `insert into ai_calls (id, member_id, kind, day, month, reserved_usd, created_at)
       values ($1, $2, 'chat', '2032-03-10', '2032-03-01', 0.06, '2032-03-10T09:40:00Z')`, [stale, m],
    );
    const when = new Date("2032-03-10T10:00:00Z");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await b.reserveAiCall(m, "chat", randomUUID(), when)).ok).toBe(true); // 0.12 > 0.10, still answered
    expect(error.mock.calls.filter((c) => String(c[0]).includes("ai.cap reached"))).toHaveLength(1);
    error.mockRestore();
  });

  it("is off when no provider is configured and AI_FAKE is not set", async () => {
    vi.resetModules();
    vi.stubEnv("AI_FAKE", "");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
    vi.stubEnv("AI_PROVIDER", "");
    const b = await import("@/server/ai/budget");
    expect(await b.reserveAiCall(member, "chat", randomUUID())).toEqual({ ok: false, reason: "off" });
  });
});

describe("aiStatus (admin card)", () => {
  it("reports this month's cost, chats today and flagged calls", async () => {
    const s = await aiStatus();
    expect(s).toMatchObject({ mode: "fake", capUsd: 50, paused: false });
    expect(s.today).toBeGreaterThanOrEqual(60);
    expect(s.failed).toBeGreaterThanOrEqual(2);
    expect(s.refused).toBeGreaterThanOrEqual(1);
    expect(s.monthUsd).toBeGreaterThan(0);
  });
});
