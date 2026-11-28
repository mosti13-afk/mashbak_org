import { expect, test } from "@playwright/test";
import admin from "../../src/i18n/messages/admin.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D84: the attendance tab of an admin event. The counts (registered, confirmed, no answer, declined, waitlist,
// came), sending one WhatsApp step to who has not answered (simulated in tests), and turning the automatic flow on.
const AT = admin.ar.events.attendance;

test.beforeEach(clearRateLimits);

test("an admin sees who confirmed, asks the rest to confirm and turns on automatic sending", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
  const me = e2eEmail("d84", info, tag);
  await createMember(me, { role: "admin" });
  const [{ id }] = await sql<{ id: string }>(
    `insert into events (title, description, location, starts_at, ends_at, status, capacity)
     values ($1::jsonb, '{}'::jsonb, '{"ar":"حيفا"}'::jsonb, now() + interval '5 days', now() + interval '5 days 2 hours', 'published', 20) returning id`,
    [JSON.stringify({ ar: `فعالية D84 ${tag}`, en: "D84", he: "D84" })],
  );
  const people = [];
  for (let i = 0; i < 3; i++) {
    const email = e2eEmail("d84", info, `${tag}m${i}`);
    const member = await createMember(email, { phone: `+9725${String(Date.now() + i).slice(-8)}` });
    people.push(member);
  }
  await sql(`insert into registrations (event_id, member_id, status, rsvp) values ($1, $2, 'registered', 'confirmed'), ($1, $3, 'registered', null), ($1, $4, 'waitlist', null)`,
    [id, ...people]);
  try {
    const page = await signInAs(browser, me);
    await page.goto(`/ar/admin/events/${id}?tab=attendance`);
    const box = page.getByTestId("attendance");
    await expect(box.getByTestId("count-registered")).toContainText("2");
    await expect(box.getByTestId("count-confirmed")).toContainText("1");
    await expect(box.getByTestId("count-noAnswer")).toContainText("1");
    await expect(box.getByTestId("count-waitlist")).toContainText("1");
    const confirm = box.getByTestId("step-confirm");
    await expect(confirm).toContainText(AT.willGet.replace("{n}", "1"));
    await expectNoOverflow(page, [390, 1440]);
    await confirm.getByRole("button", { name: AT.send }).click();
    // ADM-13 (16 Nov 2026): the send asks first, with the number of people
    await page.getByRole("dialog").getByRole("button", { name: AT.send }).click();
    await expect(page.getByRole("status").filter({ hasText: AT.queued.split("{n}")[0].trim() })).toBeVisible();
    const sent = await sql<{ n: number }>("select count(*)::int as n from message_log where batch = $1", [`event:${id}:confirm`]);
    expect(sent[0].n).toBe(1);
    await expect(page.getByTestId("step-confirm")).toContainText(AT.willGet.replace("{n}", "0"));

    await page.getByTestId("auto-flow").getByRole("button", { name: AT.autoStart }).click();
    await expect(page.getByTestId("auto-flow")).toContainText(AT.autoOn);
    const [{ auto_flow }] = await sql<{ auto_flow: boolean }>("select auto_flow from events where id = $1", [id]);
    expect(auto_flow).toBe(true);

    // The registrations list shows the answer
    await page.goto(`/ar/admin/events/${id}?tab=registrations`);
    await expect(page.getByTestId("rsvp").first()).toHaveText(AT.rsvp.confirmed);
    await page.context().close();
  } finally {
    await sql("delete from events where id = $1", [id]);
  }
});
