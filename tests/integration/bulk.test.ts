import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BroadcastInput, Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { enqueueBroadcast, jerusalemDate, resumeBulk, sendWeeklyDigest } from "@/server/notify/bulk";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// Weekly digest (Q33, spec 7.12, CL-12 digest and news) and broadcast enqueueing (D3 broadcast part, D12;
// docs/plans/M4.md decisions 10 and 11). Each digest test runs at its own fixed Sunday in 2030, so the 7-day windows
// only see the rows the test backdates; assertions are per member because the whole test database takes part.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const DAY = 864e5;
let sunday = 0;
/** 09:00 Asia/Jerusalem on a fresh Sunday in 2030 (winter time, UTC+2). */
const nextSunday = () => new Date(Date.UTC(2030, 0, 6 + 14 * sunday++, 7));
const ago = (now: Date, days: number) => new Date(now.getTime() - days * DAY);

async function member(o: { locale?: "ar" | "en" | "he"; prefs?: object; notifyEmail?: boolean; sector?: string; mentor?: boolean } = {}) {
  const id = await makeMember();
  await service("update profiles set locale = $2, notify_prefs = $3::jsonb, notify_email = $4, sector = $5, open_to_mentoring = $6 where id = $1", [
    id, o.locale ?? "en", JSON.stringify(o.prefs ?? {}), o.notifyEmail ?? true, o.sector ?? null, o.mentor ?? false,
  ]);
  return id;
}
async function companyWithJob(now: Date, follower: string, title = "Platform Engineer") {
  const slug = `bulk-${randomUUID().slice(0, 8)}`;
  const name = `Bulk ${slug.slice(5)}`;
  const companyId = (await service<{ id: string }>("insert into companies (slug, name) values ($1, $2) returning id", [slug, name])).rows[0].id;
  await service("insert into company_follows (member_id, company_id) values ($1, $2)", [follower, companyId]);
  await service(
    "insert into jobs (title, company, company_id, source, created_at, expires_at) values ($1, $2, $3, 'member', $4, $5)",
    [title, name, companyId, ago(now, 1), new Date(now.getTime() + 30 * DAY)],
  );
  return { companyId, name };
}
const digestRows = async (memberId: string, week: string) =>
  (await service<{ channel: string; body: string; locale: string; status: string }>(
    "select channel, body, locale, status from message_log where member_id = $1 and batch = $2 order by channel", [memberId, `digest:${week}`],
  )).rows;
const inApp = async (memberId: string, kind: string) =>
  (await service<{ link: string | null; body: Record<string, string> }>("select link, body from notifications where member_id = $1 and kind = $2", [memberId, kind])).rows;

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
afterAll(async () => {
  await cleanupSince(started);
  await service("delete from broadcasts where created_at >= $1", [started]);
  await service("delete from digest_runs");
  await service("delete from applications where email like 'bulk-%'");
  await service("delete from companies where slug like 'bulk-%'");
  await closePools();
});

describe("weekly digest (Q33, 7.12)", () => {
  it("a follower of a company with a new job gets one batched email in their locale and one in-app row; a rerun queues 0", async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const he = await member({ locale: "he" });
    const { name } = await companyWithJob(now, he, "Data Engineer");
    const quiet = await member();

    const first = await sendWeeklyDigest({ now });
    expect(first).toMatchObject({ week, done: true });
    expect(first.queued).toBeGreaterThanOrEqual(1);
    const rows = await digestRows(he, week);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ channel: "email", locale: "he", status: "pending" });
    expect(rows[0].body).toContain(`משרות חדשות בחברות שבמעקב שלך:\n• Data Engineer · ${name}`);
    expect(await inApp(he, "weekly_digest")).toHaveLength(1);
    expect(await digestRows(quiet, week)).toEqual([]);
    expect(await inApp(quiet, "weekly_digest")).toEqual([]);

    const again = await sendWeeklyDigest({ now });
    expect(again.queued).toBe(0);
    expect(await digestRows(he, week)).toHaveLength(1);
    const run = (await service<{ finished_at: Date | null; queued: number; members: number }>("select * from digest_runs where week = $1", [week])).rows[0];
    expect(run.finished_at).not.toBeNull();
    expect(run.queued).toBe(first.queued);
  });

  it("a post of a closed group counts only for the group's members (migration 0014)", async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const g = (await service<{ id: string; tag: string }>(
      "update programs set is_group = true, group_closed = true where slug = 'accountnet-accounting-hub' returning id, public.group_tag(title, slug) as tag")).rows[0];
    const [author, inside, outside] = [await member(), await member(), await member()];
    await service("insert into group_members (program_id, member_id) select $1, m from unnest($2::uuid[]) m on conflict do nothing", [g.id, [author, inside]]);
    const ask = (await service<{ id: string }>(
      "insert into asks (member_id, kind, title, tags, created_at) values ($1, 'ask', 'Closed group question', $2, $3) returning id", [author, [g.tag], ago(now, 1)])).rows[0].id;
    // Since review 16 Nov 2026 (MSG-10) a count of new posts makes no email on its own: both get one for a job, and
    // only the group's members may see the post named in it.
    await companyWithJob(now, inside);
    await companyWithJob(now, outside);
    try {
      await sendWeeklyDigest({ now });
      expect(await digestRows(inside, week)).toHaveLength(1);
      const [mail] = await digestRows(outside, week);
      expect(mail.body).not.toContain("Closed group question");
    } finally {
      await service("delete from asks where id = $1", [ask]);
      await service("delete from group_members where program_id = $1 and member_id = any($2::uuid[])", [g.id, [author, inside]]);
    }
  });

  it("digest.email off or the email master switch off gets nothing, in-app included", async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const off = await member({ prefs: { digest: { email: false } } });
    const muted = await member({ notifyEmail: false });
    await companyWithJob(now, off);
    await companyWithJob(now, muted);
    await sendWeeklyDigest({ now });
    for (const m of [off, muted]) {
      expect(await digestRows(m, week)).toEqual([]);
      expect(await inApp(m, "weekly_digest")).toEqual([]);
    }
  });

  it("the waiting line counts pending referrals as insider and pending chats as recipient; no new-members count line (MSG-10)", async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const insider = await member();
    const [asker, chatter] = [await member(), await member()];
    const jobId = (await service<{ id: string }>("insert into jobs (title, company, source) values ('Any job', 'Any', 'member') returning id")).rows[0].id;
    await service("insert into referral_requests (job_id, requester_id, insider_id, message) values ($1, $2, $3, 'please')", [jobId, asker, insider]);
    await service("insert into connections (requester_id, recipient_id, message) values ($1, $2, 'hi')", [chatter, insider]);
    const app = (email: string, reviewed: Date) =>
      service(
        `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status, reviewed_at)
         values ('A', $1, '+972500000999', 'H', 3, 'M', true, 'approved', $2)`,
        [email, reviewed],
      );
    await app(`bulk-a-${randomUUID().slice(0, 6)}@mashbak.test`, ago(now, 2));
    await app(`bulk-b-${randomUUID().slice(0, 6)}@mashbak.test`, ago(now, 6));
    await app(`bulk-c-${randomUUID().slice(0, 6)}@mashbak.test`, ago(now, 10));

    await sendWeeklyDigest({ now });
    const [row] = await digestRows(insider, week);
    expect(row.body).toContain("Requests waiting for your reply: 2");
    expect(row.body).not.toContain("New members this week"); // review 16 Nov 2026 (MSG-10): the count led nowhere
    // the new-members line alone does not trigger a digest
    const nobody = await member();
    expect(await digestRows(nobody, week)).toEqual([]);
  });

  it("budgetMs 0 leaves the run unfinished; resumeBulk completes it with each member exactly once", async () => {
    const now = nextSunday();
    const week = jerusalemDate(now);
    const [a, b] = [await member(), await member()];
    await companyWithJob(now, a);
    await companyWithJob(now, b);
    const cut = await sendWeeklyDigest({ now, budgetMs: 0 });
    expect(cut).toMatchObject({ week, queued: 0, done: false });
    expect((await service<{ finished_at: Date | null }>("select finished_at from digest_runs where week = $1", [week])).rows[0].finished_at).toBeNull();

    const resumed = await resumeBulk(60_000);
    expect(resumed.digest).toBeGreaterThanOrEqual(2);
    await resumeBulk(60_000);
    for (const m of [a, b]) expect(await digestRows(m, week)).toHaveLength(1);
    expect((await service<{ finished_at: Date | null }>("select finished_at from digest_runs where week = $1", [week])).rows[0].finished_at).not.toBeNull();
  });

  it("a second digest 3 days after a finished one is refused; force sends; dry writes nothing", async () => {
    const now = nextSunday();
    const m = await member();
    await companyWithJob(now, m);
    expect((await sendWeeklyDigest({ now })).done).toBe(true);
    const later = new Date(now.getTime() + 3 * DAY);
    const laterWeek = jerusalemDate(later);
    await companyWithJob(later, m, "Second Job");

    const dry = await sendWeeklyDigest({ now: later, dry: true, force: true });
    expect(dry.queued).toBeGreaterThanOrEqual(1);
    expect((await service("select 1 from digest_runs where week = $1", [laterWeek])).rowCount).toBe(0);
    expect(await digestRows(m, laterWeek)).toEqual([]);

    expect(await sendWeeklyDigest({ now: later })).toMatchObject({ refused: "recent", queued: 0 });
    expect(await digestRows(m, laterWeek)).toEqual([]);
    const forced = await sendWeeklyDigest({ now: later, force: true });
    expect(forced.refused).toBeUndefined();
    expect(await digestRows(m, laterWeek)).toHaveLength(1);
  });
});

describe("broadcast (D3 broadcast part, D12)", () => {
  async function create(b: Partial<BroadcastInput>) {
    const admin = await makeMember({ role: "admin" });
    signIn(admin);
    return { admin, ...(await repo.createBroadcast({ title: "Community meetup", message: "Thursday in Haifa", audience: "all", link: null, email: true, whatsapp: false, ...b, nonce: randomUUID() }, admin)) };
  }
  const rowsFor = async (id: string, memberId: string) =>
    (await service<{ channel: string }>("select channel from message_log where batch = $1 and member_id = $2", [`broadcast:${id}`, memberId])).rows.map((r) => r.channel).sort();

  it("audience sector:<x> counts and reaches only that sector; news.email off gets in-app only; the in-app link is the broadcast link", async () => {
    const sector = `Sector ${randomUUID().slice(0, 6)}`;
    const [s1, s2] = [await member({ sector }), await member({ sector, prefs: { news: { email: false } } })];
    const outside = await member({ sector: "Other" });
    const { id, recipients, admin } = await create({ audience: `sector:${sector}`, link: "/app/events" });
    expect(recipients).toBe(2);
    const audit = (await service<{ actor: string; detail: Record<string, unknown> }>("select actor, detail from audit_log where action = 'broadcast.send' order by id desc limit 1")).rows[0];
    expect(audit).toMatchObject({ actor: admin, detail: { id, audience: `sector:${sector}`, recipients: 2, channels: ["inapp", "email"] } });

    expect(await enqueueBroadcast(id)).toEqual({ queued: 2, done: true });
    expect(await rowsFor(id, s1)).toEqual(["email"]);
    expect(await rowsFor(id, s2)).toEqual([]);
    expect(await inApp(s2, "broadcast")).toHaveLength(1);
    expect((await inApp(s1, "broadcast"))[0].link).toBe("/app/events");
    expect((await inApp(s1, "broadcast"))[0].body.en).toContain("Thursday in Haifa");
    expect(await inApp(outside, "broadcast")).toEqual([]);
    expect((await service<{ status: string; enqueued: number }>("select status, enqueued from broadcasts where id = $1", [id])).rows[0]).toEqual({ status: "enqueued", enqueued: 2 });
    expect(await enqueueBroadcast(id)).toEqual({ queued: 0, done: true });
  });

  it("email unticked writes in-app rows and no email rows; WhatsApp ticked adds simulated rows for opted-in phones", async () => {
    const sector = `Sector ${randomUUID().slice(0, 6)}`;
    const m = await member({ sector, prefs: { news: { whatsapp: true } } });
    await service("update profiles set phone = '+972500000321' where id = $1", [m]);
    const { id } = await create({ audience: `sector:${sector}`, email: false, whatsapp: true });
    await enqueueBroadcast(id);
    expect(await rowsFor(id, m)).toEqual(["whatsapp"]);
    expect(await inApp(m, "broadcast")).toHaveLength(1);
    expect((await inApp(m, "broadcast"))[0].link).toBe("/app");
  });

  it("enqueue in two budgets reaches each member exactly once; listBroadcasts progress matches message_log", async () => {
    const sector = `Sector ${randomUUID().slice(0, 6)}`;
    const ms = [await member({ sector }), await member({ sector }), await member({ sector })];
    const { id, admin } = await create({ audience: `sector:${sector}` });
    expect(await enqueueBroadcast(id, 15_000, { max: 1 })).toEqual({ queued: 1, done: false });
    expect((await service<{ status: string }>("select status from broadcasts where id = $1", [id])).rows[0].status).toBe("queued");
    expect(await enqueueBroadcast(id, 0)).toEqual({ queued: 0, done: false });
    expect(await enqueueBroadcast(id)).toEqual({ queued: 2, done: true });
    for (const m of ms) expect(await rowsFor(id, m)).toEqual(["email"]);
    await service("update message_log set status = 'sent', sent_at = now() where batch = $1 and member_id = $2", [`broadcast:${id}`, ms[0]]);
    await service("update message_log set status = 'failed' where batch = $1 and member_id = $2", [`broadcast:${id}`, ms[1]]);

    signIn(admin);
    const row = (await repo.listBroadcasts()).find((b) => b.id === id)!;
    expect(row).toMatchObject({
      title: "Community meetup", body: "Thursday in Haifa", audience: `sector:${sector}`, channels: ["inapp", "email"], recipients: 3,
      status: "enqueued", link: null, email: { pending: 1, sent: 1, simulated: 0, failed: 1 },
    });
    expect(row.created_by_name).toEqual(expect.any(String));
    const plain = await member();
    signIn(plain);
    expect(await repo.listBroadcasts()).toEqual([]);
  });

  it("resumeBulk enqueues a broadcast left queued; mentors audience; lastDigest for admins", async () => {
    const mentor = await member({ mentor: true });
    const { id, admin } = await create({ audience: "mentors" });
    expect(await enqueueBroadcast(id, 0)).toMatchObject({ done: false });
    const r = await resumeBulk(60_000);
    expect(r.broadcasts).toBeGreaterThanOrEqual(1);
    expect(await inApp(mentor, "broadcast")).toHaveLength(1);
    expect((await service<{ status: string }>("select status from broadcasts where id = $1", [id])).rows[0].status).toBe("enqueued");
    signIn(admin);
    expect(await repo.lastDigest()).toMatchObject({ week: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), members: expect.any(Number) });
  });
});
