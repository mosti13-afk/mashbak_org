import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { resolvePrefs } from "@/lib/notify/prefs";
import { closePools } from "@/server/db";
import { cleanupM5 } from "@/server/notify/bulk";
import { DEMO_ADMIN_ID } from "@/server/seed/demo";
import { as, cleanupSince, dbNow, makeMember, service } from "./helpers";

// PLAN D120 (9 Dec 2026): the news consent is optional and travels from the application to the profile; rejected
// applications, finished send-log rows and WhatsApp inbox messages are deleted after 12 months.
let t0: Date;
beforeAll(async () => { t0 = await dbNow(); });
afterAll(async () => { await cleanupSince(t0); await service("delete from applications where email like 'd120-%'"); await closePools(); });
const signIn = async (id: string) => vi.mocked(getViewer).mockResolvedValue({ id, role: "admin", status: "active" } as Profile);
const email = (t: string) => `d120-${t}-${randomUUID().slice(0, 8)}@mashbak.test`;
async function apply(addr: string, consent: boolean | null) {
  return (await service<{ id: string }>(
    `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, news_consent)
     values ('X', $1, '+972500000000', 'H', 5, '', true, $2) returning id`, [addr, consent])).rows[0].id;
}
const profile = async (addr: string) => (await service<{ id: string; notify_prefs: Record<string, unknown>; news_consent_at: Date | null }>(
  "select id, notify_prefs, news_consent_at from profiles where lower(email) = lower($1)", [addr])).rows[0];

describe("news consent", () => {
  it("no consent: the optional messages start off on every channel, no consent time; service messages stay on", async () => {
    const addr = email("no");
    const id = await apply(addr, false);
    await signIn(DEMO_ADMIN_ID);
    expect(await repo.reviewApplication(id, "approved", null)).toMatchObject({ result: "ok" });
    await service("insert into users (email) values ($1)", [addr]); // first sign-in
    const p = await profile(addr);
    const r = resolvePrefs(p.notify_prefs);
    expect([r.digest.email, r.digest.whatsapp, r.news.email, r.news.whatsapp]).toEqual([false, false, false, false]);
    expect([r.requests.email, r.events.email, r.updates.whatsapp]).toEqual([true, true, true]);
    expect(p.news_consent_at).toBeNull();
  });

  it("consent: the defaults stay and the consent time is the application's time", async () => {
    const addr = email("yes");
    const id = await apply(addr, true);
    await signIn(DEMO_ADMIN_ID);
    await repo.reviewApplication(id, "approved", null);
    await service("insert into users (email) values ($1)", [addr]);
    const p = await profile(addr);
    expect(resolvePrefs(p.notify_prefs).digest.email).toBe(true);
    const created = (await service<{ c: Date }>("select created_at as c from applications where id = $1", [id])).rows[0].c;
    expect(p.news_consent_at?.toISOString()).toBe(created.toISOString());
  });

  it("an application from before the change (null) counts as consent, as the box was required then", async () => {
    const addr = email("old");
    const id = await apply(addr, null);
    await signIn(DEMO_ADMIN_ID);
    await repo.reviewApplication(id, "approved", null);
    await service("insert into users (email) values ($1)", [addr]);
    expect((await profile(addr)).news_consent_at).not.toBeNull();
  });

  it("a profile that exists before the approval takes the choice at approval", async () => {
    const addr = email("pre");
    const m = await makeMember({ email: addr, status: "pending" });
    const id = await apply(addr, false);
    await signIn(DEMO_ADMIN_ID);
    await repo.reviewApplication(id, "approved", null);
    const p = await profile(addr);
    expect(p.id).toBe(m);
    expect(resolvePrefs(p.notify_prefs).news.email).toBe(false);
    expect(p.news_consent_at).toBeNull();
  });

  it("the member's own login cannot write the consent time", async () => {
    const m = await makeMember();
    await expect(as(m, "update profiles set news_consent_at = now() where id = $1", [m])).rejects.toMatchObject({ code: "42501" });
  });
});

describe("retention, 12 months", () => {
  it("deletes rejected applications a year after the decision, and nothing newer, pending or approved", async () => {
    const ids = {
      oldRejected: await apply(email("r1"), true), newRejected: await apply(email("r2"), true),
      oldPending: await apply(email("r3"), true), oldApproved: await apply(email("r4"), true),
    };
    await service("update applications set status = 'rejected', reviewed_at = now() - interval '13 months' where id = $1", [ids.oldRejected]);
    await service("update applications set status = 'rejected', reviewed_at = now() - interval '11 months', created_at = now() - interval '14 months' where id = $1", [ids.newRejected]);
    await service("update applications set created_at = now() - interval '14 months' where id = $1", [ids.oldPending]);
    await service("update applications set status = 'approved', reviewed_at = now() - interval '13 months' where id = $1", [ids.oldApproved]);
    const r = await cleanupM5();
    expect(r.rejected).toBeGreaterThanOrEqual(1);
    const left = (await service<{ id: string }>("select id from applications where id = any($1::uuid[])", [Object.values(ids)])).rows.map((x) => x.id).sort();
    expect(left).toEqual([ids.newRejected, ids.oldPending, ids.oldApproved].sort());
  });

  it("deletes finished send-log rows and WhatsApp inbox messages older than 12 months, never a pending send", async () => {
    const tag = randomUUID().slice(0, 8);
    const log = async (status: string, months: number) => (await service<{ id: string }>(
      `insert into message_log (channel, template, recipient, status, created_at) values ('email', 'x', $1, $2, now() - make_interval(months => $3)) returning id`,
      [`d120-${tag}@mashbak.test`, status, months])).rows[0].id;
    const oldSent = await log("sent", 13), oldPending = await log("pending", 13), newSent = await log("sent", 11);
    const wa = async (months: number) => (await service<{ id: string }>(
      "insert into wa_messages (phone, direction, body, created_at) values ('+972500001200', 'in', $1, now() - make_interval(months => $2)) returning id", [tag, months])).rows[0].id;
    const oldWa = await wa(13), newWa = await wa(11);
    const r = await cleanupM5();
    expect(r.sendLog).toBeGreaterThanOrEqual(1);
    expect(r.waInbox).toBeGreaterThanOrEqual(1);
    expect((await service<{ id: string }>("select id from message_log where id = any($1::uuid[])", [[oldSent, oldPending, newSent]])).rows.map((x) => x.id).sort()).toEqual([oldPending, newSent].sort());
    expect((await service<{ id: string }>("select id from wa_messages where id = any($1::uuid[])", [[oldWa, newWa]])).rows.map((x) => x.id)).toEqual([newWa]);
    await service("delete from message_log where id = $1", [oldPending]);
  });
});
