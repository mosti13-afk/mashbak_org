import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

// PLAN D110 (Mostafa, 2 Dec 2026: "Rejection sent a day after"). Rejecting an application writes no message: it sets the
// time the notice is due, one day later. The reminders job sends it once that time has passed, with the reason as it is
// then. Reopening or approving the application first cancels it, and "don't notify" plans none.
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
import { sendDueRejections } from "@/server/notify/hooks";
import { makeMember, service } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const act = (p: Promise<unknown>) => p.then(() => null, (e: { url?: string }) => { if (!e?.url) throw e; return null; });
async function application() {
  const email = `d110-${randomUUID().slice(0, 8)}@mashbak.test`;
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

describe("a rejection is told one day after the decision (D110)", () => {
  it("rejecting writes no message and sets the notice a day ahead; the job sends it once, with the reason", async () => {
    const admin = await makeMember({ role: "admin" });
    h.viewer = { id: admin, role: "admin", status: "active" };
    const a = await application();
    await act(reviewApplication(form({ locale: "en", id: a.id, status: "rejected", reject_reason: "Fewer than four years of experience" })));
    const due = await dueAt(a.id);
    expect(due).not.toBeNull();
    expect(Math.abs(due!.getTime() - (Date.now() + DAY_MS))).toBeLessThan(60_000);
    expect(await messages(a.email)).toHaveLength(0);

    // Not due yet: the job leaves it
    await sendDueRejections(new Date());
    expect(await messages(a.email)).toHaveLength(0);
    // A day later it goes out, once
    const later = new Date(Date.now() + DAY_MS + 60_000);
    await sendDueRejections(later);
    await sendDueRejections(later);
    const sent = await messages(a.email);
    expect(sent.length).toBeGreaterThan(0);
    expect(new Set(sent.map((m) => m.body)).size).toBe(sent.length); // one row per channel, none twice
    expect(sent.some((m) => m.body.includes("Fewer than four years of experience"))).toBe(true);
  });

  it("reopening the application before the notice is due cancels it; \"don't notify\" plans none", async () => {
    const admin = await makeMember({ role: "admin" });
    h.viewer = { id: admin, role: "admin", status: "active" };
    const a = await application();
    await act(reviewApplication(form({ locale: "en", id: a.id, status: "rejected", reject_reason: "x" })));
    expect(await dueAt(a.id)).not.toBeNull();
    await act(reviewApplication(form({ locale: "en", id: a.id, status: "pending" })));
    expect(await dueAt(a.id)).toBeNull();
    await sendDueRejections(new Date(Date.now() + 2 * DAY_MS));
    expect(await messages(a.email)).toHaveLength(0);

    const quiet = await application();
    await act(reviewApplication(form({ locale: "en", id: quiet.id, status: "rejected", silent: "on" })));
    expect(await dueAt(quiet.id)).toBeNull();
    await sendDueRejections(new Date(Date.now() + 2 * DAY_MS));
    expect(await messages(quiet.email)).toHaveLength(0);
  });

  it("saving a rejected application again keeps the time already set", async () => {
    const admin = await makeMember({ role: "admin" });
    h.viewer = { id: admin, role: "admin", status: "active" };
    const a = await application();
    await act(reviewApplication(form({ locale: "en", id: a.id, status: "rejected", reject_reason: "first" })));
    const first = await dueAt(a.id);
    await act(reviewApplication(form({ locale: "en", id: a.id, status: "rejected", reject_reason: "second", silent: "on" })));
    expect((await dueAt(a.id))?.getTime()).toBe(first?.getTime());
  });
});
