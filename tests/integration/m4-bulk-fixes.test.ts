import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BroadcastInput, Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
// Graph is mocked (never real mail, D17): simulated unless a test switches emailMode to real.
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(), graphSend: vi.fn(), graphSendMime: vi.fn() };
});

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { claimLease, releaseLease } from "@/server/cron";
import { closePools } from "@/server/db";
import { notify } from "@/server/notify";
import { enqueueBroadcast, jerusalemDate, resumeBulk, sendBulk, sendWeeklyDigest, BULK_MAX_ERROR_PASSES } from "@/server/notify/bulk";
import { emailMode, graphSend } from "@/server/notify/email";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// M4 pre-merge review fixes D1 to D7 and D9b (docs/plans/M4.md findings): notify errors keep a bulk run open, the bulk
// lane keeps a minimum send budget and re-checks the recipient at send time, resumes run under leases that only their
// holder releases, a forced digest does not suppress the next Sunday, and a broadcast nonce stops double submits.
const viewer = vi.mocked(getViewer);
const mode = vi.mocked(emailMode);
const send = vi.mocked(graphSend);
const DAY = 864e5;
let sunday = 0;
/** 09:00 Asia/Jerusalem on a fresh Sunday in 2031 (bulk.test.ts uses 2030). */
const nextSunday = () => new Date(Date.UTC(2031, 0, 5 + 14 * sunday++, 7));
const ago = (now: Date, days: number) => new Date(now.getTime() - days * DAY);

async function member(o: { prefs?: object; sector?: string } = {}) {
  const id = await makeMember();
  await service("update profiles set locale = 'en', notify_prefs = $2::jsonb, notify_email = true, sector = $3 where id = $1", [
    id, JSON.stringify(o.prefs ?? {}), o.sector ?? null,
  ]);
  return id;
}
async function companyWithJob(now: Date, follower: string) {
  const slug = `bulkfix-${randomUUID().slice(0, 8)}`;
  const companyId = (await service<{ id: string }>("insert into companies (slug, name) values ($1, $1) returning id", [slug])).rows[0].id;
  await service("insert into company_follows (member_id, company_id) values ($1, $2)", [follower, companyId]);
  await service("insert into jobs (title, company, company_id, source, created_at, expires_at) values ('Engineer', $1, $2, 'member', $3, $4)", [
    slug, companyId, ago(now, 1), new Date(now.getTime() + 30 * DAY),
  ]);
}
const digestRows = async (memberId: string, week: string) =>
  (await service("select id from message_log where member_id = $1 and batch = $2", [memberId, `digest:${week}`])).rowCount;
const runOf = async (week: string) =>
  (await service<{ finished_at: Date | null; forced: boolean; error_passes: number }>("select finished_at, forced, error_passes from digest_runs where week = $1", [week])).rows[0];
const failFor = (id: string) => service("insert into testfx.notify_fail (member_id) values ($1) on conflict do nothing", [id]);
const unfail = (id: string) => service("delete from testfx.notify_fail where member_id = $1", [id]);

beforeEach(async () => {
  viewer.mockReset();
  viewer.mockResolvedValue(null);
  mode.mockReset();
  mode.mockReturnValue("simulated");
  send.mockReset();
  send.mockResolvedValue({ status: "sent" });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await service("delete from cron_leases");
});
let started: Date;
beforeAll(async () => {
  started = await dbNow();
  // A notify() failure for chosen members: the in-app insert raises, so the whole notify transaction rolls back.
  await service("create schema if not exists testfx");
  await service("create table if not exists testfx.notify_fail (member_id uuid primary key)");
  await service(`create or replace function testfx.notify_fail_fn() returns trigger language plpgsql as $$
    begin
      if exists (select 1 from testfx.notify_fail where member_id = new.member_id) then raise exception 'test: notify failure'; end if;
      return new;
    end $$`);
  await service("drop trigger if exists testfx_notify_fail on notifications");
  await service("create trigger testfx_notify_fail before insert on notifications for each row execute function testfx.notify_fail_fn()");
});
afterAll(async () => {
  await service("drop trigger if exists testfx_notify_fail on notifications");
  await service("drop schema if exists testfx cascade");
  await cleanupSince(started);
  await service("delete from broadcasts where created_at >= $1", [started]);
  await service("delete from digest_runs");
  await service("delete from cron_leases");
  await service("delete from companies where slug like 'bulkfix-%'");
  await closePools();
});

describe("D1: a notify() error is not a skip", () => {
  it("notify resolves 'error' on an internal failure", async () => {
    const m = await member();
    await failFor(m);
    expect(await notify("broadcast", { memberId: m, locale: "en", email: null }, { title: "T", message: "M" })).toBe("error");
    await unfail(m);
  });

  it("a digest member whose notify fails keeps the run open; resumeBulk delivers once the error clears", async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const [ok, bad] = [await member(), await member()];
    await companyWithJob(now, ok);
    await companyWithJob(now, bad);
    await failFor(bad);
    const first = await sendWeeklyDigest({ now });
    expect(first).toMatchObject({ done: false, errors: 1 });
    expect(await digestRows(ok, week)).toBe(1);
    expect(await digestRows(bad, week)).toBe(0);
    expect((await runOf(week)).finished_at).toBeNull();

    await unfail(bad);
    await resumeBulk(60_000);
    expect(await digestRows(bad, week)).toBe(1);
    expect(await digestRows(ok, week)).toBe(1);
    expect((await runOf(week)).finished_at).not.toBeNull();
  });

  it(`a member that keeps failing: the run is finalized after ${BULK_MAX_ERROR_PASSES} passes with errors`, async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const bad = await member();
    await companyWithJob(now, bad);
    await failFor(bad);
    for (let i = 1; i < BULK_MAX_ERROR_PASSES; i++) expect((await sendWeeklyDigest({ now })).done).toBe(false);
    expect((await sendWeeklyDigest({ now })).done).toBe(true);
    expect(await runOf(week)).toMatchObject({ error_passes: BULK_MAX_ERROR_PASSES, finished_at: expect.any(Date) });
    await unfail(bad);
  });

  it("a broadcast with a failing member stays queued; the next enqueue finishes it", async () => {
    const sector = `Fix ${randomUUID().slice(0, 6)}`;
    const [ok, bad] = [await member({ sector }), await member({ sector })];
    await failFor(bad);
    const { id } = await create({ audience: `sector:${sector}` });
    expect(await enqueueBroadcast(id)).toEqual({ queued: 1, done: false });
    expect((await service<{ status: string }>("select status from broadcasts where id = $1", [id])).rows[0].status).toBe("queued");
    await unfail(bad);
    expect(await enqueueBroadcast(id)).toEqual({ queued: 1, done: true });
    for (const m of [ok, bad]) expect((await service("select 1 from notifications where member_id = $1 and kind = 'broadcast'", [m])).rowCount).toBe(1);
  });
});

async function bulkRow(memberId: string | null, o: { template?: string } = {}) {
  const batch = `broadcast:${randomUUID()}`;
  await service(
    `insert into message_log (channel, template, recipient, member_id, status, subject, body, html, locale, batch, created_at)
     values ('email', $1, $2, $3, 'pending', 'S', 'T', '<p>T</p>', 'en', $4, now() - interval '10 minutes')`,
    [o.template ?? "broadcast", `fix-${randomUUID().slice(0, 8)}@mashbak.test`, memberId, batch],
  );
  return batch;
}
const rowState = async (batch: string) =>
  (await service<{ status: string; attempts: number }>("select status, attempts from message_log where batch = $1", [batch])).rows[0];

describe("sendBulk (D2, D3)", () => {
  beforeEach(async () => {
    mode.mockReturnValue("real");
    await service("update message_log set status = 'skipped' where status = 'pending'");
    await service("update message_log set sent_at = now() - interval '5 minutes' where provider = 'graph' and sent_at > now() - interval '60 seconds'");
  });

  it("D2: does not start a Graph send with less than MIN_SEND_MS of budget left", async () => {
    const batch = await bulkRow(await member());
    expect(await sendBulk({ perMinute: 25, budgetMs: 1000 })).toEqual({ sent: 0, failed: 0, throttled: false });
    expect(send).not.toHaveBeenCalled();
    expect(await rowState(batch)).toEqual({ status: "pending", attempts: 0 });
    expect(await sendBulk({ perMinute: 25, budgetMs: 10_000 })).toMatchObject({ sent: 1 });
  });

  it("D3: rows of members who unsubscribed, turned email off, were suspended or deleted are skipped at send time", async () => {
    const [keep, unsub, muted, suspended, deleted] = [await member(), await member(), await member(), await member(), await member()];
    const rows = { keep: await bulkRow(keep), unsub: await bulkRow(unsub), muted: await bulkRow(muted), suspended: await bulkRow(suspended), deleted: await bulkRow(deleted) };
    const digestOff = await member();
    const digestRow = await bulkRow(digestOff, { template: "weekly_digest" });
    await service("update profiles set notify_prefs = '{\"news\":{\"email\":false}}'::jsonb where id = $1", [unsub]);
    await service("update profiles set notify_prefs = '{\"digest\":{\"email\":false}}'::jsonb where id = $1", [digestOff]);
    await service("update profiles set notify_email = false where id = $1", [muted]);
    await service("update profiles set status = 'suspended' where id = $1", [suspended]);
    await service("delete from users where id = $1", [deleted]); // message_log.member_id becomes null

    expect(await sendBulk({ perMinute: 25 })).toEqual({ sent: 1, failed: 0, throttled: false });
    expect(send).toHaveBeenCalledTimes(1);
    expect((await rowState(rows.keep)).status).toBe("sent");
    for (const b of [rows.unsub, rows.muted, rows.suspended, rows.deleted, digestRow]) expect((await rowState(b)).status).toBe("skipped");
  });
});

describe("leases (D4, D5)", () => {
  it("D5: claimLease returns a holder token; a stale holder cannot release the lease the next holder took", async () => {
    const first = await claimLease("fix-lease", 60);
    expect(first).toEqual(expect.any(String));
    expect(await claimLease("fix-lease", 60)).toBeNull();
    await service("update cron_leases set until = now() - interval '1 second' where name = 'fix-lease'");
    const second = await claimLease("fix-lease", 60);
    expect(second).toEqual(expect.any(String));
    expect(second).not.toBe(first);
    await releaseLease("fix-lease", first);
    expect(await claimLease("fix-lease", 60)).toBeNull();
    await releaseLease("fix-lease", second);
    expect(await claimLease("fix-lease", 60)).toEqual(expect.any(String));
  });

  it("D4: resumeBulk leaves an unfinished digest alone while the digest lease is held", async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const m = await member();
    await companyWithJob(now, m);
    expect(await sendWeeklyDigest({ now, budgetMs: 0 })).toMatchObject({ done: false });
    const holder = await claimLease("digest", 60);
    expect(holder).not.toBeNull();
    expect((await resumeBulk(60_000)).digest).toBe(0);
    expect(await digestRows(m, week)).toBe(0);
    await releaseLease("digest", holder);
    await resumeBulk(60_000);
    expect(await digestRows(m, week)).toBe(1);
  });

  it("D4: enqueueBroadcast does nothing while another run holds broadcast:<id>", async () => {
    const sector = `Fix ${randomUUID().slice(0, 6)}`;
    await member({ sector });
    const { id } = await create({ audience: `sector:${sector}` });
    const holder = await claimLease(`broadcast:${id}`, 60);
    expect(await enqueueBroadcast(id)).toEqual({ queued: 0, done: false });
    expect((await resumeBulk(60_000)).broadcasts).toBe(0);
    await releaseLease(`broadcast:${id}`, holder);
    expect(await enqueueBroadcast(id)).toEqual({ queued: 1, done: true });
  });
});

describe("digest (D6, D9b)", () => {
  it("D6: a forced weekday digest does not refuse the next Sunday run", async () => {
    const sun = nextSunday();
    const m = await member();
    const thursday = ago(sun, 3);
    await companyWithJob(thursday, m);
    expect(await sendWeeklyDigest({ now: thursday, force: true })).toMatchObject({ done: true });
    expect((await runOf(jerusalemDate(thursday))).forced).toBe(true);
    await companyWithJob(sun, m);
    const r = await sendWeeklyDigest({ now: sun });
    expect(r.refused).toBeUndefined();
    expect(await digestRows(m, jerusalemDate(sun))).toBe(1);
    // an unforced finished run still refuses a run 3 days later
    const wed = new Date(sun.getTime() + 3 * DAY);
    expect(await sendWeeklyDigest({ now: wed })).toMatchObject({ refused: "recent" });
  });

  it("D9b: asks by suspended authors do not count as new asks", async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const reader = await member();
    const author = await member();
    await service("insert into asks (member_id, kind, title, body, created_at) values ($1, 'ask', 'Need help', 'Body text', $2)", [author, ago(now, 1)]);
    await service("update profiles set status = 'suspended' where id = $1", [author]);
    await sendWeeklyDigest({ now });
    expect(await digestRows(reader, week)).toBe(0);
  });
});

describe("D7: broadcast nonce", () => {
  it("a second createBroadcast with the same nonce returns the first broadcast as duplicate and inserts nothing", async () => {
    const nonce = randomUUID();
    const a = await create({}, nonce);
    expect(a.duplicate).toBe(false);
    const b = await create({}, nonce);
    expect(b).toMatchObject({ id: a.id, duplicate: true, recipients: a.recipients });
    expect((await service("select 1 from broadcasts where nonce = $1", [nonce])).rowCount).toBe(1);
    expect((await service("select 1 from audit_log where action = 'broadcast.send' and detail->>'id' = $1", [a.id])).rowCount).toBe(1);
  });

  it("concurrent submits with one nonce create one broadcast", async () => {
    const nonce = randomUUID();
    const admin = await makeMember({ role: "admin" });
    viewer.mockResolvedValue({ id: admin } as Profile);
    const input = { title: "Twice", message: "Once", audience: "all" as const, link: null, email: false, whatsapp: false, nonce };
    const [x, y] = await Promise.all([repo.createBroadcast(input, admin), repo.createBroadcast(input, admin)]);
    expect(x.id).toBe(y.id);
    expect([x.duplicate, y.duplicate].sort()).toEqual([false, true]);
  });
});

async function create(b: Partial<BroadcastInput>, nonce = randomUUID()) {
  const admin = await makeMember({ role: "admin" });
  viewer.mockResolvedValue({ id: admin } as Profile);
  return repo.createBroadcast({ title: "Fix", message: "Body", audience: "all", link: null, email: true, whatsapp: false, ...b, nonce }, admin);
}
