import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => {
  const getViewer = vi.fn();
  return { getViewer, requireMember: vi.fn(() => getViewer()), requireAdmin: vi.fn(() => getViewer()) };
});
vi.mock("@/server/notify/hooks", () => ({ onAskReply: vi.fn(async () => {}) }));
vi.mock("@/server/notify/bulk", () => ({ enqueueBroadcast: vi.fn(async () => {}) }));

import { getViewer } from "@/lib/session";
import { createAsk, replyAsk, setAskStatus } from "@/server/actions/asks";
import { sendBroadcast } from "@/server/actions/broadcast";
import { enqueueBroadcast } from "@/server/notify/bulk";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Server actions for asks and the admin broadcast, against the real database (review findings A3, A4, A6, A7; M6, D3).
const viewer = vi.mocked(getViewer);
const signIn = (id: string, role: "member" | "admin" = "member") => viewer.mockResolvedValue({ id, role, status: "active" } as Profile);
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ locale: "ar", ...o })) f.set(k, v);
  return f;
};
async function redirected(p: Promise<unknown>): Promise<string> {
  const e = (await p.then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url, "expected a redirect").toBeTruthy();
  return e!.url!;
}
const DAY_KEY = (key: string) => service<{ count: number }>(
  "select count from rate_limits where key = $1 and window_start = to_timestamp(floor(extract(epoch from now()) / 86400) * 86400)", [key]);
const INITIAL = { error: null, values: null, n: 0 };

beforeEach(() => {
  viewer.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(closePools);

describe("createAsk (review A4, A6)", () => {
  it("a validation error returns the member's text (CRLF folded) and creates nothing; tags are normalised, not refused", async () => {
    const a = await makeMember();
    signIn(a);
    const body = "سطر أول\r\nسطر ثانٍ";
    const state = await createAsk(INITIAL, form({ kind: "offer", title: "abc", body, tags: "x" }));
    expect(state).toEqual({ error: "title", values: { kind: "ask", title: "abc", body: "سطر أول\nسطر ثانٍ", tags: "x" }, n: 1 }); // a post is always a help request (PLAN D69)
    expect((await service("select 1 from asks where member_id = $1", [a])).rows).toHaveLength(0);

    const tags = `a,b,c,d,e,f,g,${"x".repeat(50)}`;
    const url = await redirected(createAsk(state, form({ kind: "ask", title: "Looking for a mentor", body, tags })));
    expect(url).toMatch(/^\/ar\/app\/asks\/[0-9a-f-]{36}\?posted=1$/);
    const [row] = (await service<{ body: string; tags: string[] }>("select body, tags from asks where member_id = $1", [a])).rows;
    expect(row).toEqual({ body: "سطر أول\nسطر ثانٍ", tags: ["a", "b", "c", "d", "e", "f"] });
    expect((await DAY_KEY(`ask:${a}`)).rows[0].count).toBe(1);
  });

  it("refused posts do not count; the sixth post of the day returns rate with the text kept", async () => {
    const a = await makeMember();
    signIn(a);
    for (let i = 0; i < 3; i++) await createAsk(INITIAL, form({ kind: "ask", title: "no" }));
    expect((await DAY_KEY(`ask:${a}`)).rows).toHaveLength(0);
    for (let i = 0; i < 5; i++) await redirected(createAsk(INITIAL, form({ kind: "ask", title: `Post number ${i}` })));
    const state = await createAsk(INITIAL, form({ kind: "ask", title: "Post number 6", body: "keep me", tags: "t" }));
    expect(state).toMatchObject({ error: "rate", values: { title: "Post number 6", body: "keep me", tags: "t" } });
    expect((await service("select 1 from asks where member_id = $1", [a])).rows).toHaveLength(5);
  });
});

describe("replyAsk (review A6)", () => {
  it("only a saved reply spends the allowance: duplicate and own replies do not", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const [{ id }] = (await service<{ id: string }>("insert into asks (member_id, kind, title) values ($1, 'ask', 'A question for replies') returning id", [a])).rows;
    signIn(b);
    expect(await redirected(replyAsk(form({ ask_id: id, message: "Happy to help" })))).toBe(`/ar/app/asks/${id}?replied=1`);
    expect(await redirected(replyAsk(form({ ask_id: id, message: "Again" })))).toBe(`/ar/app/asks/${id}?error=duplicate`);
    expect((await DAY_KEY(`askreply:${b}`)).rows[0].count).toBe(1);
    signIn(a);
    expect(await redirected(replyAsk(form({ ask_id: id, message: "My own" })))).toBe(`/ar/app/asks/${id}?error=own`);
    expect((await DAY_KEY(`askreply:${a}`)).rows).toHaveLength(0);
  });
});

describe("setAskStatus (review A7)", () => {
  it("a non-author or a stale form goes back to the post instead of throwing", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const [{ id }] = (await service<{ id: string }>("insert into asks (member_id, kind, title) values ($1, 'ask', 'Status test post') returning id", [a])).rows;
    signIn(b);
    expect(await redirected(setAskStatus(form({ id, status: "closed" })))).toBe(`/ar/app/asks/${id}`);
    expect((await service<{ status: string }>("select status from asks where id = $1", [id])).rows[0].status).toBe("open");
    const gone = randomUUID();
    expect(await redirected(setAskStatus(form({ id: gone, status: "closed" })))).toBe(`/ar/app/asks/${gone}`);
    signIn(a);
    expect(await redirected(setAskStatus(form({ id, status: "closed" })))).toBe(`/ar/app/asks/${id}`);
    expect((await service<{ status: string }>("select status from asks where id = $1", [id])).rows[0].status).toBe("closed");
  });
});

describe("sendBroadcast nonce (review A3, D7)", () => {
  it("the same form submitted twice creates one broadcast, enqueues once, and both land on the same notice", async () => {
    const admin = await makeMember({ role: "admin" });
    signIn(admin, "admin");
    const title = `Nonce test ${randomUUID()}`;
    const nonce = randomUUID();
    const f = () => form({ title, message: "Twice submitted", audience: "all", nonce });
    vi.mocked(enqueueBroadcast).mockClear();
    const first = await redirected(sendBroadcast(f()));
    const second = await redirected(sendBroadcast(f()));
    expect(first).toMatch(/^\/ar\/admin\/notifications\?sent=\d+#broadcast$/);
    expect(second).toBe(first);
    expect((await service("select 1 from broadcasts where title ->> 'ar' = $1", [title])).rows).toHaveLength(1);
    expect(enqueueBroadcast).toHaveBeenCalledTimes(1);
  });
});
