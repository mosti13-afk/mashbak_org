import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { as, expectDenied, makeMember, service } from "./helpers";

// First slice of the authorization matrix (docs/specs/09-testing-qa.md): every query goes through withViewer, so the
// runtime role and RLS decide. Covers profiles, notifications and programs, plus the policies the port tightened.
let memberA: string;
let memberB: string;
let pending: string;
let admin: string;
let inactiveProgram: string;

beforeAll(async () => {
  memberA = await makeMember({ name: "Member A", phone: "+972500000901" });
  memberB = await makeMember({ name: "Member B", phone: "+972500000902" });
  pending = await makeMember({ status: "pending", name: "Pending P" });
  admin = await makeMember({ role: "admin", name: "Admin X" });
  await service(
    "insert into notifications (member_id, kind, title) values ($1, 'system', '{\"en\":\"A1\"}'), ($1, 'system', '{\"en\":\"A2\"}'), ($2, 'system', '{\"en\":\"B1\"}')",
    [memberA, memberB],
  );
  inactiveProgram = (
    await service<{ id: string }>(
      "insert into programs (slug, title, is_active, sort_order) values ('rls-test-inactive', '{\"en\":\"Hidden\"}', false, 999) returning id",
    )
  ).rows[0].id;
});

afterAll(async () => {
  await service("delete from programs where id = $1", [inactiveProgram]);
  await closePools();
});

describe("profiles", () => {
  it("an anonymous visitor reads no profiles", async () => {
    expect((await as(null, "select id from profiles")).rowCount).toBe(0);
  });

  // M3 decision 1: profiles rows are self and admins only; other active members come through member_profiles.
  it("active members see active members (through member_profiles), never pending ones; a pending member sees only self", async () => {
    expect((await as(memberA, "select id from profiles where id = any($1)", [[memberA, memberB, pending, admin]])).rows.map((r) => r.id)).toEqual([memberA]);
    const seen = (await as(memberA, "select id from member_profiles where id = any($1)", [[memberA, memberB, pending, admin]])).rows.map((r) => r.id);
    expect(seen.sort()).toEqual([memberA, memberB, admin].sort());
    expect((await as(pending, "select id from member_profiles where id = any($1)", [[memberA, memberB, pending]])).rows).toEqual([]);
    const self = (await as(pending, "select id from profiles where id = any($1)", [[memberA, memberB, pending]])).rows.map((r) => r.id);
    expect(self).toEqual([pending]);
  });

  it("member A cannot update member B's profile (0 rows)", async () => {
    expect((await as(memberA, "update profiles set bio = 'hijacked' where id = $1", [memberB])).rowCount).toBe(0);
    expect((await service("select bio from profiles where id = $1", [memberB])).rows[0].bio).toBeNull();
  });

  it("member A updates own profile but cannot change own role or status", async () => {
    expect((await as(memberA, "update profiles set bio = 'Hello' where id = $1", [memberA])).rowCount).toBe(1);
    await expectDenied(as(memberA, "update profiles set role = 'admin' where id = $1", [memberA]), /row-level security/);
    await expectDenied(as(memberA, "update profiles set status = 'suspended' where id = $1", [memberA]), /row-level security/);
    await expectDenied(as(pending, "update profiles set status = 'active' where id = $1", [pending]), /row-level security/);
    const row = (await service("select role, status from profiles where id = $1", [memberA])).rows[0];
    expect(row).toEqual({ role: "member", status: "active" });
  });

  it("member A cannot mark own phone as verified (protect_phone_verified)", async () => {
    expect((await as(memberA, "update profiles set phone_verified_at = now() where id = $1", [memberA])).rowCount).toBe(1);
    expect((await service("select phone_verified_at from profiles where id = $1", [memberA])).rows[0].phone_verified_at).toBeNull();
    await service("update profiles set phone_verified_at = now() where id = $1", [memberA]); // the server (service pool) may
    expect((await service("select phone_verified_at from profiles where id = $1", [memberA])).rows[0].phone_verified_at).not.toBeNull();
  });

  it("an admin can change another member's status", async () => {
    expect((await as(admin, "update profiles set status = 'suspended' where id = $1", [memberB])).rowCount).toBe(1);
    expect((await service("select status from profiles where id = $1", [memberB])).rows[0].status).toBe("suspended");
    expect((await as(admin, "update profiles set status = 'active' where id = $1", [memberB])).rowCount).toBe(1);
  });
});

describe("notifications", () => {
  it("an anonymous visitor reads none", async () => {
    expect((await as(null, "select id from notifications")).rowCount).toBe(0);
  });

  it("member A reads only own notifications, even when asking for B's", async () => {
    const titles = (await as<{ t: string }>(memberA, "select title->>'en' as t from notifications where member_id = any($1) order by t", [[memberA, memberB]])).rows;
    expect(titles.map((r) => r.t)).toEqual(["A1", "A2"]);
    expect((await as(memberA, "update notifications set read_at = now() where member_id = $1", [memberB])).rowCount).toBe(0);
  });

  // M3 decision 8: the SQL notification triggers are gone; the app's notify() is the one path (notify-m3.test.ts).
  it("the runtime role cannot call notify() directly; a chat request writes no notification by itself", async () => {
    await expectDenied(as(memberA, "select notify($1, 'system', '{}'::jsonb, '{}'::jsonb, null)", [memberB]), /permission denied for function notify/);
    expect((await as<{ r: string }>(memberA, "select request_connection($1, 'Hello there') as r", [admin])).rows[0].r).toBe("ok");
    const n = await service("select kind from notifications where member_id = $1 and kind = 'connection_request'", [admin]);
    expect(n.rows).toEqual([]);
  });
});

describe("programs", () => {
  it("anonymous visitors read active programs only; admins also inactive ones", async () => {
    const anon = (await as(null, "select slug from programs")).rows.map((r) => r.slug);
    expect(anon).toHaveLength(10);
    expect(anon).not.toContain("rls-test-inactive");
    const asAdmin = (await as(admin, "select slug from programs")).rows.map((r) => r.slug);
    expect(asAdmin).toContain("rls-test-inactive");
    await expectDenied(as(memberA, "insert into programs (slug, title) values ('x-member', '{}')"), /row-level security/);
  });
});

describe("policies tightened by the port", () => {
  it("anyone can apply, but nobody can submit an already approved application", async () => {
    const insert = "insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status) values ('T', $1, '+972500000903', 'Engineer', 5, 'Because', true, $2)";
    expect((await as(null, insert, ["apply-ok@mashbak.test", "pending"])).rowCount).toBe(1);
    await expectDenied(as(null, insert, ["apply-approved@mashbak.test", "approved"]), /row-level security/);
    await expectDenied(as(memberA, insert, ["apply-approved2@mashbak.test", "approved"]), /row-level security/);
    expect((await as(null, "select id from applications")).rowCount).toBe(0); // and applicants cannot read them back
  });

  // M3 decision 2: chat requests are written only through request_connection and respond_connection.
  it("a chat request starts pending through request_connection; only the recipient answers, through respond_connection", async () => {
    await expectDenied(as(memberA, "insert into connections (requester_id, recipient_id, message, status) values ($1, $2, 'Hi', 'accepted')", [memberA, memberB]));
    await expectDenied(as(memberB, "insert into connections (requester_id, recipient_id, message) values ($1, $2, 'Hello A')", [memberB, memberA]), /permission denied/);
    expect((await as<{ r: string }>(memberB, "select request_connection($1, 'Hello A, a short chat?') as r", [memberA])).rows[0].r).toBe("ok");
    const id = (await service<{ id: string }>("select id from connections where requester_id = $1 and recipient_id = $2", [memberB, memberA])).rows[0].id;
    await expectDenied(as(memberA, "update connections set requester_id = $2 where id = $1", [id, admin]), /permission denied/);
    await expectDenied(as(memberA, "update connections set status = 'accepted' where id = $1", [id]), /permission denied/);
    expect((await as<{ ok: boolean }>(memberB, "select respond_connection($1, false) as ok", [id])).rows[0].ok).toBe(false); // only the recipient answers
    expect((await as<{ ok: boolean }>(memberA, "select respond_connection($1, true) as ok", [id])).rows[0].ok).toBe(true);
    expect((await as<{ phone: string }>(memberB, "select connection_phone($1) as phone", [memberA])).rows[0].phone).toBe("+972500000901");
  });

  it("members register for events only through register_for_event", async () => {
    const ev = (await service<{ id: string }>("insert into events (title, starts_at, ends_at, capacity) values ('{\"en\":\"Cap 1\"}', now() + interval '2 days', now() + interval '2 days 2 hours', 1) returning id")).rows[0].id;
    await expectDenied(as(memberA, "insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [ev, memberA]), /row-level security/);
    expect((await as<{ s: { result: string } }>(memberA, "select register_for_event($1) as s", [ev])).rows[0].s.result).toBe("registered");
    expect((await as<{ s: { result: string } }>(memberB, "select register_for_event($1) as s", [ev])).rows[0].s.result).toBe("waitlist");
    expect((await as(memberB, "update registrations set status = 'registered' where event_id = $1 and member_id = $2", [ev, memberB])).rowCount).toBe(0);
    expect((await service("select status from registrations where event_id = $1 and member_id = $2", [ev, memberB])).rows[0].status).toBe("waitlist");
  });

  it("the runtime role cannot touch the auth tables", async () => {
    await expectDenied(as(memberA, "select * from users"), /permission denied/);
    await expectDenied(as(null, "select * from login_codes"), /permission denied/);
    await expectDenied(as(admin, "update users set session_version = session_version + 1"), /permission denied/);
  });
});
