import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CvChoice, Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_ID } from "@/server/seed/demo";
import { makeMember, service } from "./helpers";

// Referral requests (CL-9, spec stories M3 and M4, docs/plans/M3.md decision 4): who may be asked, the CV choice, one
// open (pending or accepted) request per member per job, the state machine and who may read the CV.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const as = <T>(id: string, fn: () => Promise<T>) => {
  signIn(id);
  return fn();
};
const MSG = "Hi, I would love a referral for this role.";
const NONE: CvChoice = { kind: "none" };

/** A fresh company with one insider (open to referrals) and an open careers job there (no poster). */
async function setup() {
  const slug = `ref-${randomUUID().slice(0, 8)}`;
  const company = (await service<{ id: string }>("insert into companies (slug, name) values ($1, $1) returning id", [slug])).rows[0].id;
  const insider = await makeMember();
  await service("update profiles set company_id = $2, open_to_referrals = true where id = $1", [insider, company]);
  const job = (await service<{ id: string }>("insert into jobs (title, company, company_id, source) values ('Engineer', $1, $2, 'careers') returning id", [slug, company])).rows[0].id;
  const requester = await makeMember();
  return { company, insider, job, requester };
}
const refId = async (job: string, requester: string) =>
  (await service<{ id: string }>("select id from referral_requests where job_id = $1 and requester_id = $2 order by created_at desc limit 1", [job, requester])).rows[0].id;
const askFull = (s: { job: string; requester: string }, insiderId: string | null, cv: CvChoice = NONE, message = MSG) =>
  as(s.requester, () => repo.requestReferral({ jobId: s.job, viewerId: s.requester, insiderId, message, cv }));
const ask = async (s: { job: string; requester: string }, insiderId: string | null, cv: CvChoice = NONE, message = MSG) =>
  (await askFull(s, insiderId, cv, message)).result;

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(async () => {
  await service("delete from companies where slug like $1", ["ref-%"]); // keeps the seed counts for later files (jobs cascade)
  await closePools();
});

describe("request_referral", () => {
  it("ok via an insider at the job's company; invalid for another company's insider, one closed to referrals, self, no target", async () => {
    const s = await setup();
    const other = await setup();
    expect(await ask(s, other.insider)).toBe("invalid");
    const closed = await makeMember();
    await service("update profiles set company_id = $2, open_to_referrals = false where id = $1", [closed, s.company]);
    expect(await ask(s, closed)).toBe("invalid");
    expect(await ask(s, s.requester)).toBe("invalid");
    expect(await ask(s, null)).toBe("invalid"); // careers job: no poster to fall back to
    expect(await ask(s, s.insider, NONE, "Hi")).toBe("invalid");
    expect(await ask(s, s.insider)).toBe("ok");
  });

  it("the poster is a valid target, with or without being chosen", async () => {
    const poster = await makeMember();
    const job = (await service<{ id: string }>("insert into jobs (title, company, posted_by) values ('PM', 'Somewhere', $1) returning id", [poster])).rows[0].id;
    const a = await makeMember();
    const b = await makeMember();
    expect(await ask({ job, requester: a }, null)).toBe("ok");
    expect(await ask({ job, requester: b }, poster)).toBe("ok");
    expect(await ask({ job, requester: poster }, null)).toBe("invalid"); // the poster cannot ask themselves
  });

  it("CV choice: file needs an uploaded CV and copies it; link needs https", async () => {
    const s = await setup();
    expect(await ask(s, s.insider, { kind: "file" })).toBe("invalid");
    expect(await ask(s, s.insider, { kind: "link", url: "http://cv.example/me" })).toBe("invalid");
    expect(await ask(s, s.insider, { kind: "link", url: "https://cv.example/" + "x".repeat(600) })).toBe("invalid");
    await service("update profiles set cv_file = $2, cv_url = 'https://cv.example/profile' where id = $1", [s.requester, `cvs/${s.requester}/a.pdf`]);
    expect(await ask(s, s.insider, { kind: "file" })).toBe("ok");
    const row = (await service("select cv_file, cv_url from referral_requests where id = $1", [await refId(s.job, s.requester)])).rows[0];
    expect(row).toEqual({ cv_file: `cvs/${s.requester}/a.pdf`, cv_url: null });
    const t = await setup();
    expect(await ask(t, t.insider, { kind: "link", url: "https://cv.example/me" })).toBe("ok");
    expect((await service("select cv_file, cv_url from referral_requests where id = $1", [await refId(t.job, t.requester)])).rows[0]).toEqual({
      cv_file: null, cv_url: "https://cv.example/me",
    });
  });

  it("closed for a closed, archived or expired job, and an unknown one", async () => {
    const s = await setup();
    await service("update jobs set is_open = false where id = $1", [s.job]);
    expect(await ask(s, s.insider)).toBe("closed");
    await service("update jobs set is_open = true, archived = true where id = $1", [s.job]);
    expect(await ask(s, s.insider)).toBe("closed");
    await service("update jobs set archived = false, expires_at = now() - interval '1 day' where id = $1", [s.job]);
    expect(await ask(s, s.insider)).toBe("closed");
    expect(await ask({ job: randomUUID(), requester: s.requester }, s.insider)).toBe("closed");
  });

  it("duplicate while pending and while accepted; ok again after a decline and after a withdrawal", async () => {
    const s = await setup();
    const second = await makeMember();
    await service("update profiles set company_id = $2, open_to_referrals = true where id = $1", [second, s.company]);
    expect(await ask(s, s.insider)).toBe("ok");
    expect(await ask(s, second)).toBe("duplicate");
    const id = await refId(s.job, s.requester);
    expect(await as(s.insider, () => repo.respondReferral(id, s.insider, true, "Sure"))).toBe(true);
    expect(await ask(s, second)).toBe("duplicate");

    const t = await setup();
    expect(await ask(t, t.insider)).toBe("ok");
    expect(await as(t.insider, () => repo.respondReferral("not-a-uuid", t.insider, false))).toBe(false);
    const tid = await refId(t.job, t.requester);
    expect(await as(t.insider, () => repo.respondReferral(tid, t.insider, false, null))).toBe(true);
    expect(await ask(t, t.insider)).toBe("ok");
    const tid2 = await refId(t.job, t.requester);
    expect(await as(t.requester, () => repo.withdrawReferral(tid2, t.requester))).toBe(true);
    expect(await ask(t, t.insider)).toBe("ok");
  });

  it("two concurrent requests give exactly one ok", async () => {
    const s = await setup();
    signIn(s.requester);
    const results = await Promise.all([1, 2, 3].map(() => repo.requestReferral({ jobId: s.job, viewerId: s.requester, insiderId: s.insider, message: MSG, cv: NONE })));
    expect(results.map((r) => r.result).sort()).toEqual(["duplicate", "duplicate", "ok"]);
  });
});

describe("the state machine", () => {
  it("only the insider accepts or declines (with the note), only while pending", async () => {
    const s = await setup();
    expect(await ask(s, s.insider)).toBe("ok");
    const id = await refId(s.job, s.requester);
    const stranger = await makeMember();
    expect(await as(stranger, () => repo.respondReferral(id, stranger, true))).toBe(false);
    expect(await as(s.requester, () => repo.respondReferral(id, s.requester, true))).toBe(false);
    expect(await as(s.insider, () => repo.respondReferral(id, s.insider, true, "  Happy to help  "))).toBe(true);
    expect((await service("select status, insider_note from referral_requests where id = $1", [id])).rows[0]).toEqual({ status: "accepted", insider_note: "Happy to help" });
    expect(await as(s.insider, () => repo.respondReferral(id, s.insider, false))).toBe(false);
  });

  it("only the requester withdraws, only while pending; only the requester reports outcomes, only after acceptance, and may update them", async () => {
    const s = await setup();
    expect(await ask(s, s.insider)).toBe("ok");
    const id = await refId(s.job, s.requester);
    expect(await as(s.requester, () => repo.referralOutcome(id, s.requester, "interview"))).toBe(false);
    expect(await as(s.insider, () => repo.withdrawReferral(id, s.insider))).toBe(false);
    expect(await as(s.insider, () => repo.respondReferral(id, s.insider, true))).toBe(true);
    expect(await as(s.requester, () => repo.withdrawReferral(id, s.requester))).toBe(false);
    expect(await as(s.insider, () => repo.referralOutcome(id, s.insider, "hired"))).toBe(false);
    expect(await as(s.requester, () => repo.referralOutcome(id, s.requester, "interview"))).toBe(true);
    expect(await as(s.requester, () => repo.referralOutcome(id, s.requester, "offer"))).toBe(true);
    expect((await service("select outcome from referral_requests where id = $1", [id])).rows[0].outcome).toBe("offer");
  });
});

describe("reads", () => {
  it("getReferralCv: requester, insider and admin; null for another member; listMyReferrals directions", async () => {
    const s = await setup();
    await service("update profiles set cv_file = $2 where id = $1", [s.requester, `cvs/${s.requester}/b.pdf`]);
    expect(await ask(s, s.insider, { kind: "file" })).toBe("ok");
    const id = await refId(s.job, s.requester);
    const expected = { requester_id: s.requester, cv_file: `cvs/${s.requester}/b.pdf`, cv_url: null };
    expect(await as(s.requester, () => repo.getReferralCv(id))).toEqual(expected);
    expect(await as(s.insider, () => repo.getReferralCv(id))).toEqual(expected);
    expect(await as(DEMO_ADMIN_ID, () => repo.getReferralCv(id))).toEqual(expected);
    const other = await makeMember();
    expect(await as(other, () => repo.getReferralCv(id))).toBeNull();
    expect(await as(other, () => repo.getReferralCv("nope"))).toBeNull();
    const out = await as(s.requester, () => repo.listMyReferrals(s.requester));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ direction: "outgoing", job: { id: s.job, title: "Engineer" }, requester: { id: s.requester }, insider: { id: s.insider } });
    const inc = await as(s.insider, () => repo.listMyReferrals(s.insider));
    expect(inc.map((r) => [r.id, r.direction, r.cv_file])).toEqual([[id, "incoming", `cvs/${s.requester}/b.pdf`]]);
    expect(JSON.stringify(inc)).not.toMatch(/@mashbak\.test/);
  });

  it("listReferralsForJob: the poster sees the requests addressed to them; job reads carry my_referral and insiders_count", async () => {
    const poster = await makeMember();
    const job = (await service<{ id: string }>("insert into jobs (title, company, posted_by) values ('Lead', 'Elsewhere', $1) returning id", [poster])).rows[0].id;
    const a = await makeMember();
    expect(await ask({ job, requester: a }, null)).toBe("ok");
    const list = await as(poster, () => repo.listReferralsForJob(job));
    expect(list.map((r) => r.requester.id)).toEqual([a]);
    expect(await as(a, () => repo.listReferralsForJob(job))).toHaveLength(1); // own request
    const j = await as(a, () => repo.getJob(job, a));
    expect(j).toMatchObject({ my_referral: { status: "pending" }, referral_count: 1, insiders_count: 0, poster: { id: poster } });
  });
});
