import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
// Graph is mocked: never real mail (D17).
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { notify, notifyMember, retryDue } from "@/server/notify";
import { emailMode, graphSend } from "@/server/notify/email";
import { onAskReply } from "@/server/notify/hooks";
import { CLAIM_LEASE_SEC, claimById, claimNextBulk } from "@/server/notify/outbox";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// notify() options and the ask reply hook (CL-12; docs/plans/M4.md decisions 2, 11 to 13), plus the outbox send
// pipeline after the lead's M2 review: claim and lease in a short transaction, Graph called with no connection held,
// the result recorded afterwards; unknown outcomes wait; suspended members get nothing.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const mode = vi.mocked(emailMode);
const send = vi.mocked(graphSend);

const notes = async (member: string, kind?: string) =>
  (await service<{ kind: string; link: string | null; title: Record<string, string> }>(
    "select kind, link, title from notifications where member_id = $1 and ($2::text is null or kind = $2) order by created_at", [member, kind ?? null],
  )).rows;
const logRows = async (member: string) =>
  (await service<{ id: string; channel: string; template: string; status: string; batch: string | null; html: string | null; body: string | null; locale: string; subject: string; attempts: number; next_attempt_at: Date | null; error: string | null }>(
    "select * from message_log where member_id = $1 order by created_at, channel", [member],
  )).rows;
const secondsUntil = (d: Date | null) => (d ? (d.getTime() - Date.now()) / 1000 : NaN);

async function member(o: { name?: string; locale?: "ar" | "en" | "he" } = {}) {
  const id = await makeMember({ name: o.name });
  await service("update profiles set locale = $2 where id = $1", [id, o.locale ?? "ar"]);
  return { id, email: (await service<{ email: string }>("select email from profiles where id = $1", [id])).rows[0].email };
}
const to = (m: { id: string; email: string }, locale: "ar" | "en" | "he" = "en") => ({ memberId: m.id, email: m.email, locale, name: "Test" });

beforeEach(async () => {
  viewer.mockReset();
  signIn(null);
  mode.mockReset();
  mode.mockReturnValue("simulated");
  send.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await service("update message_log set status = 'skipped' where status = 'pending'"); // only this test's rows are due
});
let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
afterAll(async () => {
  await cleanupSince(started);
  await closePools();
});

describe("notify() options (CL-12)", () => {
  it("once: a second call with the same key writes nothing and returns duplicate", async () => {
    const m = await member();
    const key = `test:${randomUUID()}`;
    expect(await notify("broadcast", to(m), { title: "T", message: "M" }, { once: key })).toBe("queued");
    expect(await notify("broadcast", to(m), { title: "T", message: "M" }, { once: key })).toBe("duplicate");
    expect(await notes(m.id, "broadcast")).toHaveLength(1);
    expect((await logRows(m.id)).filter((r) => r.channel === "email")).toHaveLength(1);
  });

  it("batch rows are tagged and never flushed inline", async () => {
    const m = await member();
    expect(await notify("broadcast", to(m), { title: "T", message: "M" }, { batch: "broadcast:test" })).toBe("queued");
    const [row] = await logRows(m.id);
    expect(row).toMatchObject({ channel: "email", status: "pending", batch: "broadcast:test", attempts: 0 });
    expect(retryDue).toBeDefined();
    expect(await retryDue(100)).toMatchObject({ processed: 0 }); // the transactional lane ignores batch rows
    expect((await logRows(m.id))[0].status).toBe("pending");
  });

  it("ctaPath: an internal /app path is used for the in-app link and the email CTA; anything else falls back", async () => {
    const m = await member();
    await notify("broadcast", to(m), { title: "One", message: "M" }, { ctaPath: "/app/events" });
    await notify("broadcast", to(m), { title: "Two", message: "M" }, { ctaPath: "https://evil.example/app" });
    await notify("broadcast", to(m), { title: "Three", message: "M" }, { ctaPath: "/app//evil.example" });
    await notify("broadcast", to(m), { title: "Four", message: "M" }, { ctaPath: "/apple" });
    expect((await notes(m.id, "broadcast")).map((n) => n.link)).toEqual(["/app/events", "/app", "/app", "/app"]);
    const first = (await logRows(m.id)).find((r) => r.subject === "One")!;
    // the button of an email to a member goes through the click route to the same page (D59); the text part is direct
    expect(first.html).toMatch(/href="http:\/\/localhost:3000\/api\/e\/c\/[0-9a-f-]{36}\?p=%2Fen%2Fapp%2Fevents"/);
    expect(first.body).toContain("http://localhost:3000/en/app/events");
  });

  it("bulk emails carry the signed unsubscribe link for their category; transactional emails do not", async () => {
    const m = await member({ locale: "he" });
    await notify("broadcast", to(m, "he"), { title: "News", message: "M" }, { batch: "broadcast:x" });
    await notify("weekly_digest", to(m, "he"), { digest: "D" }, { batch: "digest:x" });
    await notify("connection_request", to(m, "he"), { from: "X", message: "M", fromId: m.id });
    const rows = (await logRows(m.id)).filter((r) => r.channel === "email");
    const by = (t: string) => rows.find((r) => r.template === t)!;
    expect(by("broadcast").html).toMatch(/http:\/\/localhost:3000\/he\/unsubscribe\?t=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
    expect(by("broadcast").html).toContain("הפסקת המיילים האלה");
    expect(by("broadcast").body).toMatch(/\/he\/unsubscribe\?t=/);
    expect(by("weekly_digest").html).toMatch(/\/he\/unsubscribe\?t=/);
    expect(by("broadcast").html).not.toBe(by("weekly_digest").html);
    expect(by("connection_request").html).not.toContain("unsubscribe");
    // no member, no link
    const email = `nm4-${randomUUID().slice(0, 8)}@mashbak.test`;
    await notify("broadcast", { email, locale: "en" }, { title: "T", message: "M" });
    expect((await service<{ html: string }>("select html from message_log where recipient = $1", [email])).rows[0].html).not.toContain("unsubscribe");
  });

  it("suspended members get nothing through notifyMember (memberRecipient is active-only)", async () => {
    const m = await member();
    await service("update profiles set status = 'suspended' where id = $1", [m.id]);
    await notifyMember("connection_accepted", m.id, { from: "X", fromId: m.id });
    expect(await notes(m.id)).toEqual([]);
    expect(await logRows(m.id)).toEqual([]);
  });
});

describe("onAskReply (decision 2)", () => {
  it("writes exactly one ask_reply in-app row and one email to the author, in the author's locale, with the replier's name", async () => {
    const author = await member({ locale: "he", name: "Author Person" });
    const replier = await member({ name: "Rami Haddad" });
    signIn(author.id);
    const askId = await repo.createAsk(author.id, { kind: "ask", title: "Need a mentor for QA to Product", body: "", tags: [] });
    signIn(replier.id);
    expect(await repo.replyAsk(askId, replier.id, "Happy to help, let us talk.")).toBe("ok");
    await onAskReply(askId, replier.id, "Happy to help, let us talk.");

    const n = await notes(author.id, "ask_reply");
    expect(n).toHaveLength(1);
    expect(n[0].link).toBe(`/app/asks/${askId}`);
    expect(n[0].title.he).toBe("תגובה מRami Haddad לשאלה שלך"); // no slash forms (16 Nov review, CT-03)
    const mails = (await logRows(author.id)).filter((r) => r.channel === "email" && r.template === "ask_reply");
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ locale: "he", subject: "תגובה מRami Haddad לשאלה שלך" });
    expect(mails[0].body).toContain("Happy to help, let us talk.");
    expect(await notes(replier.id, "ask_reply")).toEqual([]);
  });

  it("unknown ids, a member who did not reply, and long messages resolve without throwing", async () => {
    await expect(onAskReply(randomUUID(), randomUUID(), "x")).resolves.toBeUndefined();
    await expect(onAskReply("not-a-uuid", "nope", "x")).resolves.toBeUndefined();
    const author = await member();
    const other = await member();
    signIn(author.id);
    const askId = await repo.createAsk(author.id, { kind: "offer", title: "Offer without replies", body: "", tags: [] });
    await onAskReply(askId, other.id, "I never replied");
    expect(await notes(author.id)).toEqual([]);

    signIn(other.id);
    await repo.replyAsk(askId, other.id, "A".repeat(10));
    await onAskReply(askId, other.id, "B".repeat(3000));
    const mail = (await logRows(author.id)).find((r) => r.template === "ask_reply")!;
    expect(mail.body).toContain("B".repeat(1500));
    expect(mail.body).not.toContain("B".repeat(1501));
  });
});

describe("outbox send pipeline (lead review of the M2 outbox)", () => {
  it("the claim commits before the Graph call: the row is leased and its attempt counted while Graph runs", async () => {
    mode.mockReturnValue("real");
    const m = await member();
    let seen: { attempts: number; lease: number } | null = null;
    send.mockImplementation(async () => {
      const r = (await service<{ attempts: number; next_attempt_at: Date }>("select attempts, next_attempt_at from message_log where member_id = $1 and channel = 'email'", [m.id])).rows[0];
      seen = { attempts: r.attempts, lease: secondsUntil(r.next_attempt_at) };
      expect(await retryDue(100)).toMatchObject({ processed: 0 }); // nobody else can take it meanwhile
      return { status: "sent" };
    });
    await notify("connection_accepted", to(m), { from: "X", fromId: m.id });
    expect(seen).not.toBeNull();
    expect(seen!.attempts).toBe(1);
    expect(seen!.lease).toBeGreaterThan(CLAIM_LEASE_SEC - 30);
    expect((await logRows(m.id)).find((r) => r.channel === "email")).toMatchObject({ status: "sent", attempts: 1, next_attempt_at: null });
  });

  it("a claimed row whose result was never recorded stays away for the lease (no immediate re-pick)", async () => {
    const m = await member();
    await notify("broadcast", to(m), { title: "T", message: "M" }, { batch: `broadcast:${randomUUID()}` });
    const row = (await logRows(m.id)).find((r) => r.channel === "email")!;
    const claimed = await claimById(row.id);
    expect(claimed).toMatchObject({ id: row.id, attempts: 1 });
    expect(await claimById(row.id)).toBeNull();
    const next = await claimNextBulk();
    expect(next?.id).not.toBe(row.id);
    if (next) await service("update message_log set status = 'skipped' where id = $1", [next.id]);
    const after = (await logRows(m.id)).find((r) => r.id === row.id)!;
    expect(after).toMatchObject({ status: "pending", attempts: 1 });
    expect(secondsUntil(after.next_attempt_at)).toBeGreaterThan(CLAIM_LEASE_SEC - 30);
  });

  it("an unknown outcome (timeout after the request left) waits at least an hour instead of the 5-minute backoff", async () => {
    mode.mockReturnValue("real");
    send.mockResolvedValue({ status: "failed", error: "The operation was aborted due to timeout", unknown: true });
    const m = await member();
    await notify("connection_accepted", to(m), { from: "X", fromId: m.id });
    const row = (await logRows(m.id)).find((r) => r.channel === "email")!;
    expect(row).toMatchObject({ status: "pending", attempts: 1 });
    expect(row.error).toMatch(/^unknown outcome: /);
    expect(secondsUntil(row.next_attempt_at)).toBeGreaterThan(59 * 60);
  });

  it("the inline flush passes its remaining budget (3 s at most) to the Graph call, token included", async () => {
    mode.mockReturnValue("real");
    send.mockResolvedValue({ status: "sent" });
    const m = await member();
    await notify("connection_accepted", to(m), { from: "X", fromId: m.id });
    expect(send).toHaveBeenCalledTimes(1);
    const timeout = send.mock.calls[0][0].timeoutMs!;
    expect(timeout).toBeGreaterThan(0);
    expect(timeout).toBeLessThanOrEqual(3000);
  });
});
