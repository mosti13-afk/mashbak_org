import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { as, expectDenied, makeMember, service } from "./helpers";

// Authorization matrix slice for M3 (docs/plans/M3.md decisions 1, 2, 5, 8, 13; docs/specs/09-testing-qa.md). The
// authority on who may read what: screens never work around these rules with the service pool.
let memberA: string, memberB: string, pending: string, suspended: string, admin: string, company: string;

const VIEW_COLUMNS = [
  "id", "full_name_ar", "full_name_en", "avatar_url", "headline", "company", "company_id", "sector", "city", "years_experience",
  "linkedin_url", "bio", "career_goals", "interests", "help_offers", "open_to_mentoring", "open_to_referrals", "open_to_chats", "created_at", "open_to",
  "role_insight", // "from my experience" (PLAN D77): written by the member to be read by members
  "expertise", // areas of expertise (PLAN D93), shown on the profile
  "sector_2", // a second field of work (PLAN D107), public like the first
  "sector_3", // a third field of work (PLAN D125), public like the first two
];

beforeAll(async () => {
  memberA = await makeMember({ name: "RLS3 A", phone: "+972500000931" });
  memberB = await makeMember({ name: "RLS3 B", phone: "+972500000932" });
  pending = await makeMember({ status: "pending" });
  suspended = await makeMember({ status: "suspended" });
  admin = await makeMember({ role: "admin" });
  company = (await service<{ id: string }>("insert into companies (slug, name) values ('rls3-co', 'RLS3 Co') returning id")).rows[0].id;
  await service(
    `update profiles set date_of_birth = '1990-01-01', admin_notes = 'note', cv_file = 'cvs/x/y.pdf', cv_url = 'https://cv.example/b',
            company_id = $2, open_to_referrals = true where id = $1`,
    [memberB, company],
  );
});
afterAll(async () => {
  await service("delete from companies where slug like $1", ["rls3-%"]); // keeps the seed counts for later files (jobs cascade)
  await closePools();
});

describe("profile privacy (decision 1)", () => {
  it("member A reads no column of B from profiles, and only the view columns from member_profiles", async () => {
    expect((await as(memberA, "select email, phone, date_of_birth, admin_notes, cv_file, cv_url from profiles where id = $1", [memberB])).rows).toEqual([]);
    const r = await as(memberA, "select * from member_profiles where id = $1", [memberB]);
    expect(r.rows).toHaveLength(1);
    expect(r.fields.map((f) => f.name)).toEqual(VIEW_COLUMNS);
    expect(JSON.stringify(r.rows[0])).not.toMatch(/\+97250|@mashbak\.test|cv\.example|cvs\//);
  });

  it("anonymous, pending and suspended viewers get no rows from the view; suspended and pending members are not in it", async () => {
    for (const v of [null, pending, suspended]) {
      expect((await as(v, "select id from member_profiles where id = any($1)", [[memberA, memberB]])).rows, String(v)).toEqual([]);
    }
    expect((await as(memberA, "select id from member_profiles where id = any($1)", [[pending, suspended]])).rows).toEqual([]);
    expect((await as(admin, "select id from member_profiles where id = $1", [memberB])).rows).toHaveLength(1);
  });

  it("the view is read-only for the runtime role", async () => {
    await expectDenied(as(memberA, "insert into member_profiles (id) values (gen_random_uuid())"), /permission denied/);
    await expectDenied(as(memberA, "update member_profiles set headline = 'x' where id = $1", [memberB]), /permission denied/);
    await expectDenied(as(memberA, "update member_profiles set headline = 'x' where id = $1", [memberA]), /permission denied/);
    await expectDenied(as(memberA, "delete from member_profiles where id = $1", [memberB]), /permission denied/);
    await expectDenied(as(admin, "delete from member_profiles where id = $1", [memberB]), /permission denied/);
  });

  it("A cannot change own email, avatar_url, cv_file, admin_notes, deletion_requested_at or onboarded_at, but can change headline and ai_opt_out", async () => {
    for (const set of [
      "email = 'x@mashbak.test'", "avatar_url = '/api/media/avatar/x/y.webp'", "cv_file = 'cvs/other/file.pdf'", "admin_notes = 'self'",
      "deletion_requested_at = now()", "onboarded_at = now()", "created_at = now()",
    ]) {
      await expectDenied(as(memberA, `update profiles set ${set} where id = $1`, [memberA]), /protected profile column/);
    }
    expect((await as(memberA, "update profiles set headline = 'New headline', ai_opt_out = true where id = $1", [memberA])).rowCount).toBe(1);
    expect((await service("select headline, ai_opt_out from profiles where id = $1", [memberA])).rows[0]).toEqual({ headline: "New headline", ai_opt_out: true });
  });

  it("mentors (13 Nov 2026): a member can ask and can switch the label off, never on; an admin approves", async () => {
    await service("update profiles set open_to_mentoring = false, mentor_requested_at = null where id = $1", [memberA]);
    await expectDenied(as(memberA, "update profiles set open_to_mentoring = true where id = $1", [memberA]), /protected profile column/);
    expect((await as(memberA, "update profiles set mentor_requested_at = now() where id = $1", [memberA])).rowCount).toBe(1);
    expect((await as(admin, "update profiles set open_to_mentoring = true, mentor_requested_at = null where id = $1", [memberA])).rowCount).toBe(1);
    expect((await as(memberA, "update profiles set open_to_mentoring = false where id = $1", [memberA])).rowCount).toBe(1);
  });

  it("an admin can change another member's admin_notes; the service pool (upload routes) can set cv_file", async () => {
    expect((await as(admin, "update profiles set admin_notes = 'checked' where id = $1", [memberA])).rowCount).toBe(1);
    expect((await service("update profiles set cv_file = 'cvs/a/b.pdf' where id = $1", [memberA])).rowCount).toBe(1);
    await service("update profiles set cv_file = null where id = $1", [memberA]);
  });

  it("set_deletion_request sets the request once and clears it; only for active members", async () => {
    await as(memberA, "select set_deletion_request(true)");
    const first = (await service<{ d: Date }>("select deletion_requested_at as d from profiles where id = $1", [memberA])).rows[0].d;
    expect(first).not.toBeNull();
    await as(memberA, "select set_deletion_request(true)");
    expect((await service<{ d: Date }>("select deletion_requested_at as d from profiles where id = $1", [memberA])).rows[0].d).toEqual(first);
    await as(memberA, "select set_deletion_request(false)");
    expect((await service("select deletion_requested_at as d from profiles where id = $1", [memberA])).rows[0].d).toBeNull();
    await expectDenied(as(pending, "select set_deletion_request(true)"));
    await expectDenied(as(null, "select set_deletion_request(true)"));
  });
});

describe("function-only writes (decision 2)", () => {
  it("direct inserts into connections and referral_requests are denied", async () => {
    await expectDenied(as(memberA, "insert into connections (requester_id, recipient_id, message) values ($1, $2, 'Hello')", [memberA, memberB]), /permission denied/);
    const job = (await service<{ id: string }>("insert into jobs (title, company, company_id, posted_by) values ('RLS3 job', 'RLS3 Co', $1, $2) returning id", [company, memberB])).rows[0].id;
    await expectDenied(
      as(memberA, "insert into referral_requests (job_id, requester_id, insider_id, message) values ($1, $2, $3, 'Hello there')", [job, memberA, memberB]),
      /permission denied/,
    );
  });

  it("connection_phone is null before acceptance, the phone after, null again when B stops sharing it", async () => {
    const phone = async () => (await as<{ p: string | null }>(memberA, "select connection_phone($1) as p", [memberB])).rows[0].p;
    expect((await as<{ r: string }>(memberA, "select request_connection($1, 'Hello B, a short chat?') as r", [memberB])).rows[0].r).toBe("ok");
    expect(await phone()).toBeNull();
    const id = (await service<{ id: string }>("select id from connections where requester_id = $1 and recipient_id = $2", [memberA, memberB])).rows[0].id;
    expect((await as<{ ok: boolean }>(memberB, "select respond_connection($1, true) as ok", [id])).rows[0].ok).toBe(true);
    expect(await phone()).toBe("+972500000932");
    await as(memberB, "update profiles set show_phone_to_connections = false where id = $1", [memberB]);
    expect(await phone()).toBeNull();
    await as(memberB, "update profiles set show_phone_to_connections = true where id = $1", [memberB]);
  });

  it("A cannot respond to a referral addressed to B, and cannot read B's referral requests", async () => {
    const job = (await service<{ id: string }>("insert into jobs (title, company, company_id) values ('RLS3 careers', 'RLS3 Co', $1) returning id", [company])).rows[0].id;
    const c = await makeMember();
    expect((await as<{ r: string }>(c, "select request_referral($1, $2, 'Could you refer me please?', 'none', null) as r", [job, memberB])).rows[0].r).toBe("ok");
    const id = (await service<{ id: string }>("select id from referral_requests where job_id = $1 and requester_id = $2", [job, c])).rows[0].id;
    await expectDenied(as(memberA, "select respond_referral($1, true, null)", [id]), /not allowed/);
    expect((await as(memberA, "select id from referral_requests where id = $1", [id])).rows).toEqual([]);
    expect((await as(memberB, "select id from referral_requests where id = $1", [id])).rows).toHaveLength(1);
  });
});

describe("events (decision 5)", () => {
  it("A cannot read B's registrations, promote the waitlist, check in or call promote_waitlist_internal", async () => {
    const ev = (await service<{ id: string }>("insert into events (title, starts_at, ends_at, capacity) values ('{\"en\":\"RLS3\"}', now() + interval '3 days', now() + interval '3 days 2 hours', 5) returning id")).rows[0].id;
    expect((await as<{ r: { result: string } }>(memberB, "select register_for_event($1) as r", [ev])).rows[0].r.result).toBe("registered");
    expect((await as(memberA, "select * from registrations where event_id = $1", [ev])).rows).toEqual([]);
    const code = (await service<{ c: string }>("select checkin_code as c from registrations where event_id = $1", [ev])).rows[0].c;
    await expectDenied(as(memberA, "select promote_waitlist($1)", [ev]), /admins only/);
    await expectDenied(as(memberA, "select checkin($1, $2)", [ev, code]), /door only/); // admins and the event's door helpers (0012)
    await expectDenied(as(memberA, "select promote_waitlist_internal($1)", [ev]), /permission denied/);
    await expectDenied(as(admin, "select promote_waitlist_internal($1)", [ev]), /permission denied/);
    expect((await as<{ p: string[] }>(admin, "select promote_waitlist($1) as p", [ev])).rows[0].p).toEqual([]);
  });
});

describe("jobs and notifications (decisions 8, 13)", () => {
  it("a member cannot insert or turn a job into a careers job or one with an external id; editing a member job is fine", async () => {
    await expectDenied(as(memberA, "insert into jobs (title, company, posted_by, source) values ('X', 'Y', $1, 'careers')", [memberA]), /row-level security/);
    await expectDenied(as(memberA, "insert into jobs (title, company, posted_by, source, external_id) values ('X', 'Y', $1, 'link', 'ext-1')", [memberA]), /row-level security/);
    const id = (await as<{ id: string }>(memberA, "insert into jobs (title, company, posted_by, source) values ('X', 'Y', $1, 'link') returning id", [memberA])).rows[0].id;
    await expectDenied(as(memberA, "update jobs set source = 'careers' where id = $1", [id]), /row-level security/);
    await expectDenied(as(memberA, "update jobs set external_id = 'ext-2' where id = $1", [id]), /row-level security/);
    expect((await as(memberA, "update jobs set title = 'X2', is_open = false where id = $1", [id])).rowCount).toBe(1);
    expect((await as(admin, "update jobs set is_open = true where id = $1", [id])).rowCount).toBe(1);
  });

  it("a member updates only read_at on own notifications", async () => {
    const n = (await service<{ id: string }>("insert into notifications (member_id, kind, title) values ($1, 'broadcast', '{\"en\":\"Hi\"}') returning id", [memberA])).rows[0].id;
    await expectDenied(as(memberA, "update notifications set title = '{\"en\":\"x\"}' where id = $1", [n]), /permission denied/);
    await expectDenied(as(memberA, "update notifications set kind = 'system' where id = $1", [n]), /permission denied/);
    expect((await as(memberB, "update notifications set read_at = now() where id = $1", [n])).rowCount).toBe(0);
    expect((await as(memberA, "update notifications set read_at = now() where id = $1", [n])).rowCount).toBe(1);
  });
});
