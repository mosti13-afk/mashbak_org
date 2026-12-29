import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { demoId, DEMO_ADMIN_ID } from "@/server/seed/demo";
import { as, expectDenied, makeMember, service, newPhone } from "./helpers";

// RLS matrix, M2 slice (docs/plans/M2.md task B6; migration 0002 changes; docs/specs/09-testing-qa.md CL-5).
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);

let member: string;
let admin: string;
beforeAll(async () => {
  member = await makeMember();
  admin = await makeMember({ role: "admin" });
});
afterAll(closePools);

const application = (email: string) => ({
  full_name: "Race Test", email, phone: newPhone(), headline: "Engineer", years_experience: 3, motivation: "M", age_confirmed: true, locale: "ar",
});

describe("applications (decision 9)", () => {
  it("visitors insert an application without returning, and cannot read any", async () => {
    const email = `anon-${randomUUID().slice(0, 8)}@mashbak.test`;
    const ins = await as(null, "insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed) values ('A', $1, '+972500000000', 'H', 2, 'M', true)", [email]);
    expect(ins.rowCount).toBe(1);
    expect((await as(null, "select * from applications")).rowCount).toBe(0);
    expect((await as(member, "select * from applications")).rowCount).toBe(0);
    expect((await as<{ d: boolean }>(null, "select application_duplicate($1) as d", [email.toUpperCase()])).rows[0].d).toBe(true);
    // a second pending application for the same email hits the partial unique index
    await expect(as(null, "insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed) values ('A', $1, '+972500000000', 'H', 2, 'M', true)", [email.toUpperCase()])).rejects.toMatchObject({ code: "23505" });
  });

  it("two concurrent submissions for one email: exactly one ok, the other duplicate", async () => {
    const email = `race-${randomUUID().slice(0, 8)}@mashbak.test`;
    const results = await Promise.all([repo.createApplication(application(email)), repo.createApplication(application(email))]);
    expect(results.sort()).toEqual(["duplicate", "ok"]);
    expect((await service("select 1 from applications where lower(email) = $1", [email])).rowCount).toBe(1);
  });

  it("a rejected application does not block a new one", async () => {
    const email = `again-${randomUUID().slice(0, 8)}@mashbak.test`;
    await service("insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status) values ('A', $1, '+972500000000', 'H', 2, 'M', true, 'rejected')", [email]);
    expect(await repo.createApplication(application(email))).toBe("ok");
  });
});

describe("contact messages and dropdown suggestions", () => {
  it("visitors insert contact messages but cannot read them", async () => {
    expect((await as(null, "insert into contact_messages (name, email, message, locale) values ('V', 'v@mashbak.test', 'Hi', 'en')")).rowCount).toBe(1);
    expect((await as(null, "select * from contact_messages")).rowCount).toBe(0);
    expect((await as(member, "select * from contact_messages")).rowCount).toBe(0);
  });

  it("visitors cannot insert an approved or active dropdown option", async () => {
    await expectDenied(as(null, "insert into dropdown_options (type, key, is_active, status) values ('CITY', $1, true, 'pending')", [`x-${randomUUID()}`]), /row-level security/);
    await expectDenied(as(null, "insert into dropdown_options (type, key, is_active, status) values ('CITY', $1, false, 'approved')", [`x-${randomUUID()}`]), /row-level security/);
    await service("insert into dropdown_options (type, key, is_active, status) values ('CITY', 'rls-pending', false, 'pending') on conflict do nothing");
    expect((await as(member, "update dropdown_options set status = 'approved' where key = 'rls-pending'")).rowCount).toBe(0);
    expect((await service("select status from dropdown_options where key = 'rls-pending'")).rows[0]).toEqual({ status: "pending" });
    await service("delete from dropdown_options where key = 'rls-pending'");
  });
});

describe("events (decision 14)", () => {
  it("visitors see published members-only events but no drafts; the repo hides the online link", async () => {
    const draft = (await service<{ id: string }>(
      `insert into events (title, starts_at, ends_at, status) values ('{"en":"Draft"}', now() + interval '2 days', now() + interval '2 days 1 hour', 'draft') returning id`,
    )).rows[0].id;
    const webinar = demoId("ev-referrals-webinar");
    const anon = await as<{ id: string; members_only: boolean }>(null, "select id, members_only from events");
    expect(anon.rows.find((r) => r.id === webinar)?.members_only).toBe(true);
    expect(anon.rows.some((r) => r.id === draft)).toBe(false);
    expect((await as(member, "select 1 from events where id = $1", [draft])).rowCount).toBe(0);
    expect((await as(admin, "select 1 from events where id = $1", [draft])).rowCount).toBe(1);
    signIn(null);
    expect((await repo.getEvent(webinar))?.online_url).toBeNull();
    await service("delete from events where id = $1", [draft]);
  });
});

describe("admin-only tables", () => {
  it("members and visitors read nothing from message_log, notification_templates, analytics_daily, audit_log", async () => {
    await service("insert into notification_templates (key) values ('broadcast') on conflict do nothing");
    await service("insert into analytics_daily (day, path) values (current_date, '/rls') on conflict do nothing");
    await service("insert into audit_log (actor, action) values ($1, 'notify.test')", [admin]);
    for (const t of ["message_log", "notification_templates", "analytics_daily", "audit_log"]) {
      expect((await as(null, `select * from ${t}`)).rowCount, `anon ${t}`).toBe(0);
      expect((await as(member, `select * from ${t}`)).rowCount, `member ${t}`).toBe(0);
      expect((await as(admin, `select * from ${t}`)).rowCount, `admin ${t}`).toBeGreaterThan(0);
    }
    await expectDenied(as(null, "insert into message_log (channel, recipient, status) values ('email', 'x@mashbak.test', 'sent')"));
    await expectDenied(as(member, "insert into analytics_daily (day, path) values (current_date, '/x')"));
    await expectDenied(as(member, "insert into notification_templates (key) values ('contact_reply')"));
    await service("delete from notification_templates where key = 'broadcast'");
    await service("delete from analytics_daily where path = '/rls'");
  });
});

describe("audit log (decision 10)", () => {
  it("an admin inserts audit rows only as themselves; members cannot insert", async () => {
    expect((await as(admin, "insert into audit_log (actor, action) values ($1, 'notify.test')", [admin])).rowCount).toBe(1);
    await expectDenied(as(admin, "insert into audit_log (actor, action) values ($1, 'notify.test')", [DEMO_ADMIN_ID]), /row-level security/);
    await expectDenied(as(admin, "insert into audit_log (actor, action) values (null, 'notify.test')"), /row-level security/);
    await expectDenied(as(member, "insert into audit_log (actor, action) values ($1, 'notify.test')", [member]), /row-level security/);
  });

  it("nobody updates or deletes audit rows through the app role", async () => {
    await expectDenied(as(admin, "update audit_log set action = 'x'"), /permission denied/);
    await expectDenied(as(admin, "delete from audit_log"), /permission denied/);
    await expectDenied(as(member, "delete from audit_log"), /permission denied/);
  });
});

describe("profiles (decision 16)", () => {
  it("suspending a member bumps users.session_version; reactivating does not", async () => {
    const id = await makeMember();
    const sv = async () => (await service<{ v: number }>("select session_version as v from users where id = $1", [id])).rows[0].v;
    const v0 = await sv();
    await as(admin, "update profiles set status = 'suspended' where id = $1", [id]);
    expect(await sv()).toBe(v0 + 1);
    await as(admin, "update profiles set status = 'suspended', bio = 'x' where id = $1", [id]); // already suspended
    await as(admin, "update profiles set status = 'active' where id = $1", [id]);
    expect(await sv()).toBe(v0 + 1);
  });

  it("an admin cannot change their own role or status; service writes can", async () => {
    await expectDenied(as(admin, "update profiles set role = 'member' where id = $1", [admin]), /own role or status/);
    await expectDenied(as(admin, "update profiles set status = 'suspended' where id = $1", [admin]), /own role or status/);
    expect((await as(admin, "update profiles set bio = 'Admin bio' where id = $1", [admin])).rowCount).toBe(1);
    expect((await service("update profiles set role = 'admin' where id = $1", [admin])).rowCount).toBe(1);
    expect((await service("select role, status from profiles where id = $1", [admin])).rows[0]).toEqual({ role: "admin", status: "active" });
  });
});
