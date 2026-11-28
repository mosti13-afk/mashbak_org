import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { jerusalemDate, sendWeeklyDigest } from "@/server/notify/bulk";
import { as, cleanupSince, dbNow, makeMember, service } from "./helpers";

// PLAN D93 (Mostafa, 22 Nov 2026): the summary email every two weeks and in sections; areas of expertise on the
// profile; referrals and the phone after an accepted chat are on for every member.
const viewer = vi.mocked(getViewer);
const DAY = 864e5;
let n = 0;
/** 09:00 Asia/Jerusalem on a fresh Sunday in 2032, four weeks apart (bulk.test.ts uses 2030) */
const sunday = () => new Date(Date.UTC(2032, 0, 4 + 28 * n++, 7));
const ago = (now: Date, days: number) => new Date(now.getTime() - days * DAY);

async function follower(now: Date, title = "Platform Engineer") {
  const id = await makeMember();
  await service("update profiles set locale = 'en', notify_prefs = '{}'::jsonb, notify_email = true where id = $1", [id]);
  const slug = `d93-${randomUUID().slice(0, 8)}`;
  const companyId = (await service<{ id: string }>("insert into companies (slug, name) values ($1, $2) returning id", [slug, `D93 ${slug.slice(4)}`])).rows[0].id;
  await service("insert into company_follows (member_id, company_id) values ($1, $2)", [id, companyId]);
  await service("insert into jobs (title, company, company_id, source, created_at, expires_at) values ($1, $2, $3, 'member', $4, $5)",
    [title, `D93 ${slug.slice(4)}`, companyId, ago(now, 1), new Date(now.getTime() + 60 * DAY)]);
  return id;
}
const mail = async (memberId: string, week: string) =>
  (await service<{ body: string; html: string; subject: string }>("select body, html, subject from message_log where member_id = $1 and batch = $2 and channel = 'email'", [memberId, `digest:${week}`])).rows;

let started: Date;
beforeAll(async () => { started = await dbNow(); });
beforeEach(() => {
  viewer.mockReset();
  viewer.mockResolvedValue(null);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(async () => {
  await cleanupSince(started);
  await service("delete from digest_runs where week >= '2032-01-01'");
  await service("delete from events where title->>'en' like 'D93 %'");
  await service("delete from companies where slug like 'd93-%'");
  await closePools();
});

describe("the summary email every two weeks (D93)", () => {
  it("a run one week after a finished one is refused; two weeks after, it goes out, with the jobs of both weeks", async () => {
    const now = sunday();
    const m = await follower(now);
    expect((await sendWeeklyDigest({ now })).done).toBe(true);
    expect(await mail(m, jerusalemDate(now))).toHaveLength(1);

    const week1 = new Date(now.getTime() + 7 * DAY);
    expect(await sendWeeklyDigest({ now: week1 })).toMatchObject({ refused: "recent", queued: 0 });
    expect(await mail(m, jerusalemDate(week1))).toEqual([]);

    const week2 = new Date(now.getTime() + 14 * DAY);
    // a job posted 10 days before the second email: outside a week, inside the two weeks it covers
    const co = (await service<{ company_id: string; company: string }>("select j.company_id, j.company from company_follows f join jobs j on j.company_id = f.company_id where f.member_id = $1", [m])).rows[0];
    await service("insert into jobs (title, company, company_id, source, created_at, expires_at) values ('Ten Days Old Role', $1, $2, 'member', $3, $4)", [co.company, co.company_id, ago(week2, 10), new Date(week2.getTime() + 60 * DAY)]);
    const second = await sendWeeklyDigest({ now: week2 });
    expect(second.refused).toBeUndefined();
    const [row] = await mail(m, jerusalemDate(week2));
    expect(row.body).toContain("Ten Days Old Role");
    expect(row.subject).toMatch(/new for you on Mashbak$/);
  });

  it("the event is a reminder for a registered member and an invitation with its picture for the others; jobs link to their pages", async () => {
    const now = sunday();
    const week = jerusalemDate(now);
    const [reg, other] = [await follower(now, "Registered Role"), await follower(now, "Other Role")];
    // The first coming event of the whole (shared) test database, so it is the one both emails show
    const id = randomUUID();
    await service(
      `insert into events (id, title, description, location, cover_url, starts_at, ends_at, status)
       values ($1, '{"en":"D93 Finance evening"}', '{"en":"An evening for finance people. Short talks and chats."}', '{"en":"Haifa"}', $2, $3, $4, 'published')`,
      [id, `/api/media/event/${id}/cover.jpg`, new Date(now.getTime() + 60_000), new Date(now.getTime() + 3 * 3600_000)]);
    await service("insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [id, reg]);

    await sendWeeklyDigest({ now });
    const [mine] = await mail(reg, week);
    expect(mine.body).toContain("Reminder: your next event, D93 Finance evening");
    expect(mine.html).toContain("Reminder: your next event");
    expect(mine.html).toContain("Your seat is saved.");
    expect(mine.html).not.toContain("event-og");
    const [invite] = await mail(other, week);
    expect(invite.body).toContain("Next event: D93 Finance evening");
    expect(invite.html).toContain("Upcoming event");
    expect(invite.html).toContain(`/api/media/event-og/${id}.jpg`);
    expect(invite.html).toContain("An evening for finance people.");
    expect(invite.html).toContain("Details and registration");
    // every section link carries the email's click counter and leads to its own page
    const job = (await service<{ id: string }>("select id from jobs where title = 'Other Role' order by created_at desc limit 1")).rows[0].id;
    expect(invite.html).toContain(encodeURIComponent(`/en/app/jobs/${job}`));
    expect(invite.html).toContain(encodeURIComponent(`/en/app/events/${id}`));
    expect(invite.html).toContain("More opportunities on Mashbak");
    expect(invite.html).toContain("/brand/email/jobs.png");
  });
});

describe("areas of expertise and contact for everyone (D93, migration 0040)", () => {
  it("a new member is open to referral requests and shares the phone after an accepted chat, with no question asked", async () => {
    const id = await makeMember();
    const r = (await service<{ open_to_referrals: boolean; show_phone_to_connections: boolean; open_to_chats: boolean; expertise: string[] }>(
      "select open_to_referrals, show_phone_to_connections, open_to_chats, expertise from profiles where id = $1", [id])).rows[0];
    expect(r).toEqual({ open_to_referrals: true, show_phone_to_connections: true, open_to_chats: true, expertise: [] });
  });

  it("members read each other's expertise, and the directory finds a member by it but no longer by a private interest", async () => {
    const tag = randomUUID().slice(0, 8);
    const [me, bashar] = [await makeMember(), await makeMember()];
    await service("update profiles set expertise = $2, interests = $3 where id = $1", [bashar, [`Renewable energy ${tag}`], [`Hidden interest ${tag}`]]);
    const seen = (await as<{ expertise: string[] }>(me, "select expertise from member_profiles where id = $1", [bashar])).rows[0];
    expect(seen.expertise).toEqual([`Renewable energy ${tag}`]);
    viewer.mockResolvedValue({ id: me } as Profile);
    expect((await repo.listMembers({ viewerId: me, q: `renewable energy ${tag}` })).map((m) => m.id)).toEqual([bashar]);
    expect(await repo.listMembers({ viewerId: me, q: `Hidden interest ${tag}` })).toEqual([]);
    const full = await repo.getMember(bashar, me);
    expect(full?.expertise).toEqual([`Renewable energy ${tag}`]);
  });
});
