import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditAction, EventItem, Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { demoId, DEMO_ADMIN_ID, DEMO_MEMBER_ID } from "@/server/seed/demo";
import { makeMember, service } from "./helpers";

// The M3 repo methods (docs/plans/M3.md task B2) against the demo seed. getViewer is mocked; RLS decides the rest.
// Every admin write leaves exactly one audit_log row with the right action.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const me = DEMO_MEMBER_ID;
const L = (s: string) => ({ ar: s, en: s, he: s });

const auditCount = async (action?: AuditAction) =>
  (await service<{ n: number }>("select count(*)::int as n from audit_log where $1::text is null or action = $1", [action ?? null])).rows[0].n;
/** Runs fn as the demo admin and expects exactly one new audit row in total, with this action. */
async function audited<T>(action: AuditAction, fn: () => Promise<T>): Promise<{ out: T; detail: Record<string, unknown> }> {
  signIn(DEMO_ADMIN_ID);
  const [before, total] = [await auditCount(action), await auditCount()];
  const out = await fn();
  expect(await auditCount(action), action).toBe(before + 1);
  expect(await auditCount(), `${action}: one row in total`).toBe(total + 1);
  const last = (await service<{ actor: string; detail: Record<string, unknown> }>("select actor, detail from audit_log where action = $1 order by id desc limit 1", [action])).rows[0];
  expect(last.actor).toBe(DEMO_ADMIN_ID);
  return { out, detail: last.detail };
}

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(async () => {
  await service("delete from companies where slug like $1", ["member-co-%"]); // keeps the seed counts for later files (jobs cascade)
  await closePools();
});

describe("members", () => {
  it("listMembers excludes the viewer and inactive members and never returns another member's email or phone", async () => {
    const pending = await makeMember({ status: "pending", name: "Hidden Pending" });
    signIn(me);
    const list = await repo.listMembers({ viewerId: me });
    const ids = list.map((m) => m.id);
    expect(ids).not.toContain(me);
    expect(ids).not.toContain(pending);
    expect(ids).toContain(demoId("u-lina"));
    for (const m of list) {
      expect(m).not.toHaveProperty("email");
      expect(m.phone).toBeNull();
    }
    expect(JSON.stringify(list)).not.toMatch(/@mashbak\.test|\+97250/);
    expect(list.find((m) => m.id === demoId("u-samer"))?.connection).toMatchObject({ status: "pending", requester_id: demoId("u-samer") });
  });

  it("listMembers filters: q over names, headline, company, sector, city (literal %), sector, mentor, company, chats", async () => {
    signIn(me);
    expect((await repo.listMembers({ viewerId: me, q: "monday" })).map((m) => m.id)).toEqual([demoId("u-lina")]);
    expect((await repo.listMembers({ viewerId: me, q: "Mansour" })).map((m) => m.id)).toEqual([demoId("u-lina")]);
    expect(await repo.listMembers({ viewerId: me, q: "%" })).toEqual([]);
    expect((await repo.listMembers({ viewerId: me, sector: "Hardware" })).every((m) => m.sector === "Hardware")).toBe(true);
    expect((await repo.listMembers({ viewerId: me, mentor: true })).every((m) => m.open_to_mentoring)).toBe(true);
    const amdocs = (await repo.getCompany("amdocs"))!.id;
    expect((await repo.listMembers({ viewerId: me, companyId: amdocs })).map((m) => m.full_name_en).sort()).toEqual([
      "Ahmad Zoabi", "Khaled Masarwa", "Nabil Haddad", "Reem Athamna",
    ]);
    expect((await repo.listMembers({ viewerId: me, chats: true })).every((m) => m.open_to_chats)).toBe(true);
  });

  it("getMember: the view row, the connection, and the phone only after acceptance", async () => {
    signIn(me);
    expect(await repo.getMember(demoId("u-lina"), me)).toMatchObject({ id: demoId("u-lina"), phone: "+972500000003", connection: { status: "accepted" } });
    const samer = await repo.getMember(demoId("u-samer"), me);
    expect(samer).toMatchObject({ phone: null, connection: { status: "pending" } });
    expect(samer).not.toHaveProperty("email");
    expect(await repo.getMember("nope", me)).toBeNull();
    signIn(null);
    expect(await repo.getMember(demoId("u-lina"), me)).toBeNull();
  });

  it("memberStats, pendingCounts", async () => {
    signIn(me);
    const stats = await repo.memberStats([demoId("u-reem"), demoId("u-majd"), "nope"]);
    expect(stats[demoId("u-reem")]).toMatchObject({ referrals: 3 });
    expect(stats[demoId("u-majd")]).toMatchObject({ referrals: 1, hires: 1 });
    expect(await repo.pendingCounts(me)).toEqual({ referrals: 1, connections: 1 });
  });

  it("updateProfile writes only ProfilePatch keys; protected columns are ignored", async () => {
    const id = await makeMember();
    signIn(id);
    await repo.updateProfile(id, {
      headline: "Engineer", career_goals: ["a", "b"], notify_prefs: { events: { email: false } } as never, ai_opt_out: true,
      ...({ email: "evil@mashbak.test", admin_notes: "x", role: "admin" } as object),
    });
    const row = (await service("select headline, career_goals, notify_prefs, ai_opt_out, email, admin_notes, role from profiles where id = $1", [id])).rows[0];
    expect(row).toMatchObject({ headline: "Engineer", career_goals: ["a", "b"], notify_prefs: { events: { email: false } }, ai_opt_out: true, admin_notes: null, role: "member" });
    expect(row.email).not.toBe("evil@mashbak.test");
    await repo.updateProfile(id, {});
    // another member's profile: nothing changes
    await repo.updateProfile(me, { headline: "Hijacked" });
    expect((await service("select headline from profiles where id = $1", [me])).rows[0].headline).toBe("Senior Data Engineer");
  });

  it("setDeletionRequest sets and clears; markAllRead marks own notifications only", async () => {
    const id = await makeMember();
    signIn(id);
    await repo.setDeletionRequest(id, true);
    expect((await service("select deletion_requested_at from profiles where id = $1", [id])).rows[0].deletion_requested_at).not.toBeNull();
    await repo.setDeletionRequest(id, false);
    expect((await service("select deletion_requested_at from profiles where id = $1", [id])).rows[0].deletion_requested_at).toBeNull();
    await service("insert into notifications (member_id, kind, title) values ($1, 'broadcast', '{}'), ($2, 'broadcast', '{}')", [id, me]);
    await repo.markAllRead(id);
    expect(await repo.unreadCount(id)).toBe(0);
    signIn(me);
    expect(await repo.unreadCount(me)).toBeGreaterThan(0);
    await service("delete from notifications where member_id = $1 and kind = 'broadcast'", [me]);
  });
});

describe("jobs", () => {
  it("listJobs: open only by default, filters, companyIds [] returns none; insiders_count excludes the viewer", async () => {
    signIn(me);
    const all = await repo.listJobs({ viewerId: me });
    expect(all.every((j) => j.is_open)).toBe(true);
    expect(await repo.listJobs({ viewerId: me, companyIds: [] })).toEqual([]);
    const amdocs = (await repo.getCompany("amdocs"))!.id;
    const atAmdocs = await repo.listJobs({ viewerId: me, companyIds: [amdocs] });
    expect(atAmdocs.map((j) => j.company)).toEqual(["Amdocs", "Amdocs", "Amdocs"]);
    expect(atAmdocs[0]).toMatchObject({ company_ref: { slug: "amdocs" }, insiders_count: 4 });
    expect((await repo.listJobs({ viewerId: me, managerialOnly: true })).every((j) => j.is_managerial)).toBe(true);
    expect((await repo.listJobs({ viewerId: me, source: "careers" })).every((j) => j.source === "careers")).toBe(true);
    expect((await repo.listJobs({ viewerId: me, mine: true })).map((j) => j.id)).toEqual([demoId("job-data-lead")]);
    expect((await repo.listJobs({ viewerId: me, q: "Infrastructure" })).map((j) => j.id)).toEqual([demoId("job-em-infra")]);
    expect(await repo.listJobs({ viewerId: me, limit: 2 })).toHaveLength(2);
    // Ahmad at Amdocs does not count himself
    signIn(demoId("u-ahmad"));
    expect((await repo.listJobs({ viewerId: demoId("u-ahmad"), companyIds: [amdocs] }))[0].insiders_count).toBe(3);
  });

  it("getJob: poster from the view, my_referral; createJob; the poster closes and reopens; includeClosed", async () => {
    signIn(me);
    expect(await repo.getJob(demoId("job-em-infra"), me)).toMatchObject({ poster: { id: demoId("u-omar") }, my_referral: { status: "pending" }, referral_count: 1 });
    const id = await repo.createJob(me, {
      title: "Repo test job", company: "Amdocs", job_type: "full_time", work_mode: "remote", is_managerial: false, description: "A job for the repo test.",
    });
    const job = await repo.getJob(id, me);
    expect(job).toMatchObject({ source: "member", posted_by: me, company_ref: { slug: "amdocs" }, poster: { id: me } });
    await repo.setJobOpen(id, me, false);
    expect((await repo.listJobs({ viewerId: me })).map((j) => j.id)).not.toContain(id);
    expect((await repo.listJobs({ viewerId: me, includeClosed: true })).map((j) => j.id)).toContain(id);
    signIn(demoId("u-lina"));
    await repo.setJobOpen(id, demoId("u-lina"), true); // not the poster: nothing
    expect((await service("select is_open from jobs where id = $1", [id])).rows[0].is_open).toBe(false);
    await expect(repo.setJobOpen(id, demoId("u-lina"), true, true)).resolves.toBeUndefined(); // not an admin: RLS matches nothing
    expect((await service("select is_open from jobs where id = $1", [id])).rows[0].is_open).toBe(false);
  });

  it("admin job moderation is audited; listAllJobs for admins only", async () => {
    signIn(me);
    const id = await repo.createJob(me, { title: "Moderated", company: "X", job_type: "full_time", work_mode: "onsite", is_managerial: false, description: "To be moderated." });
    expect((await audited("job.update", () => repo.setJobOpen(id, DEMO_ADMIN_ID, false, true))).detail).toEqual({ id, open: false });
    const all = await repo.listAllJobs();
    expect(all.find((j) => j.id === id)).toMatchObject({ poster_name: "يوسف نصّار", referral_count: 0 });
    expect(all.find((j) => j.id === demoId("job-data-lead"))?.referral_count).toBe(1);
    expect((await audited("job.delete", () => repo.deleteJob(id))).detail).toEqual({ id });
    signIn(me);
    expect(await repo.listAllJobs()).toEqual([]);
  });
});

describe("referrals", () => {
  it("listMyReferrals: incoming and outgoing for the demo member", async () => {
    signIn(me);
    const list = await repo.listMyReferrals(me);
    expect(list.filter((r) => r.direction === "incoming").map((r) => r.id)).toEqual([demoId("ref1")]);
    expect(list.filter((r) => r.direction === "outgoing").map((r) => r.id).sort()).toEqual([demoId("ref13"), demoId("ref2")].sort());
    expect(list.find((r) => r.id === demoId("ref1"))).toMatchObject({ requester: { id: demoId("u-rana") }, insider: { id: me }, job: { title: "Data Engineering Team Lead" } });
  });
});

describe("companies", () => {
  it("listCompanies with counts and following; q matches aliases; getCompany by id or slug; insiders with load", async () => {
    signIn(me);
    const list = await repo.listCompanies({ viewerId: me });
    const amdocs = list.find((c) => c.slug === "amdocs")!;
    expect(amdocs).toMatchObject({ following: true, members: 4, jobs: 3 });
    expect((await repo.listCompanies({ viewerId: me, q: "amdocs.com" })).map((c) => c.slug)).toEqual(["amdocs"]);
    expect(await repo.getCompany(amdocs.id)).toMatchObject({ slug: "amdocs" });
    expect(await repo.getCompany("no-such-company")).toBeNull();
    const insiders = await repo.companyInsiders(amdocs.id);
    expect(insiders.find((i) => i.id === demoId("u-ahmad"))).toMatchObject({ pending: 3, total: 3, full_name_en: "Ahmad Zoabi" });
    expect(insiders.find((i) => i.id === demoId("u-nabil"))).toMatchObject({ total: 0 });
    expect(JSON.stringify(insiders)).not.toMatch(/@mashbak\.test|\+97250/);
  });

  it("follow and unfollow; a member adds a missing company (no sync) and gets the existing id for a known slug", async () => {
    const id = await makeMember();
    signIn(id);
    const nvidia = (await repo.getCompany("nvidia"))!.id;
    await repo.followCompany(id, nvidia, true);
    await repo.followCompany(id, nvidia, true);
    expect(await repo.followedCompanyIds(id)).toEqual([nvidia]);
    await repo.followCompany(id, nvidia, false);
    expect(await repo.followedCompanyIds(id)).toEqual([]);
    const slug = `member-co-${randomUUID().slice(0, 6)}`;
    const before = await auditCount();
    const cid = await repo.upsertCompany({ slug, name: "Member Co", aliases: [" MC ", "mc"] }, id);
    expect((await service("select created_by, sync_enabled, aliases from companies where id = $1", [cid])).rows[0]).toEqual({ created_by: id, sync_enabled: false, aliases: ["mc"] });
    expect(await repo.upsertCompany({ slug, name: "Member Co again" }, id)).toBe(cid);
    expect(await repo.upsertCompany({ slug: "nvidia", name: "NVIDIA" }, id)).toBe(nvidia);
    await expect(repo.upsertCompany({ id: nvidia, slug: "nvidia", name: "Hijacked" }, id)).rejects.toThrow(/forbidden/);
    expect(await auditCount()).toBe(before);
  });

  it("admin company save and delete are audited; listCompaniesAll", async () => {
    const slug = `admin-co-${randomUUID().slice(0, 6)}`;
    const { out: id } = await audited("company.save", () => repo.upsertCompany({ slug, name: "Admin Co", careers_url: "https://jobs.example", sync_enabled: false }, DEMO_ADMIN_ID));
    await audited("company.save", () => repo.upsertCompany({ id, slug, name: "Admin Co 2", name_ar: "شركة" }, DEMO_ADMIN_ID));
    expect((await repo.listCompaniesAll()).find((c) => c.id === id)).toMatchObject({ name: "Admin Co 2", name_ar: "شركة" });
    expect((await audited("company.delete", () => repo.deleteCompany(id))).detail).toEqual({ id });
  });
});

describe("events (admin)", () => {
  it("upsertEvent inserts and updates (audited), deleteEvent, listAttendees with emails", async () => {
    const base: EventItem = {
      id: "", title: L("Repo event"), description: L(""), cover_url: null, location: L("Haifa"), is_online: false, online_url: null,
      starts_at: new Date(Date.now() + 5 * 864e5).toISOString(), ends_at: new Date(Date.now() + 5 * 864e5 + 7200e3).toISOString(),
      capacity: 10, status: "published", members_only: true, created_at: "", send_2h_reminder: true,
    };
    const { out } = await audited("event.save", () => repo.upsertEvent(base));
    const row = (await service("select send_2h_reminder, send_24h_reminder, cancellation_deadline_hours, created_by from events where id = $1", [out.id])).rows[0];
    expect(row).toEqual({ send_2h_reminder: true, send_24h_reminder: true, cancellation_deadline_hours: 12, created_by: DEMO_ADMIN_ID });
    await service("update events set reminded_24h_at = now() where id = $1", [out.id]);
    await audited("event.save", () => repo.upsertEvent({ ...base, id: out.id, starts_at: new Date(Date.now() + 6 * 864e5).toISOString(), cancellation_deadline_hours: 24 }));
    expect((await service("select reminded_24h_at, cancellation_deadline_hours from events where id = $1", [out.id])).rows[0]).toEqual({ reminded_24h_at: null, cancellation_deadline_hours: 24 });
    const attendees = await repo.listAttendees(demoId("ev-leaders-dinner"));
    expect(attendees.map((a) => a.member.email).sort()).toEqual(["lina@mashbak.test", "omar@mashbak.test", "samer@mashbak.test"]);
    expect((await audited("event.delete", () => repo.deleteEvent(out.id))).detail).toEqual({ id: out.id });
    signIn(me);
    expect(await repo.listAttendees(demoId("ev-leaders-dinner"))).toEqual([]);
  });

  it("checkin and promoteWaitlist are audited", async () => {
    const ev = (await service<{ id: string }>("insert into events (title, starts_at, ends_at, capacity) values ('{\"en\":\"A\"}', now() + interval '3 days', now() + interval '3 days 1 hour', 1) returning id")).rows[0].id;
    const [a, b] = [await makeMember(), await makeMember()];
    signIn(a);
    await repo.registerForEvent(ev, a);
    signIn(b);
    await repo.registerForEvent(ev, b);
    const reg = (await service<{ id: string; checkin_code: string }>("select id, checkin_code from registrations where event_id = $1 and member_id = $2", [ev, a])).rows[0];
    expect((await audited("event.checkin", () => repo.checkin(ev, reg.checkin_code))).detail).toEqual({ event: ev, registration: reg.id });
    signIn(DEMO_ADMIN_ID);
    const before = await auditCount();
    expect(await repo.checkin(ev, reg.checkin_code)).toMatchObject({ already: true });
    expect(await auditCount()).toBe(before); // "already" is not audited
    await service("update events set capacity = 2 where id = $1", [ev]);
    const { out, detail } = await audited("event.promote", () => repo.promoteWaitlist(ev));
    expect(out).toEqual([b]);
    expect(detail).toEqual({ id: ev, promoted: 1 });
  });
});

describe("deleteMemberAccount (decision 12)", () => {
  it("as admin: removes the user, keeps their job without a name and their message_log rows without member_id; audited", async () => {
    const id = await makeMember({ email: `del-${randomUUID().slice(0, 6)}@mashbak.test` });
    const email = (await service<{ email: string }>("select email from profiles where id = $1", [id])).rows[0].email;
    signIn(id);
    const job = await repo.createJob(id, { title: "Stays", company: "X", job_type: "full_time", work_mode: "onsite", is_managerial: false, description: "This job stays." });
    const logId = (await service<{ id: string }>("insert into message_log (channel, recipient, member_id, status, template) values ('email', $1, $2, 'sent', 'broadcast') returning id", [email, id])).rows[0].id;
    await service("insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status) values ('Del', $1, '+972500000999', 'X', 1, 'm', true, 'approved')", [email]);
    await service("insert into login_codes (email, code_hash, expires_at) values ($1, 'h', now())", [email]);
    const { out, detail } = await audited("member.delete", () => repo.deleteMemberAccount(id));
    expect(out).toEqual({ prefixes: [`avatars/${id}/`, `cvs/${id}/`], promoted: [] });
    expect(detail).toEqual({ id });
    expect((await service("select count(*)::int as n from users where id = $1", [id])).rows[0].n).toBe(0);
    expect((await service("select posted_by from jobs where id = $1", [job])).rows[0].posted_by).toBeNull();
    // The row stays for the counts, without the member, the address or the text (16 Nov review, SEC-03)
    const log = (await service<{ member_id: string | null; recipient: string }>("select member_id, recipient from message_log where id = $1", [logId])).rows[0];
    expect(log.member_id).toBeNull();
    expect(log.recipient).not.toBe(email);
    expect((await service("select count(*)::int as n from applications where email = $1", [email])).rows[0].n).toBe(0);
    expect((await service("select count(*)::int as n from login_codes where email = $1", [email])).rows[0].n).toBe(0);
  });

  it("refuses self and refuses a member caller", async () => {
    signIn(DEMO_ADMIN_ID);
    await expect(repo.deleteMemberAccount(DEMO_ADMIN_ID)).rejects.toThrow(/self/);
    const other = await makeMember();
    signIn(me);
    await expect(repo.deleteMemberAccount(other)).rejects.toMatchObject({ code: "42501" });
    expect((await service("select count(*)::int as n from users where id = $1", [other])).rows[0].n).toBe(1);
  });
});
