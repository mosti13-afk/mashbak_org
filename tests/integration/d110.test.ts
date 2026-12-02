import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

// PLAN D110 (Mostafa, 2 Dec 2026: "Rejection sent a day after"). Rejecting an application writes no message: it sets the
// time the notice is due, 10:00 the next day in Israel (Sunday when that is a Friday or a Saturday). The reminders job
// sends it once that time has passed, with the reason as it is then. Reopening or approving the application first
// cancels it, "don't notify" plans none or cancels the one planned, and someone who applied again or became a member
// since is not told about the older application.
const h = vi.hoisted(() => ({ viewer: null as null | { id: string; role: string; status: string } }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  getViewer: vi.fn(async () => h.viewer),
  requireMember: vi.fn(async () => h.viewer),
  requireAdmin: vi.fn(async () => h.viewer),
}));

import { reviewApplication } from "@/server/actions/apply";
import { closePools } from "@/server/db";
import { rejectionNoticeSent, sendDueRejections } from "@/server/notify/hooks";
import { makeMember, service } from "./helpers";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const act = (p: Promise<unknown>) => p.then(() => null, (e: { url?: string }) => { if (!e?.url) throw e; return null; });
async function application(email = `d110-${randomUUID().slice(0, 8)}@mashbak.test`) {
  const id = (await service<{ id: string }>(
    `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed)
     values ('Rejected Later', $1, '+972500000964', 'Engineer', 3, '', true) returning id`,
    [email],
  )).rows[0].id;
  return { id, email };
}
const dueAt = async (id: string) => (await service<{ t: Date | null }>("select reject_notify_at as t from applications where id = $1", [id])).rows[0].t;
const messages = async (email: string) =>
  (await service<{ body: string }>("select coalesce(body, '') as body from message_log where template = 'application_rejected' and lower(recipient) = lower($1)", [email])).rows;

afterAll(async () => {
  await closePools();
});

const asAdmin = async () => {
  const admin = await makeMember({ role: "admin" });
  h.viewer = { id: admin, role: "admin", status: "active" };
};
const reject = (id: string, extra: Record<string, string> = {}) => act(reviewApplication(form({ locale: "en", id, status: "rejected", reject_reason: "Fewer than four years of experience", ...extra })));
const after = (t: Date | null) => new Date(t!.getTime() + 60_000);

describe("a rejection is told the next working morning (D110)", () => {
  it("rejecting writes no message and sets the notice for 10:00 the next day in Israel, never a Friday or a Saturday", async () => {
    await asAdmin();
    const a = await application();
    await reject(a.id);
    const [t] = (await service<{ h: number; dow: number; ahead: boolean; soon: boolean; tomorrow: boolean }>(
      `select extract(hour from l)::int as h, extract(dow from l)::int as dow, reject_notify_at > now() as ahead,
              reject_notify_at < now() + interval '4 days' as soon, l::date > (now() at time zone 'Asia/Jerusalem')::date as tomorrow
         from (select reject_notify_at, reject_notify_at at time zone 'Asia/Jerusalem' as l from applications where id = $1) x`,
      [a.id],
    )).rows;
    expect(t).toMatchObject({ h: 10, ahead: true, soon: true, tomorrow: true });
    expect([5, 6]).not.toContain(t.dow);
    expect(await messages(a.email)).toHaveLength(0);
  });

  it("the job leaves it until it is due, then sends it once, with the reason", async () => {
    await asAdmin();
    const a = await application();
    await reject(a.id);
    const due = await dueAt(a.id);
    await sendDueRejections(new Date());
    expect(await messages(a.email)).toHaveLength(0);
    expect(await rejectionNoticeSent(a.id)).toBe(false);
    await sendDueRejections(after(due));
    await sendDueRejections(after(due));
    const sent = await messages(a.email);
    expect(sent.length).toBeGreaterThan(0);
    expect(new Set(sent.map((m) => m.body)).size).toBe(sent.length); // one row per channel, none twice
    expect(sent.some((m) => m.body.includes("Fewer than four years of experience"))).toBe(true);
    expect(await rejectionNoticeSent(a.id)).toBe(true);
  });

  it("reopening or approving the application before the notice is due cancels it", async () => {
    await asAdmin();
    for (const status of ["pending", "approved"]) {
      const a = await application();
      await reject(a.id);
      const due = await dueAt(a.id);
      expect(due).not.toBeNull();
      await act(reviewApplication(form({ locale: "en", id: a.id, status, silent: "on" })));
      expect(await dueAt(a.id), status).toBeNull();
      await sendDueRejections(after(due));
      expect(await messages(a.email), status).toHaveLength(0);
    }
  });

  it("\"don't notify\" plans no notice, and on an application already rejected it cancels the one planned", async () => {
    await asAdmin();
    const quiet = await application();
    await reject(quiet.id, { silent: "on" });
    expect(await dueAt(quiet.id)).toBeNull();

    const a = await application();
    await reject(a.id);
    const due = await dueAt(a.id);
    // Saved again without the box: the time already set stays
    await reject(a.id, { reject_reason: "second" });
    expect((await dueAt(a.id))?.getTime()).toBe(due?.getTime());
    // The admin forgot the box, ticks it and rejects again: the dialog says nothing is sent, so nothing is
    await reject(a.id, { silent: "on" });
    expect(await dueAt(a.id)).toBeNull();
    await sendDueRejections(after(due));
    expect(await messages(a.email)).toHaveLength(0);
  });

  it("someone who applied again, or became a member, is not told about the older application", async () => {
    await asAdmin();
    // Applied again the same day: the new application is the one that counts
    const a = await application();
    await reject(a.id);
    const due = await dueAt(a.id);
    await application(a.email);
    await sendDueRejections(after(due));
    expect(await messages(a.email)).toHaveLength(0);

    // Became a member (the second application was approved and the person signed in)
    const b = await application();
    await reject(b.id);
    const dueB = await dueAt(b.id);
    await makeMember({ email: b.email });
    await sendDueRejections(after(dueB));
    expect(await messages(b.email)).toHaveLength(0);
  });
});
