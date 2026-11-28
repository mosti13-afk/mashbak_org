import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import dict from "../../src/i18n/messages/app-dictionary.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Admin events (D4 events part, CL-11, docs/plans/M3.md task A3.5): create a published event in three languages with
// capacity 2 and the 2 h reminder, see it on the public and member lists, raise the capacity (the waitlist is promoted),
// registrations and CSV, check-in by manual code; drafts stay invisible to members. Data is unique per project and run.
const T = dict.ar;
const A = adminJson.ar;
const tag = () => `${test.info().project.name}-${Date.now()}`;

async function demoAdmin(page: Page) {
  await clearRateLimits();
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
}

/** YYYY-MM-DDTHH:mm, `days` from today (datetime-local value). */
const local = (days: number, hm: string) => `${new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)}T${hm}`;

async function axe(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test.describe("admin events", () => {
  test("create, list, edit capacity, registrations, CSV and manual check-in (D4, CL-11)", async ({ page, browser }, info) => {
    // One long flow (create, edit, CSV, check-in, axe on 4 pages on desktop, overflow on 4 pages): 8 s on mobile, 20 to 32 s on
    // desktop and WebKit, so the 30 s default is too tight for the test itself (not the app).
    test.setTimeout(90_000);
    const mark = tag();
    const title = `فعالية ${mark}`;
    await demoAdmin(page);
    await page.goto("/ar/admin/events/new");
    // One language (12 Nov 2026): one field each for the name and the place, no link field for the photo
    await expect(page.locator('input[name="title_ar"], input[name="title_en"], input[name="title_he"]')).toHaveCount(0);
    await expect(page.locator('input[name="cover_url"][type="text"]')).toHaveCount(0);
    await page.locator('input[name="title"]').fill(title);
    await page.locator('input[name="location"]').fill("حيفا");
    await page.getByTestId("new-cover-input").setInputFiles("tests/fixtures/uploads/photo.jpg");
    await expect(page.getByTestId("new-event-photo").locator("img")).toBeVisible();
    await page.locator('input[name="starts_at"]').fill(local(20, "18:30"));
    await page.locator('input[name="ends_at"]').fill(local(20, "20:30"));
    await page.locator('input[name="capacity"]').fill("2");
    await page.locator('input[name="send_2h_reminder"]').check();
    // ADM-07 (16 Nov 2026): a new event starts as a draft; publishing is a choice
    await expect(page.locator('select[name="status"]')).toHaveValue("draft");
    await page.locator('select[name="status"]').selectOption("published");
    await page.getByRole("button", { name: T.common.save, exact: true }).click();
    await expect(page).toHaveURL(/\/ar\/admin\/events\/[0-9a-f-]{36}\?tab=details&saved=1$/);
    const id = page.url().match(/events\/([0-9a-f-]{36})/)![1];
    const [row] = await sql<{ capacity: number; send_2h_reminder: boolean; send_24h_reminder: boolean; title: Record<string, string>; status: string }>(
      "select capacity, send_2h_reminder, send_24h_reminder, title, status from events where id = $1", [id]);
    expect(row).toMatchObject({ capacity: 2, send_2h_reminder: true, send_24h_reminder: true, status: "published" });
    expect(row.title).toEqual({ ar: title, en: title, he: title }); // every language shows what the admin wrote
    // the photo chosen on the form was stored as the event's cover
    expect((await sql<{ cover_url: string | null }>("select cover_url from events where id = $1", [id]))[0].cover_url).toMatch(new RegExp(`^/api/media/event/${id}/[0-9a-f-]{36}\\.webp$`));

    await page.goto("/ar/events");
    await expect(page.locator("main")).toContainText(title);

    // Two registrations and one waitlisted member (SQL), then the capacity goes to 3: the waitlisted member is promoted
    const [a, b, w] = await Promise.all(["a", "b", "w"].map((s) => createMember(e2eEmail("adminev", info, s))));
    await sql("delete from registrations where event_id = $1", [id]);
    await sql(`insert into registrations (event_id, member_id, status, created_at) values
      ($1, $2, 'registered', now() - interval '3 minutes'), ($1, $3, 'registered', now() - interval '2 minutes'), ($1, $4, 'waitlist', now() - interval '1 minute')`,
    [id, a, b, w]);

    const member = await signInAs(browser, e2eEmail("adminev", info, "a"));
    await member.goto("/ar/app/events");
    await expect(member.locator("main")).toContainText(title);

    await page.goto(`/ar/admin/events/${id}?tab=details`);
    await page.locator('input[name="capacity"]').fill("3");
    await page.getByRole("button", { name: T.common.save, exact: true }).click();
    await expect(page).toHaveURL(/saved=1&promoted=1$/);
    expect((await sql<{ status: string }>("select status from registrations where event_id = $1 and member_id = $2", [id, w]))[0].status).toBe("registered");
    expect((await sql<{ capacity: number }>("select capacity from events where id = $1", [id]))[0].capacity).toBe(3);

    await page.goto(`/ar/admin/events/${id}?tab=registrations`);
    const names = page.locator("main table");
    for (const s of ["a", "b", "w"]) await expect(names).toContainText(e2eEmail("adminev", info, s));
    const csvLink = page.getByRole("link", { name: A.events.csv });
    await expect(csvLink).toHaveAttribute("href", `/ar/admin/events/${id}/csv`);
    const csv = await page.request.get(`/ar/admin/events/${id}/csv`);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    const body = await csv.body();
    expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(body.toString("utf8")).toContain(e2eEmail("adminev", info, "w"));

    // Check-in by manual code (decision 6), case-insensitive with spaces
    const [{ checkin_code: code }] = await sql<{ checkin_code: string }>("select checkin_code from registrations where event_id = $1 and member_id = $2", [id, a]);
    await page.goto(`/ar/admin/events/${id}?tab=checkin`);
    await page.locator('input[name="code"]').fill(`${code.slice(0, 8).toUpperCase()} ${code.slice(8)}`);
    await page.getByRole("button", { name: T.admin.checkin, exact: true }).click();
    await expect(page).toHaveURL(/tab=checkin&result=ok&code=/);
    await expect(page.locator("main")).toContainText(`${T.admin.checkinOk}: ${e2eEmail("adminev", info, "a").split("@")[0]}`);
    // R27: a crafted confirmation URL shows nothing (the name and state are read from the ticket, not the URL)
    await page.goto(`/ar/admin/events/${id}?tab=checkin&result=ok&name=Spoofed`);
    await expect(page.locator("main")).not.toContainText(T.admin.checkinOk);
    await expect(page.locator("main")).not.toContainText("Spoofed");
    expect((await sql<{ checked_in_at: string | null }>("select checked_in_at from registrations where event_id = $1 and member_id = $2", [id, a]))[0].checked_in_at).not.toBeNull();

    // The ticket QR link opens the tab with a preview; a second scan reports "already"
    await page.goto(`/ar/admin/events/${id}?tab=checkin&code=${code}`);
    await expect(page.getByTestId("checkin-preview")).toContainText(e2eEmail("adminev", info, "a").split("@")[0]);
    await page.getByTestId("checkin-preview").getByRole("button", { name: T.admin.checkin }).click();
    await expect(page).toHaveURL(/result=dup/);

    if (info.project.name === "desktop") {
      for (const p of [`/ar/admin/events`, `/ar/admin/events/${id}?tab=registrations`, `/ar/admin/events/${id}?tab=checkin`, `/ar/admin/events/${id}?tab=details`]) {
        await page.goto(p);
        await axe(page, p);
      }
    }
    for (const p of [`/ar/admin/events`, `/ar/admin/events/new`, `/ar/admin/events/${id}?tab=registrations`, `/ar/admin/events/${id}?tab=details`]) {
      await page.goto(p);
      await expectNoOverflow(page, [390, 1440]);
    }
    await member.context().close();
  });

  test("draft events stay invisible to members and the public (D4)", async ({ browser }, info) => {
    const title = `مسودة ${tag()}`;
    await sql(`insert into events (title, starts_at, ends_at, status) values ($1, now() + interval '10 days', now() + interval '10 days 2 hours', 'draft')`,
      [JSON.stringify({ ar: title, en: title, he: title })]);
    await createMember(e2eEmail("adminev", info, "d"));
    const member = await signInAs(browser, e2eEmail("adminev", info, "d"));
    await member.goto("/ar/app/events");
    await expect(member.locator("main")).not.toContainText(title);
    await member.goto("/ar/events");
    await expect(member.locator("main")).not.toContainText(title);
    await member.context().close();
  });
});
