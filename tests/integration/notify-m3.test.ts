import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
// Graph is mocked: never real mail (D17).
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { notifyMember } from "@/server/notify";
import {
  onConnectionRequested, onConnectionResponded, onEventRegistered, onReferralRequested, onReferralResponded, onWaitlistPromoted,
} from "@/server/notify/hooks";
import { makeMember, service } from "./helpers";

// Member notifications (CL-12 email part, spec story A3, docs/plans/M3.md decision 8): each hook writes one in-app row
// (kind = template key, three languages) and an email row in the recipient's language; preferences and master
// switches apply; one path only (no SQL triggers), so one action gives exactly one in-app row.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);

interface Note { kind: string; title: Record<string, string>; body: Record<string, string>; link: string | null }
const notes = async (member: string, kind?: string) =>
  (await service<Note & Record<string, unknown>>("select kind, title, body, link from notifications where member_id = $1 and ($2::text is null or kind = $2) order by created_at", [member, kind ?? null])).rows;
const emails = async (member: string, template?: string) =>
  (await service<{ template: string; locale: string; subject: string; body: string }>(
    "select template, locale, subject, body from message_log where member_id = $1 and channel = 'email' and ($2::text is null or template = $2) order by created_at",
    [member, template ?? null],
  )).rows;

async function member(o: { name: string; locale?: "ar" | "en" | "he"; prefs?: object; notifyEmail?: boolean }) {
  const id = await makeMember({ name: o.name });
  await service("update profiles set locale = $2, notify_prefs = $3::jsonb, notify_email = $4 where id = $1", [
    id, o.locale ?? "ar", JSON.stringify(o.prefs ?? {}), o.notifyEmail ?? true,
  ]);
  return id;
}
const MSG = "Hello, a short chat about your team?";

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(async () => {
  await service("delete from companies where slug like $1", ["nm3-%"]); // keeps the seed counts for later files (jobs cascade)
  await closePools();
});

describe("hooks write one in-app row and an email in the recipient's language", () => {
  it("connection_request and connection_accepted (one path: exactly one in-app row each)", async () => {
    const a = await member({ name: "Amal Sender", locale: "ar" });
    const b = await member({ name: "Basel Receiver", locale: "en" });
    signIn(a);
    expect(await repo.requestConnection(a, b, MSG)).toBe("ok");
    await onConnectionRequested(a, b, MSG);
    const [n] = await notes(b);
    expect(await notes(b)).toHaveLength(1);
    expect(n).toMatchObject({ kind: "connection_request", link: "/app/activity" }); // review 16 Nov 2026 (CON-02)
    expect(Object.keys(n.title).sort()).toEqual(["ar", "en", "he"]);
    expect(n.title.en).toBe("Chat request from Amal Sender"); // a chat, as in the app (CT-14, CON-01)
    const [m] = await emails(b, "connection_request");
    expect(m).toMatchObject({ locale: "en", subject: "Chat request from Amal Sender" });
    expect(m.body).toContain(MSG);

    const id = (await service<{ id: string }>("select id from connections where requester_id = $1 and recipient_id = $2", [a, b])).rows[0].id;
    signIn(b);
    expect(await repo.respondConnection(id, b, true)).toBe(true);
    await onConnectionResponded(id, true);
    expect((await notes(a)).map((x) => x.kind)).toEqual(["connection_accepted"]);
    expect((await notes(a))[0].link).toBe(`/app/members/${b}`);
    expect(await emails(a, "connection_accepted")).toMatchObject([{ locale: "ar" }]);
    await onConnectionResponded(id, false); // a decline (or a repeat call for a decline) sends nothing
    expect(await notes(a)).toHaveLength(1);
  });

  it("job_application to the insider and job_application_update with the status sentence and the note", async () => {
    const slug = `nm3-${randomUUID().slice(0, 6)}`;
    const company = (await service<{ id: string }>("insert into companies (slug, name) values ($1, 'Notify Co') returning id", [slug])).rows[0].id;
    const insider = await member({ name: "Ines Insider", locale: "he" });
    await service("update profiles set company_id = $2, open_to_referrals = true where id = $1", [insider, company]);
    const job = (await service<{ id: string }>("insert into jobs (title, company, company_id, source) values ('Data Lead', 'Notify Co', $1, 'careers') returning id", [company])).rows[0].id;
    const req = await member({ name: "Rami Requester", locale: "en" });
    signIn(req);
    expect((await repo.requestReferral({ jobId: job, viewerId: req, insiderId: insider, message: "Please refer me, thank you.", cv: { kind: "none" } })).result).toBe("ok");
    const rid = (await service<{ id: string }>("select id from referral_requests where job_id = $1 and requester_id = $2", [job, req])).rows[0].id;
    await onReferralRequested(rid);
    expect(await notes(insider)).toHaveLength(1);
    expect((await notes(insider))[0]).toMatchObject({ kind: "job_application", link: "/app/activity" }); // CON-02
    const [m] = await emails(insider, "job_application");
    expect(m.locale).toBe("he");
    expect(m.body).toContain("Data Lead · Notify Co"); // the job is in the body; the subject stays short (MSG-11)
    expect(m.subject).toContain("Rami Requester");

    signIn(insider);
    expect(await repo.respondReferral(rid, insider, true, "Sent to the hiring manager")).toBe(true);
    await onReferralResponded(rid);
    expect(await notes(req)).toHaveLength(1);
    const [u] = await notes(req);
    expect(u).toMatchObject({ kind: "job_application_update", link: `/app/jobs/${job}` });
    // The status sentence, then the insider's note (quote marks per language since the 16 Nov review)
    expect(u.body.en).toContain("They agreed to refer you and will be in touch soon.");
    expect(u.body.en).toContain("Sent to the hiring manager");
    expect(u.body.en).toContain("Data Lead · Notify Co");
    const [e] = await emails(req, "job_application_update");
    expect(e.locale).toBe("en");
  });

  it("event_registered, event_waitlisted, and one event_promoted row for one promoting cancel", async () => {
    const ev = (await service<{ id: string }>(
      `insert into events (title, location, starts_at, ends_at, capacity) values ('{"ar":"لقاء","en":"Meetup","he":"מפגש"}', '{"ar":"حيفا","en":"Haifa","he":"חיפה"}',
       '2030-03-14T16:00:00Z', '2030-03-14T18:00:00Z', 1) returning id`,
    )).rows[0].id;
    const a = await member({ name: "Event A", locale: "en" });
    const b = await member({ name: "Event B", locale: "he" });
    signIn(a);
    expect((await repo.registerForEvent(ev, a)).result).toBe("registered");
    await onEventRegistered(ev, a, "registered");
    signIn(b);
    expect((await repo.registerForEvent(ev, b)).result).toBe("waitlist");
    await onEventRegistered(ev, b, "waitlist");
    const [r] = await emails(a, "event_registered");
    expect(r.subject).toBe("Your seat is booked: Meetup");
    // Asia/Jerusalem (UTC+2 in March 2030 before the DST switch). With the year: the event is in another year than
    // today's (D96, B3)
    expect(r.body).toContain("When: Thursday, 14 March 2030 at 18:00");
    expect(r.body).toContain("Where: Haifa");
    expect((await notes(b)).map((x) => x.kind)).toEqual(["event_waitlisted"]);

    signIn(a);
    const res = await repo.cancelRegistration(ev, a);
    expect(res).toEqual({ result: "cancelled", promoted: [b] });
    await onWaitlistPromoted(ev, res.promoted);
    expect((await notes(b, "event_promoted"))).toHaveLength(1);
    expect((await notes(b)).map((x) => x.kind)).toEqual(["event_waitlisted", "event_promoted"]);
    expect((await emails(b, "event_promoted"))[0].locale).toBe("he");
  });
});

describe("preferences and channels", () => {
  it("events.email = false: no email row for event_registered, the in-app row still", async () => {
    const ev = (await service<{ id: string }>("insert into events (title, starts_at, ends_at) values ('{\"en\":\"Prefs\"}', now() + interval '5 days', now() + interval '5 days 1 hour') returning id")).rows[0].id;
    const m = await member({ name: "No Event Mail", prefs: { events: { email: false } } });
    await onEventRegistered(ev, m, "registered");
    expect((await notes(m)).map((x) => x.kind)).toEqual(["event_registered"]);
    expect(await emails(m)).toEqual([]);
  });

  it("notify_email = false silences every category; account templates ignore category prefs", async () => {
    const off = await member({ name: "Master Off", notifyEmail: false });
    const a = await member({ name: "Requester" });
    await onConnectionRequested(a, off, MSG);
    await notifyMember("application_approved", off);
    expect(await emails(off)).toEqual([]);
    expect((await notes(off)).map((x) => x.kind)).toEqual(["connection_request", "application_approved"]);
    const noCats = await member({
      name: "No Categories",
      prefs: Object.fromEntries(["requests", "updates", "events", "digest", "news"].map((c) => [c, { email: false, whatsapp: false, sms: false }])),
    });
    await onConnectionRequested(a, noCats, MSG);
    await notifyMember("application_approved", noCats);
    expect((await emails(noCats)).map((e) => e.template)).toEqual(["application_approved"]);
  });

  it("hooks with unknown ids resolve without throwing and write nothing", async () => {
    const before = (await service<{ n: number }>("select count(*)::int as n from notifications")).rows[0].n;
    const ghost = randomUUID();
    await expect(onConnectionRequested(ghost, ghost, MSG)).resolves.toBeUndefined();
    await expect(onConnectionResponded(ghost, true)).resolves.toBeUndefined();
    await expect(onReferralRequested(ghost)).resolves.toBeUndefined();
    await expect(onReferralResponded("not-a-uuid")).resolves.toBeUndefined();
    await expect(onEventRegistered(ghost, ghost, "registered")).resolves.toBeUndefined();
    await expect(onWaitlistPromoted(ghost, [ghost])).resolves.toBeUndefined();
    expect((await service<{ n: number }>("select count(*)::int as n from notifications")).rows[0].n).toBe(before);
  });

  it("no SQL notification triggers remain (decision 8)", async () => {
    const t = await service("select tgname from pg_trigger where tgname in ('connections_notify', 'referrals_notify', 'ask_reply_notify')");
    expect(t.rows).toEqual([]);
  });
});
