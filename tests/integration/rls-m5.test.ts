import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { as, expectDenied, makeMember, service } from "./helpers";

// Authority on who reads and writes the M5 tables and the view (docs/plans/M5.md section 3, decisions 9, 8, 11, 12):
// phone_verifications and webhook_events are service-only; admins read ai_calls, members see none and nobody inserts
// through the app role; assistant_members is active members minus ai_opt_out, and empty for a viewer who is not active.
let admin: string;
let member: string;
let optedOut: string;
let suspended: string;
let pending: string;

beforeAll(async () => {
  admin = await makeMember({ role: "admin" });
  member = await makeMember();
  optedOut = await makeMember();
  suspended = await makeMember({ status: "suspended" });
  pending = await makeMember({ status: "pending" });
  await service("update profiles set ai_opt_out = true where id = $1", [optedOut]);
  await service(
    `insert into phone_verifications (member_id, phone, channel, provider, code_hash, sim_code, nonce, expires_at)
     values ($1, '+972500000001', 'sms', 'simulated', 'x', '123456', $2, now() + interval '10 minutes')`,
    [member, randomUUID()],
  );
  await service("insert into webhook_events (id) values ($1)", [`wamid.rls-${randomUUID()}:sent`]);
  await service(
    `insert into ai_calls (id, member_id, kind, day, month, reserved_usd) values ($1, $2, 'chat', current_date, date_trunc('month', current_date), 0.06)`,
    [randomUUID(), member],
  );
});
afterAll(async () => {
  await service("delete from ai_calls where member_id = any($1)", [[member]]);
  await service("delete from webhook_events where id like 'wamid.rls-%'");
  await closePools();
});

describe("phone_verifications and webhook_events: service only", () => {
  it.each(["phone_verifications", "webhook_events"])("%s: permission denied for members and admins", async (table) => {
    for (const viewer of [member, admin, null]) {
      await expectDenied(as(viewer, `select * from ${table}`));
      await expectDenied(as(viewer, `delete from ${table}`));
    }
    await expectDenied(as(member, "insert into webhook_events (id) values ('x')"));
    await expectDenied(
      as(member, "insert into phone_verifications (member_id, phone, channel, provider, nonce, expires_at) values ($1, '+972500000001', 'sms', 'twilio', $2, now())", [member, randomUUID()]),
    );
  });
});

describe("ai_calls", () => {
  it("admins read, members see 0 rows, the app role cannot write", async () => {
    expect((await as(admin, "select 1 from ai_calls where member_id = $1", [member])).rowCount).toBe(1);
    expect((await as(member, "select 1 from ai_calls")).rowCount).toBe(0);
    await expectDenied(
      as(member, "insert into ai_calls (id, member_id, kind, day, month, reserved_usd) values ($1, $2, 'chat', current_date, current_date, 0)", [randomUUID(), member]),
    );
    await expectDenied(as(admin, "update ai_calls set status = 'done'"));
    await expectDenied(as(admin, "delete from ai_calls"));
  });
});

describe("assistant_members view", () => {
  it("excludes opted-out, suspended and pending members; never shows phone or email", async () => {
    const ids = (await as<{ id: string }>(member, "select id from assistant_members where id = any($1)", [[admin, member, optedOut, suspended, pending]])).rows.map((r) => r.id);
    expect(ids.sort()).toEqual([admin, member].sort());
    const cols = (await service<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'assistant_members'")).rows.map((r) => r.column_name);
    expect(cols).not.toContain("phone");
    expect(cols).not.toContain("email");
  });
  it("is empty for a suspended or pending viewer and for visitors", async () => {
    for (const viewer of [suspended, pending, null]) expect((await as(viewer, "select 1 from assistant_members")).rowCount, String(viewer)).toBe(0);
  });
  it("cannot be written", async () => {
    await expectDenied(as(admin, "update assistant_members set headline = 'x' where id = $1", [member]));
    await expectDenied(as(admin, "delete from assistant_members where id = $1", [member]));
  });
});
