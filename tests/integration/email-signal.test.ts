import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { GET as clickRoute, HEAD as clickHead } from "@/app/api/e/c/[track]/route";
import { GET as openRoute, HEAD as openHead } from "@/app/api/e/o/[track]/route";
import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { memberRecipient, notify } from "@/server/notify";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// Email opens and clicks (PLAN D59): emails to members carry a track id, the two routes record the first open and the
// first click, account messages are never tracked, and the Admin overview reads totals.
const UA = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148" };
const open = (track: string, headers: Record<string, string> = UA) =>
  openRoute(new Request(`http://localhost:3000/api/e/o/${track}`, { headers }), { params: Promise.resolve({ track }) });
const click = (track: string, p: string, headers: Record<string, string> = UA) =>
  clickRoute(new Request(`http://localhost:3000/api/e/c/${track}?p=${encodeURIComponent(p)}`, { headers }), { params: Promise.resolve({ track }) });
type Row = { track: string | null; html: string; body: string; opened_at: Date | null; clicked_at: Date | null };
const rowOf = async (member: string, template: string) =>
  (await service<Row>("select track, html, body, opened_at, clicked_at from message_log where member_id = $1 and template = $2 and channel = 'email'", [member, template])).rows[0];

let t0: Date;
let member: string;
let admin: string;

beforeAll(async () => {
  t0 = await dbNow();
  member = await makeMember();
  admin = await makeMember({ role: "admin" });
});
afterAll(async () => {
  await cleanupSince(t0);
  await closePools();
});

describe("email opens and clicks", () => {
  it("an email to a member carries a track id, the open image and a tracked button; the text part keeps the direct link", async () => {
    const to = (await memberRecipient(member))!;
    expect(await notify("connection_accepted", to, { from: "Omar", fromId: member }, { defer: true })).toBe("queued");
    const r = await rowOf(member, "connection_accepted");
    expect(r.track).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.html).toContain(`/api/e/o/${r.track}"`);
    expect(r.html).toContain(`/api/e/c/${r.track}?p=%2F${to.locale}%2Fapp%2Fmembers%2F${member}"`);
    expect(r.body).toContain(`/${to.locale}/app/members/${member}`);
    expect(r.body).not.toContain("/api/e/");
    expect(r.opened_at).toBeNull();
    expect(r.clicked_at).toBeNull();
  });

  it("account messages and emails to people who are not members are never tracked", async () => {
    const to = (await memberRecipient(member))!;
    await notify("application_approved", to, {}, { defer: true });
    const r = await rowOf(member, "application_approved");
    expect(r.track).toBeNull();
    expect(r.html).not.toContain("/api/e/");
    const email = `applicant-${Date.now().toString(36)}@mashbak.test`;
    await notify("broadcast", { email, locale: "en", name: "Lina" }, { title: "T", message: "M" }, { defer: true });
    const x = (await service<Row>("select track, html from message_log where recipient = $1", [email])).rows[0];
    expect(x.track).toBeNull();
    expect(x.html).not.toContain("/api/e/");
  });

  it("the image records the first open only, and answers with a GIF whatever the id", async () => {
    const { track } = await rowOf(member, "connection_accepted");
    expect((await openHead()).status).toBe(200);
    const quiet: Record<string, string>[] = [{}, { "user-agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" }];
    for (const ua of quiet) expect((await open(track!, ua)).status).toBe(200);
    expect((await rowOf(member, "connection_accepted")).opened_at).toBeNull();
    const res = await open(track!);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/gif");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(Buffer.from(await res.arrayBuffer()).subarray(0, 6).toString()).toBe("GIF89a");
    const first = (await rowOf(member, "connection_accepted")).opened_at!;
    expect(first).toBeInstanceOf(Date);
    await open(track!);
    expect((await rowOf(member, "connection_accepted")).opened_at!.getTime()).toBe(first.getTime());
    for (const bad of ["x", "00000000-0000-4000-8000-000000000000"]) expect((await open(bad)).status).toBe(200);
  });

  it("the button records the first click, counts as an open, and only ever redirects inside the site", async () => {
    const to = (await memberRecipient(member))!;
    await notify("connection_request", to, { from: "Omar", message: "Hi", fromId: member }, { defer: true });
    const { track } = await rowOf(member, "connection_request");
    const page = `/${to.locale}/app/activity`;
    const head = clickHead(new Request(`http://localhost:3000/api/e/c/${track}?p=${encodeURIComponent(page)}`));
    expect(head.status).toBe(302);
    expect((await rowOf(member, "connection_request")).clicked_at).toBeNull();
    const res = await click(track!, page);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(page);
    expect(res.headers.get("set-cookie")).toBeNull();
    const r = await rowOf(member, "connection_request");
    expect(r.clicked_at).toBeInstanceOf(Date);
    expect(r.opened_at).toBeInstanceOf(Date);
    await click(track!, page);
    expect((await rowOf(member, "connection_request")).clicked_at!.getTime()).toBe(r.clicked_at!.getTime());
    for (const bad of ["https://evil.example/x", "//evil.example", "/\\evil.example", "/app/jobs"]) {
      expect((await click(track!, bad)).headers.get("location"), bad).toBe("/");
    }
    // an unknown id still leads to the page
    expect((await click("00000000-0000-4000-8000-000000000000", page)).headers.get("location")).toBe(page);
  });

  it("the Admin overview counts sent tracked emails, opens and clicks as totals", async () => {
    vi.mocked(getViewer).mockResolvedValue({ id: admin, status: "active", role: "admin" } as Profile);
    const before = await repo.memberHealth();
    // local sends are simulated: mark this test's two tracked rows as sent, as production would
    await service("update message_log set status = 'sent', sent_at = now() where member_id = $1 and track is not null", [member]);
    const after = await repo.memberHealth();
    expect(after.emails - before.emails).toBe(2);
    expect(after.opened - before.opened).toBe(2);
    expect(after.clicked - before.clicked).toBe(1);
  });
});
