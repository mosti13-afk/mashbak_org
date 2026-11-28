import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_ID } from "@/server/seed/demo";
import { setCvFile } from "@/server/storage/profile-files";
import { as as asSql, expectDenied, makeMember, service } from "./helpers";

// Fixes from the M2/M3 pre-merge review (migration 0003_m3_fixes, data layer). Each test names its finding id.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const as = <T>(id: string | null, fn: () => Promise<T>) => {
  signIn(id);
  return fn();
};
const MSG = "Please refer me, thank you.";
const NONE = { kind: "none" } as const;

async function memberJob(poster: string) {
  return (await service<{ id: string }>("insert into jobs (title, company, posted_by) values ('PM', 'Somewhere', $1) returning id", [poster])).rows[0].id;
}
async function companyJob() {
  const slug = `fix-${randomUUID().slice(0, 8)}`;
  const company = (await service<{ id: string }>("insert into companies (slug, name) values ($1, $1) returning id", [slug])).rows[0].id;
  const insider = await makeMember({ name: "Insider Person" });
  await service("update profiles set company_id = $2, open_to_referrals = true where id = $1", [insider, company]);
  const job = (await service<{ id: string }>("insert into jobs (title, company, company_id, source) values ('Engineer', $1, $2, 'careers') returning id", [slug, company])).rows[0].id;
  return { company, insider, job };
}
async function event(capacity: number | null = 1, o: { status?: string } = {}) {
  return (
    await service<{ id: string }>(
      `insert into events (title, starts_at, ends_at, capacity, status) values ('{"en":"Fix event"}', now() + interval '3 days', now() + interval '3 days 2 hours', $1, $2) returning id`,
      [capacity, o.status ?? "published"],
    )
  ).rows[0].id;
}
const regStatus = async (ev: string, m: string) =>
  (await service<{ status: string }>("select status from registrations where event_id = $1 and member_id = $2", [ev, m])).rows[0]?.status;

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(async () => {
  // Keep later files' seed counts and visitor lists unchanged.
  await service("delete from companies where slug like $1", ["fix-%"]);
  await service("delete from dropdown_options where type like 'FIX\\_%'");
  await closePools();
});

describe("R1 referral addressed to the poster (to_poster)", () => {
  it("is set at insert from the chosen insider; a deleted insider never hands the request or its CV to the poster", async () => {
    const poster = await makeMember();
    const job = await memberJob(poster);
    const [insider, requester] = [await makeMember(), await makeMember()];
    // A request on the poster's job addressed to another member (as the demo seed or an import can insert).
    const id = (
      await service<{ id: string; to_poster: boolean }>(
        "insert into referral_requests (job_id, requester_id, insider_id, message, cv_file) values ($1, $2, $3, $4, 'cvs/x/a.pdf') returning id, to_poster",
        [job, requester, insider, MSG],
      )
    ).rows[0];
    expect(id.to_poster).toBe(false);
    await service("update referral_requests set insider_id = null where id = $1", [id.id]); // what on delete set null does
    expect(await as(poster, () => repo.getReferralCv(id.id))).toBeNull();
    expect(await as(poster, () => repo.listReferralsForJob(job))).toEqual([]);
    expect(await as(poster, () => repo.pendingCounts(poster))).toMatchObject({ referrals: 0 });
    expect(await as(poster, () => repo.respondReferral(id.id, poster, true))).toBe(false);
    expect((await as(poster, () => repo.listMyReferrals(poster))).map((r) => r.id)).not.toContain(id.id);
  });

  it("a request with no insider chosen stays the poster's (respond, CV, counts)", async () => {
    const poster = await makeMember();
    const job = await memberJob(poster);
    const requester = await makeMember();
    const r = await as(requester, () => repo.requestReferral({ jobId: job, viewerId: requester, insiderId: null, message: MSG, cv: NONE }));
    expect(r.result).toBe("ok");
    expect((await service<{ to_poster: boolean }>("select to_poster from referral_requests where id = $1", [r.id])).rows[0].to_poster).toBe(true);
    expect(await as(poster, () => repo.pendingCounts(poster))).toMatchObject({ referrals: 1 });
    expect(await as(poster, () => repo.respondReferral(r.id!, poster, false))).toBe(true);
  });

  it("deleting the insider or the poster declines their pending incoming requests, so the requester can ask again", async () => {
    const { insider, job } = await companyJob();
    const requester = await makeMember();
    expect((await as(requester, () => repo.requestReferral({ jobId: job, viewerId: requester, insiderId: insider, message: MSG, cv: NONE }))).result).toBe("ok");
    const poster = await makeMember();
    const pjob = await memberJob(poster);
    expect((await as(requester, () => repo.requestReferral({ jobId: pjob, viewerId: requester, insiderId: null, message: MSG, cv: NONE }))).result).toBe("ok");
    await as(DEMO_ADMIN_ID, () => repo.deleteMemberAccount(insider));
    await as(DEMO_ADMIN_ID, () => repo.deleteMemberAccount(poster));
    const rows = (
      await service<{ job_id: string; status: string; insider_id: string | null }>(
        "select job_id, status, insider_id from referral_requests where requester_id = $1 order by created_at",
        [requester],
      )
    ).rows;
    expect(rows).toEqual([
      { job_id: job, status: "declined", insider_id: null },
      { job_id: pjob, status: "declined", insider_id: null },
    ]);
    const other = await makeMember();
    await service("update profiles set company_id = (select company_id from jobs where id = $2), open_to_referrals = true where id = $1", [other, job]);
    expect((await as(requester, () => repo.requestReferral({ jobId: job, viewerId: requester, insiderId: other, message: MSG, cv: NONE }))).result).toBe("ok");
  });
});

describe("R2 a job an admin closed", () => {
  it("cannot be reopened or edited by its poster (repo and RLS); the admin reopen clears the flag", async () => {
    const poster = await makeMember();
    const job = await memberJob(poster);
    await as(DEMO_ADMIN_ID, () => repo.setJobOpen(job, DEMO_ADMIN_ID, false, true));
    const row = async () => (await service<{ is_open: boolean; closed_by_admin: boolean }>("select is_open, closed_by_admin from jobs where id = $1", [job])).rows[0];
    expect(await row()).toEqual({ is_open: false, closed_by_admin: true });
    await as(poster, () => repo.setJobOpen(job, poster, true));
    expect(await row()).toEqual({ is_open: false, closed_by_admin: true });
    expect((await asSql(poster, "update jobs set is_open = true where id = $1", [job])).rowCount).toBe(0);
    expect((await as(poster, () => repo.getJob(job, poster)))?.closed_by_admin).toBe(true);
    await as(DEMO_ADMIN_ID, () => repo.setJobOpen(job, DEMO_ADMIN_ID, true, true));
    expect(await row()).toEqual({ is_open: true, closed_by_admin: false });
    // The poster's own close and reopen still work, and they can never set the flag themselves.
    await as(poster, () => repo.setJobOpen(job, poster, false));
    await as(poster, () => repo.setJobOpen(job, poster, true));
    expect(await row()).toEqual({ is_open: true, closed_by_admin: false });
    await expectDenied(asSql(poster, "update jobs set closed_by_admin = true where id = $1", [job]));
  });
});

describe("R3 and R6 registration", () => {
  it("R6: created is true only for the call that inserted the row", async () => {
    const ev = await event(5);
    const a = await makeMember();
    expect(await as(a, () => repo.registerForEvent(ev, a))).toEqual({ result: "registered", created: true, promoted: [] });
    expect(await as(a, () => repo.registerForEvent(ev, a))).toEqual({ result: "registered", created: false, promoted: [] });
    await as(a, () => repo.cancelRegistration(ev, a));
    expect(await as(a, () => repo.registerForEvent(ev, a))).toEqual({ result: "registered", created: true, promoted: [] });
  });

  it("R3: a seat freed outside cancel_registration goes to the waitlist first, not to a newcomer", async () => {
    const ev = await event(1);
    const [a, b, c] = [await makeMember(), await makeMember(), await makeMember()];
    await as(a, () => repo.registerForEvent(ev, a));
    await as(b, () => repo.registerForEvent(ev, b));
    expect(await regStatus(ev, b)).toBe("waitlist");
    await service("delete from registrations where event_id = $1 and member_id = $2", [ev, a]); // e.g. a cascade
    expect(await as(c, () => repo.registerForEvent(ev, c))).toEqual({ result: "waitlist", created: true, promoted: [b] });
    expect(await regStatus(ev, b)).toBe("registered");
  });

  it("R3: deleting a registered member's account promotes the waitlist and returns the promotions", async () => {
    const ev = await event(1);
    const [a, b] = [await makeMember(), await makeMember()];
    await as(a, () => repo.registerForEvent(ev, a));
    await as(b, () => repo.registerForEvent(ev, b));
    const out = await as(DEMO_ADMIN_ID, () => repo.deleteMemberAccount(a));
    expect(out.promoted).toEqual([{ eventId: ev, memberIds: [b] }]);
    expect(await regStatus(ev, b)).toBe("registered");
  });

  it("R3: publishing a draft (any admin update) promotes the waitlist while seats are free", async () => {
    const ev = await event(1);
    const [a, b] = [await makeMember(), await makeMember()];
    await as(a, () => repo.registerForEvent(ev, a));
    await as(b, () => repo.registerForEvent(ev, b));
    await service("update events set status = 'draft' where id = $1", [ev]);
    await service("update registrations set status = 'cancelled' where event_id = $1 and member_id = $2", [ev, a]);
    const saved = await as(DEMO_ADMIN_ID, () => repo.upsertEvent({ id: ev, status: "published" } as never));
    expect(saved).toEqual({ id: ev, promoted: [b] });
  });
});

describe("R8 check-in", () => {
  it("a waitlisted ticket is refused with its name and stays on the waitlist", async () => {
    const ev = await event(1);
    const [a, b] = [await makeMember(), await makeMember({ name: "Waiting Person" })];
    await as(a, () => repo.registerForEvent(ev, a));
    await as(b, () => repo.registerForEvent(ev, b));
    const code = (await service<{ c: string }>("select checkin_code as c from registrations where event_id = $1 and member_id = $2", [ev, b])).rows[0].c;
    expect(await as(DEMO_ADMIN_ID, () => repo.checkin(ev, code))).toEqual({ ok: false, reason: "waitlist", name: "Waiting Person" });
    expect(await regStatus(ev, b)).toBe("waitlist");
  });
});

describe("R24 and R25 event reads", () => {
  it("R24: a member holding a registration still gets a cancelled event (no link); others do not", async () => {
    const ev = await event(5);
    const [a, other] = [await makeMember(), await makeMember()];
    await as(a, () => repo.registerForEvent(ev, a));
    await service("update events set status = 'cancelled', is_online = true, online_url = 'https://meet.example/y' where id = $1", [ev]);
    const got = await as(a, () => repo.getEvent(ev, a));
    expect(got).toMatchObject({ id: ev, status: "cancelled", online_url: null, my_registration: { status: "registered" } });
    expect(await as(other, () => repo.getEvent(ev, other))).toBeNull();
    expect(await as(null, () => repo.getEvent(ev, null))).toBeNull();
    await service("update registrations set status = 'cancelled' where event_id = $1", [ev]);
    expect(await as(a, () => repo.getEvent(ev, a))).toBeNull();
  });

  it("R25: admins get waitlist_count on the list; members get 0", async () => {
    const ev = await event(1);
    const ms = [await makeMember(), await makeMember(), await makeMember()];
    for (const m of ms) await as(m, () => repo.registerForEvent(ev, m));
    const admin = (await as(DEMO_ADMIN_ID, () => repo.listEvents({ when: "upcoming", includeDrafts: true }))).find((e) => e.id === ev);
    expect(admin).toMatchObject({ registered_count: 1, waitlist_count: 2 });
    const member = (await as(ms[0], () => repo.listEvents({ when: "upcoming", viewerId: ms[0] }))).find((e) => e.id === ev);
    expect(member?.waitlist_count).toBe(0);
  });
});

describe("R20 and R22 referral reads", () => {
  it("R22: requestReferral returns the new id; R20: my_referral carries the chosen insider", async () => {
    const { insider, job } = await companyJob();
    const requester = await makeMember();
    const r = await as(requester, () => repo.requestReferral({ jobId: job, viewerId: requester, insiderId: insider, message: MSG, cv: NONE }));
    expect(r.result).toBe("ok");
    expect((await service<{ id: string }>("select id from referral_requests where job_id = $1 and requester_id = $2", [job, requester])).rows[0].id).toBe(r.id);
    expect(await as(requester, () => repo.requestReferral({ jobId: job, viewerId: requester, insiderId: insider, message: MSG, cv: NONE }))).toEqual({ result: "duplicate", id: null });
    const j = await as(requester, () => repo.getJob(job, requester));
    expect(j?.my_referral).toMatchObject({ id: r.id, insider: { id: insider, full_name_en: "Insider Person" } });
    expect(JSON.stringify(j?.my_referral?.insider)).not.toMatch(/@mashbak\.test/);
    await service("update profiles set status = 'suspended' where id = $1", [insider]);
    expect((await as(requester, () => repo.getJob(job, requester)))?.my_referral?.insider).toBeNull();
  });
});

describe("R5 CV replacement and referrals", () => {
  it("setCvFile hands back the old object only when no referral points at it", async () => {
    const { insider, job } = await companyJob();
    const requester = await makeMember();
    const first = `cvs/${requester}/first.pdf`;
    expect(await setCvFile(requester, first)).toBeNull();
    expect((await as(requester, () => repo.requestReferral({ jobId: job, viewerId: requester, insiderId: insider, message: MSG, cv: { kind: "file" } }))).result).toBe("ok");
    expect(await setCvFile(requester, `cvs/${requester}/second.pdf`)).toBeNull(); // first is referenced: kept
    expect(await setCvFile(requester, `cvs/${requester}/third.pdf`)).toBe(`cvs/${requester}/second.pdf`); // unreferenced: delete
    expect(await setCvFile(requester, null)).toBe(`cvs/${requester}/third.pdf`);
  });

  it("a referral that read the CV under its lock is visible to the replace path (no delete of a referenced object)", async () => {
    const { insider, job } = await companyJob();
    const requester = await makeMember();
    const first = `cvs/${requester}/race.pdf`;
    await setCvFile(requester, first);
    // Both at once: the replaced object must never be handed back for deletion while a referral points at it.
    signIn(requester);
    const [ref, prev] = await Promise.all([
      repo.requestReferral({ jobId: job, viewerId: requester, insiderId: insider, message: MSG, cv: { kind: "file" } }),
      setCvFile(requester, `cvs/${requester}/new.pdf`),
    ]);
    expect(ref.result).toBe("ok");
    const cv = (await service<{ cv_file: string }>("select cv_file from referral_requests where id = $1", [ref.id])).rows[0].cv_file;
    if (cv === first) expect(prev).toBeNull();
    else expect(cv).toBe(`cvs/${requester}/new.pdf`);
  });
});

describe("R17 reviewApplication", () => {
  async function application(email: string) {
    return (
      await service<{ id: string }>(
        "insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed) values ('X', $1, '+972500000000', 'H', 3, 'M', true) returning id",
        [email],
      )
    ).rows[0].id;
  }

  it("reports changed once for a double approval and maps a second pending application to duplicate", async () => {
    const email = `rev-${randomUUID().slice(0, 8)}@mashbak.test`;
    const id = await application(email);
    signIn(DEMO_ADMIN_ID);
    expect(await repo.reviewApplication(id, "approved", "ok")).toMatchObject({ result: "ok", changed: true, app: { status: "approved" } });
    expect(await repo.reviewApplication(id, "approved", "note edit")).toMatchObject({ result: "ok", changed: false, app: { review_note: "note edit" } });
    await application(email); // a new pending application for the same email
    expect(await repo.reviewApplication(id, "pending", null)).toEqual({ result: "duplicate", app: null });
    expect(await repo.reviewApplication(randomUUID(), "approved", null)).toEqual({ result: "not_found", app: null });
  });
});

describe("R18 bulk dropdown add", () => {
  it("keeps the label, order and active flag of an existing key; approves a pending suggestion", async () => {
    const type = `FIX_${randomUUID().slice(0, 6).toUpperCase()}`;
    await service("insert into dropdown_options (type, key, label, sort_order, is_active, status) values ($1, 'kept', '{\"en\":\"Kept\"}', 7, false, 'approved')", [type]);
    await service("insert into dropdown_options (type, key, label, sort_order, is_active, status) values ($1, 'sugg', '{\"en\":\"Sugg\"}', 9, false, 'pending')", [type]);
    signIn(DEMO_ADMIN_ID);
    for (const [i, key] of ["kept", "sugg", "new"].entries()) {
      await repo.upsertDropdown({ type, key, label: {}, sort_order: i, is_active: true, status: "approved" });
    }
    const rows = (
      await service<{ key: string; label: unknown; sort_order: number; is_active: boolean; status: string }>(
        "select key, label, sort_order, is_active, status from dropdown_options where type = $1 order by key",
        [type],
      )
    ).rows;
    expect(rows).toEqual([
      { key: "kept", label: { en: "Kept" }, sort_order: 7, is_active: false, status: "approved" },
      { key: "new", label: {}, sort_order: 2, is_active: true, status: "approved" },
      { key: "sugg", label: { en: "Sugg" }, sort_order: 9, is_active: true, status: "approved" },
    ]);
  });
});

describe("E1 contact messages", () => {
  it("countUnrepliedMessages and getMessage (admins only)", async () => {
    const id = (
      await service<{ id: string }>("insert into contact_messages (name, email, message) values ('N', 'n@mashbak.test', 'Hello there') returning id")
    ).rows[0].id;
    signIn(DEMO_ADMIN_ID);
    const before = await repo.countUnrepliedMessages();
    expect(before).toBeGreaterThan(0);
    expect(await repo.getMessage(id)).toMatchObject({ id, name: "N" });
    expect(await repo.getMessage("nope")).toBeNull();
    await repo.markMessageReplied(id);
    expect(await repo.countUnrepliedMessages()).toBe(before - 1);
    const member = await makeMember();
    signIn(member);
    expect(await repo.getMessage(id)).toBeNull();
    expect(await repo.countUnrepliedMessages()).toBe(0);
  });
});
