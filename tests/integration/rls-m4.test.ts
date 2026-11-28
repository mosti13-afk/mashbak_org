import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { as, expectDenied, makeMember, service } from "./helpers";

// Row level security and grants for M4 (docs/plans/M4.md section 3: this file is the authority on who reads and writes
// asks, replies, broadcasts and the new tables). Every query runs through the runtime pool as a viewer.
afterAll(async () => {
  await service("delete from companies where slug like 'rls-m4-%'");
  await closePools();
});

const broadcast = (by: string) =>
  as(by, `insert into broadcasts (title, body, channels, audience, recipients, created_by) values ('{"ar":"t","en":"t","he":"t"}', '{"ar":"b","en":"b","he":"b"}', '{inapp}', 'all', 1, $1) returning id`, [by]);

describe("M4 RLS and grants", () => {
  it("broadcasts: admins insert and read; update and delete denied even for admins; members see nothing and insert nothing", async () => {
    const [admin, member] = [await makeMember({ role: "admin" }), await makeMember()];
    const id = (await broadcast(admin)).rows[0].id as string;
    expect((await as(admin, "select id from broadcasts where id = $1", [id])).rowCount).toBe(1);
    await expectDenied(as(admin, "update broadcasts set status = 'enqueued' where id = $1", [id]));
    await expectDenied(as(admin, "delete from broadcasts where id = $1", [id]));
    expect((await as(member, "select id from broadcasts")).rowCount).toBe(0);
    await expectDenied(broadcast(member));
  });

  it("digest_runs: admins read, members get 0 rows, inserts denied for everyone through the app role", async () => {
    const [admin, member] = [await makeMember({ role: "admin" }), await makeMember()];
    await service("insert into digest_runs (week) values ('2001-01-07') on conflict do nothing");
    expect((await as(admin, "select week from digest_runs where week = '2001-01-07'")).rowCount).toBe(1);
    expect((await as(member, "select week from digest_runs")).rowCount).toBe(0);
    await expectDenied(as(admin, "insert into digest_runs (week) values ('2001-01-14')"));
    await expectDenied(as(admin, "update digest_runs set queued = 1"));
    await service("delete from digest_runs where week = '2001-01-07'");
  });

  it("notify_once and cron_leases: permission denied for the app role, admins included", async () => {
    const admin = await makeMember({ role: "admin" });
    await expectDenied(as(admin, "select * from notify_once"));
    await expectDenied(as(admin, "insert into notify_once (key) values ('x')"));
    await expectDenied(as(admin, "select * from cron_leases"));
    await expectDenied(as(null, "insert into cron_leases (name, until) values ('x', now())"));
  });

  it("a member's company insert with last_sync_* is denied; a plain insert is allowed", async () => {
    const m = await makeMember();
    const slug = `rls-m4-${randomUUID().slice(0, 8)}`;
    await expectDenied(as(m, "insert into companies (slug, name, created_by, last_sync_status) values ($1, 'X', $2, 'ok (workday)')", [slug, m]));
    await expectDenied(as(m, "insert into companies (slug, name, created_by, last_synced_at) values ($1, 'X', $2, now())", [slug, m]));
    await expectDenied(as(m, "insert into companies (slug, name, created_by, last_sync_count) values ($1, 'X', $2, 3)", [slug, m]));
    expect((await as(m, "insert into companies (slug, name, created_by, careers_url) values ($1, 'X', $2, 'https://x.org/jobs')", [slug, m])).rowCount).toBe(1);
  });

  it("replies: insert into a closed post or an authorless post is denied; another member's open post is allowed", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    const id = (await as(a, "insert into asks (member_id, kind, title) values ($1, 'ask', 'RLS reply test') returning id", [a])).rows[0].id as string;
    expect((await as(b, "insert into ask_replies (ask_id, member_id, message) values ($1, $2, 'hi')", [id, b])).rowCount).toBe(1);
    await expectDenied(as(a, "insert into ask_replies (ask_id, member_id, message) values ($1, $2, 'own')", [id, a]));
    await as(a, "update asks set status = 'closed', closed_at = now() where id = $1", [id]);
    const c = await makeMember();
    await expectDenied(as(c, "insert into ask_replies (ask_id, member_id, message) values ($1, $2, 'closed')", [id, c]));
    await service("update asks set status = 'open', member_id = null where id = $1", [id]);
    await expectDenied(as(c, "insert into ask_replies (ask_id, member_id, message) values ($1, $2, 'orphan')", [id, c]));
    await expectDenied(as(c, "insert into ask_replies (ask_id, member_id, message) values ($1, $2, 'as b')", [randomUUID(), b]));
  });

  it("members still cannot insert careers jobs or give a job an external id", async () => {
    const m = await makeMember();
    await expectDenied(as(m, "insert into jobs (title, company, source, posted_by) values ('T', 'C', 'careers', $1)", [m]));
    await expectDenied(as(m, "insert into jobs (title, company, source, external_id, posted_by) values ('T', 'C', 'member', 'x1', $1)", [m]));
  });

  it("message_log.batch is readable by admins only, like the rest of the log", async () => {
    const [admin, member] = [await makeMember({ role: "admin" }), await makeMember()];
    await service("insert into message_log (channel, template, recipient, status, batch) values ('email', 'broadcast', 'rls-m4@mashbak.test', 'simulated', 'broadcast:rls')");
    expect((await as(admin, "select batch from message_log where batch = 'broadcast:rls'")).rowCount).toBeGreaterThan(0);
    expect((await as(member, "select batch from message_log where batch = 'broadcast:rls'")).rowCount).toBe(0);
  });
});
