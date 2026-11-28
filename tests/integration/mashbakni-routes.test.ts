import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.hoisted(() => { process.env.AI_FAKE = "1"; process.env.AI_MONTHLY_CAP_USD = "50"; });
const getViewer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/session", () => ({ getViewer }));

import { POST as chat } from "@/app/api/mashbakni/route";
import { POST as pitch } from "@/app/api/mashbakni/pitch/route";
import { POST as profile } from "@/app/api/mashbakni/profile/route";
import { repo } from "@/lib/data";
import { FAKE_UNKNOWN_ID } from "@/server/ai/fake";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// A1, A2, M3 drafting, CL-13, CL-14, Q21 (docs/plans/M5.md task A1.5): the three /api/mashbakni routes with the fake
// driver, then the real call path with a stubbed client (no network). MASHBAK_TEST_DB=mashbak_test_a2.

const ORIGIN = "http://localhost:3000";
const P: Record<"member" | "suspended" | "pending" | "admin" | "other", Profile> = {} as never;
const loadProfile = async (id: string) => (await service("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile;
let jobId: string;

function req(path: string, body: unknown, o: { origin?: string | null; raw?: string } = {}) {
  const headers: Record<string, string> = { host: "localhost:3000", "content-type": "application/json" };
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN;
  return new Request(`${ORIGIN}${path}`, { method: "POST", headers, body: o.raw ?? JSON.stringify(body) });
}
const chatBody = (content = "Who works at Acme?", locale = "en") => ({ requestId: randomUUID(), locale, messages: [{ role: "user", content }] });
const status = (id: string) => service<{ status: string; error: string | null; kind: string }>("select status, error, kind from ai_calls where id = $1", [id]).then((r) => r.rows[0]);

beforeAll(async () => {
  P.member = await loadProfile(await makeMember({ name: "Route Member" }));
  P.suspended = await loadProfile(await makeMember({ status: "suspended" }));
  P.pending = await loadProfile(await makeMember({ status: "pending" }));
  P.admin = await loadProfile(await makeMember({ role: "admin", status: "pending" }));
  P.other = await loadProfile(await makeMember({ name: "Insider Person" }));
  await service("update profiles set years_experience = 5, headline = 'Data Analyst', company = 'Beta' where id = $1", [P.member.id]);
  P.member = await loadProfile(P.member.id);
  jobId = (await service<{ id: string }>("select id from jobs where is_open and not closed_by_admin order by created_at desc limit 1")).rows[0].id;
});
beforeEach(() => getViewer.mockReset());
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => { await closePools(); });

describe("guards (all three routes)", () => {
  it("401 anonymously and for suspended or pending members; admins pass", async () => {
    for (const v of [null, P.suspended, P.pending]) {
      getViewer.mockResolvedValue(v);
      expect((await chat(req("/api/mashbakni", chatBody()))).status).toBe(401);
      expect((await pitch(req("/api/mashbakni/pitch", { requestId: randomUUID(), locale: "ar", jobId, insiderId: P.other.id }))).status).toBe(401);
      expect((await profile(req("/api/mashbakni/profile", {}))).status).toBe(401);
    }
    getViewer.mockResolvedValue(P.admin);
    expect((await chat(req("/api/mashbakni", chatBody()))).status).toBe(200);
  });

  it("403 cross-origin or without an origin", async () => {
    getViewer.mockResolvedValue(P.member);
    expect((await chat(req("/api/mashbakni", chatBody(), { origin: "https://evil.example.com" }))).status).toBe(403);
    expect((await chat(req("/api/mashbakni", chatBody(), { origin: null }))).status).toBe(403);
    expect((await profile(req("/api/mashbakni/profile", {}, { origin: "https://evil.example.com" }))).status).toBe(403);
  });

  it("413 above 64 KB, 400 for a bad body", async () => {
    getViewer.mockResolvedValue(P.member);
    expect((await chat(req("/api/mashbakni", null, { raw: JSON.stringify({ pad: "x".repeat(70_000) }) }))).status).toBe(413);
    expect((await chat(req("/api/mashbakni", null, { raw: "{not json" }))).status).toBe(400);
    expect((await chat(req("/api/mashbakni", { ...chatBody(), requestId: "nope" }))).status).toBe(400);
    expect((await chat(req("/api/mashbakni", { ...chatBody(), messages: [{ role: "assistant", content: "x" }] }))).status).toBe(400);
  });
});

describe("POST /api/mashbakni with the fake driver (flow 10, CL-13)", () => {
  it("streams text with the allowed member link and the made-up one as plain text", async () => {
    getViewer.mockResolvedValue(P.member);
    const body = chatBody("Who should I meet?", "ar");
    const res = await chat(req("/api/mashbakni", body));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-mashbakni-limit")).toBeNull();
    const text = await res.text();
    expect(text).toMatch(/\]\(\/ar\/app\/members\/[0-9a-f-]{36}\)/);
    expect(text).not.toContain(FAKE_UNKNOWN_ID);
    expect(text).toContain("عضو غير موجود");
    expect(await status(body.requestId)).toMatchObject({ status: "done", kind: "chat" });
  });

  it("the same requestId twice answers once, then duplicate", async () => {
    getViewer.mockResolvedValue(P.member);
    const body = chatBody();
    await (await chat(req("/api/mashbakni", body))).text();
    const again = await chat(req("/api/mashbakni", body));
    expect(again.headers.get("x-mashbakni-limit")).toBe("duplicate");
  });

  it("X-Mashbakni-Limit: daily after 30 chats today, with the localized text", async () => {
    const m = await loadProfile(await makeMember());
    getViewer.mockResolvedValue(m);
    await service(
      `insert into ai_calls (id, member_id, kind, day, month, status, reserved_usd)
       select gen_random_uuid(), $1, 'chat', (now() at time zone 'Asia/Jerusalem')::date,
              date_trunc('month', now() at time zone 'Asia/Jerusalem')::date, 'done', 0.06 from generate_series(1, 30)`, [m.id],
    );
    const res = await chat(req("/api/mashbakni", chatBody("q", "he")));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-mashbakni-limit")).toBe("daily");
    expect(await res.text()).toBe((await import("@/i18n/messages/assistant.json")).he.chat.daily);
  });
});

describe("pitch and writer", () => {
  it("fake: ai true; a job the member cannot see gives an empty text", async () => {
    getViewer.mockResolvedValue(P.member);
    const r = await (await pitch(req("/api/mashbakni/pitch", { requestId: randomUUID(), locale: "en", jobId, insiderId: P.other.id }))).json();
    expect(r.ai).toBe(true);
    expect(r.text).toContain("Hi Insider,");
    const none = await (await pitch(req("/api/mashbakni/pitch", { requestId: randomUUID(), locale: "en", jobId: randomUUID(), insiderId: P.other.id }))).json();
    expect(none).toEqual({ text: "", ai: false });
    const w = await (await profile(req("/api/mashbakni/profile", { requestId: randomUUID(), locale: "en", notes: "", headline: "Data Analyst", company: "Beta", sector: "", years: "5" }))).json();
    expect(w).toMatchObject({ ai: true, headline: "Data Analyst at Beta" });
  });

  it("templates when AI is off", async () => {
    vi.resetModules();
    vi.stubEnv("AI_FAKE", "");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
    vi.stubEnv("AI_PROVIDER", "");
    const off = { pitch: (await import("@/app/api/mashbakni/pitch/route")).POST, profile: (await import("@/app/api/mashbakni/profile/route")).POST };
    getViewer.mockResolvedValue(P.member);
    const id = randomUUID();
    const r = await (await off.pitch(req("/api/mashbakni/pitch", { requestId: id, locale: "en", jobId, insiderId: P.other.id }))).json();
    expect(r.ai).toBe(false);
    expect(r.text).toMatch(/^Hi Insider,\nI'm Route Member, Data Analyst at Beta\. I saw the ".+" role at .+ and I think my 5 years of experience fit it well\./);
    const w = await (await off.profile(req("/api/mashbakni/profile", { requestId: randomUUID(), locale: "en", notes: "", headline: "", company: "", sector: "", years: "" }))).json();
    expect(w).toEqual({
      headline: "Data Analyst at Beta",
      bio: "Data Analyst at Beta with 5 years of experience. Happy to connect with members, share experience and help with referrals.",
      ai: false,
    });
    expect(await status(id)).toBeUndefined(); // nothing reserved when off
  });
});

describe("the real call path with a stubbed client (no network)", () => {
  async function real(stub: { create?: (...a: unknown[]) => unknown; stream?: (...a: unknown[]) => unknown }) {
    vi.resetModules();
    vi.stubEnv("AI_FAKE", "");
    vi.stubEnv("AI_PROVIDER", "anthropic");
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-test-not-real");
    const client = await import("@/server/ai/client");
    client.__setAiClientForTest({ provider: "anthropic", messages: { create: vi.fn(stub.create), stream: vi.fn(stub.stream) } as never });
    return {
      chat: (await import("@/app/api/mashbakni/route")).POST,
      profile: (await import("@/app/api/mashbakni/profile/route")).POST,
      pitch: (await import("@/app/api/mashbakni/pitch/route")).POST,
    };
  }
  const msg = (text: string, stop = "end_turn", extra: Record<string, unknown> = {}) => ({
    content: [{ type: "text", text }], stop_reason: stop, stop_details: null,
    usage: { input_tokens: 900, output_tokens: 120, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, ...extra,
  });
  const wBody = () => ({ requestId: randomUUID(), locale: "en", notes: "Led a team of 4", headline: "Data Analyst", company: "Beta", sector: "", years: "5" });

  it("writer: structured output is used; invented numbers are refused (template, error code)", async () => {
    getViewer.mockResolvedValue(P.member);
    let params: Record<string, unknown> = {};
    const ok = await real({ create: (p) => { params = p as never; return msg(JSON.stringify({ headline: "Data Analyst at Beta", bio: "I lead a team of 4 with 5 years of experience." })); } });
    const b1 = wBody();
    expect(await (await ok.profile(req("/api/mashbakni/profile", b1))).json()).toEqual({ headline: "Data Analyst at Beta", bio: "I lead a team of 4 with 5 years of experience.", ai: true });
    expect(params).toMatchObject({ model: "claude-sonnet-5-5", max_tokens: 1000, output_config: { effort: "medium", format: { type: "json_schema" } } });
    expect(params).not.toHaveProperty("thinking");
    expect(params).not.toHaveProperty("temperature");

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const bad = await real({ create: () => msg(JSON.stringify({ headline: "Senior analyst", bio: "15 years of experience leading 40 people." })) });
    const b2 = wBody();
    const r = await (await bad.profile(req("/api/mashbakni/profile", b2))).json();
    expect(r.ai).toBe(false);
    expect(r.bio).toContain("with 5 years of experience");
    expect(await status(b2.requestId)).toMatchObject({ status: "done", error: "invented_numbers" });
    expect(warn.mock.calls.some((c) => String(c[0]).includes("writer.invented"))).toBe(true);
    warn.mockRestore();
  });

  it("pitch: a refusal or an error gives the template and settles refused or failed", async () => {
    getViewer.mockResolvedValue(P.member);
    const refused = await real({ create: () => msg("", "refusal", { stop_details: { type: "refusal", category: "cyber", explanation: null } }) });
    const id = randomUUID();
    const r = await (await refused.pitch(req("/api/mashbakni/pitch", { requestId: id, locale: "en", jobId, insiderId: P.other.id }))).json();
    expect(r.ai).toBe(false);
    expect(await status(id)).toMatchObject({ status: "refused", error: "refusal:cyber" });

    const broken = await real({ create: () => { throw Object.assign(new Error("overloaded"), { status: 529 }); } });
    const id2 = randomUUID();
    expect((await (await broken.pitch(req("/api/mashbakni/pitch", { requestId: id2, locale: "en", jobId, insiderId: P.other.id }))).json()).ai).toBe(false);
    expect(await status(id2)).toMatchObject({ status: "failed", error: "api_529" });
  });

  it("chat: text deltas stream through the link filter; a refusal appends chat.refused and settles refused", async () => {
    getViewer.mockResolvedValue(P.member);
    let params: Record<string, unknown> = {};
    const events = (parts: string[]) => parts.map((text) => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }));
    const fakeStream = (parts: string[], final: ReturnType<typeof msg>) => (p: unknown) => {
      params = p as never;
      return {
        async *[Symbol.asyncIterator]() { yield { type: "message_start" }; yield* events(parts); },
        finalMessage: async () => final,
        currentMessage: undefined,
      };
    };
    const s = await real({ stream: fakeStream(["Try [x](https://evil.example.com) and ", "[ok](/en/app/asks)."], msg("")) });
    const b = chatBody();
    const text = await (await s.chat(req("/api/mashbakni", b))).text();
    expect(text).toBe("Try x and [ok](/en/app/asks).");
    expect(params).toMatchObject({
      model: "claude-sonnet-5-5", max_tokens: 4000, cache_control: { type: "ephemeral" }, output_config: { effort: "low" },
      messages: [{ role: "user", content: "Who works at Acme?" }],
    });
    const system = params.system as { text: string; cache_control?: unknown }[];
    expect(system).toHaveLength(2);
    expect(system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(system[1].cache_control).toBeUndefined();
    expect(system[1].text).toContain("Route Member");
    expect(await status(b.requestId)).toMatchObject({ status: "done", error: null });

    const r = await real({ stream: fakeStream([], msg("", "refusal", { stop_details: { type: "refusal", category: null, explanation: null } })) });
    const b2 = chatBody();
    const refusedText = await (await r.chat(req("/api/mashbakni", b2))).text();
    expect(refusedText).toBe((await import("@/i18n/messages/assistant.json")).en.chat.refused);
    expect(await status(b2.requestId)).toMatchObject({ status: "refused", error: "refusal:none" });
  });

  it("chat: an API error before any text answers chat.error and does not count against the day", async () => {
    getViewer.mockResolvedValue(P.member);
    const s = await real({ stream: () => ({
      async *[Symbol.asyncIterator]() { throw Object.assign(new Error("rate limited"), { status: 429 }); },
      finalMessage: async () => { throw new Error("no"); }, currentMessage: undefined,
    }) });
    const b = chatBody();
    const text = await (await s.chat(req("/api/mashbakni", b))).text();
    expect(text).toBe((await import("@/i18n/messages/assistant.json")).en.chat.error);
    expect(await status(b.requestId)).toMatchObject({ status: "failed", error: "api_429" });
  });
});

describe("aiUsageSummary (admin card)", () => {
  it("admins see this month's totals; members see zeros", async () => {
    getViewer.mockResolvedValue(P.admin);
    await service("update profiles set status = 'active' where id = $1", [P.admin.id]);
    const s = await repo.aiUsageSummary();
    expect(s.month).toMatch(/^\d{4}-\d{2}$/);
    expect(s.calls).toBeGreaterThan(0);
    expect(s.costUsd).toBeGreaterThan(0);
    expect(s.capUsd).toBe(50);
    expect(s.paused).toBe(false);
    getViewer.mockResolvedValue(P.member);
    expect(await repo.aiUsageSummary()).toMatchObject({ calls: 0, costUsd: 0, members: 0 });
  });
});
