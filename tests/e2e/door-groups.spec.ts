import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import dict from "../../src/i18n/messages/app-dictionary.json";
import guidance from "../../src/i18n/messages/guidance.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Mostafa, 13 Nov 2026 (migration 0012): door helpers check tickets in for one event, an admin marks a member as
// attended by name, a closed group is hidden from members who are not in it, and opening a notification marks that
// one as read. Data is unique per project and run.
const T = dict.ar;
const D = guidance.ar.next.door;
const G = guidance.ar.next.groups;

async function demoAdmin(page: Page) {
  await clearRateLimits();
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
}
async function axe(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test.describe.serial("door helpers and check-in by name", () => {
  let ev: string, helperEmail: string, aEmail: string, a: string, b: string, c: string, codeA: string;
  let admin: Page, ph: Page, pa: Page;

  test.beforeAll(async ({}, info) => {
    const mark = `${info.project.name}-${Date.now()}`;
    helperEmail = e2eEmail("door", info, "helper");
    aEmail = e2eEmail("door", info, "a");
    await createMember(helperEmail, { full_name_ar: `مساعدة الباب ${info.project.name}` });
    a = await createMember(aEmail, { full_name_ar: `رنا الباب ${info.project.name}` });
    b = await createMember(e2eEmail("door", info, "b"), { full_name_ar: `سامي الباب ${info.project.name}` });
    c = await createMember(e2eEmail("door", info, "c"), { full_name_ar: `لينا الباب ${info.project.name}` });
    [{ id: ev }] = await sql<{ id: string }>(
      `insert into events (title, location, starts_at, ends_at, status) values ($1::jsonb, '{"ar":"حيفا"}', now() + interval '1 hour', now() + interval '3 hours', 'published') returning id`,
      [JSON.stringify({ ar: `فعالية الباب ${mark}` })]);
    await sql("delete from registrations where member_id = any($1::uuid[])", [[a, b, c]]);
    const regs = await sql<{ member_id: string; checkin_code: string }>(
      "insert into registrations (event_id, member_id, status) select $1, m, 'registered' from unnest($2::uuid[]) m returning member_id, checkin_code", [ev, [a, b, c]]);
    codeA = regs.find((r) => r.member_id === a)!.checkin_code;
  });
  test.afterAll(async () => {
    for (const p of [admin, ph, pa]) await p?.context().close();
    await sql("delete from events where id = $1", [ev]);
  });

  test("an admin names a door helper for the event", async ({ browser }) => {
    admin = await (await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: test.info().project.use.viewport })).newPage();
    await demoAdmin(admin);
    await admin.goto(`/ar/admin/events/${ev}?tab=checkin`);
    const card = admin.getByTestId("door-helpers");
    await expect(card).toContainText(D.helpersNone);
    await card.locator('input[name="email"]').fill("nobody-here@mashbak.test");
    await card.getByTestId("helper-add").locator("button").click();
    await expect(admin.getByTestId("door-helpers")).toContainText(G.notFound);
    await admin.getByTestId("door-helpers").locator('input[name="email"]').fill(helperEmail);
    await admin.getByTestId("door-helpers").getByTestId("helper-add").locator("button").click();
    await expect(admin.getByTestId("door-helpers")).toContainText(helperEmail);
    await expectNoOverflow(admin, [390, 1440]);
  });

  test("the helper opens the door page from the event, scans a ticket and ticks a name; names only", async ({ browser }, info) => {
    ph = await signInAs(browser, helperEmail);
    await ph.goto(`/ar/app/events/${ev}`);
    await ph.getByTestId("door-link").click();
    await expect(ph).toHaveURL(new RegExp(`/ar/app/events/${ev}/door$`));
    await expect(ph.getByTestId("door-list").locator("li")).toHaveCount(3);
    await expect(ph.getByTestId("door-count")).toContainText("0 / 3");
    expect(await ph.content()).not.toContain(aEmail);
    await axe(ph, "door page");
    await expectNoOverflow(ph, [360, 390, 1440]);

    // the link in the ticket QR: a card with the name, confirmed with one tap
    await ph.goto(`/ar/app/events/${ev}/door?code=${codeA}`);
    await expect(ph.getByTestId("door-preview")).toContainText(`رنا الباب ${info.project.name}`);
    await ph.getByTestId("door-preview").locator("button").click();
    await expect(ph.getByTestId("door").getByRole("status")).toContainText(T.admin.checkinOk);
    await expect(ph.getByTestId("door-count")).toContainText("1 / 3");
    // the same ticket again
    await ph.goto(`/ar/app/events/${ev}/door?code=${codeA}`);
    await expect(ph.getByTestId("door-preview").locator("button")).toHaveCount(0);

    // by name
    await ph.getByTestId("door-list").locator("li", { hasText: `سامي الباب ${info.project.name}` }).locator("button").click();
    await expect(ph.getByTestId("door-count")).toContainText("2 / 3");
    // a code that is no ticket
    await ph.getByTestId("door-code").locator('input[name="code"]').fill("0000 0000 0000 0000");
    await ph.getByTestId("door-code").locator("button").click();
    await expect(ph.getByTestId("door").getByRole("alert")).toContainText(T.admin.checkinBad);
    expect((await sql("select 1 from registrations where event_id = $1 and status = 'attended'", [ev])).length).toBe(2);
  });

  test("a member who is not a helper has no door: no button, and the door page is not found", async ({ browser }) => {
    pa = await signInAs(browser, aEmail);
    await pa.goto(`/ar/app/events/${ev}`);
    await expect(pa.getByTestId("ticket-qr")).toBeVisible();
    await expect(pa.getByTestId("door-link")).toHaveCount(0);
    const res = await pa.goto(`/ar/app/events/${ev}/door?code=${codeA}`);
    expect(res?.status()).toBe(404);
  });

  test("an admin who scans a ticket lands on the Admin check-in tab, and marks a member by name in the list", async ({}, info) => {
    await admin.goto(`/ar/app/events/${ev}/door?code=${codeA}`);
    await expect(admin).toHaveURL(new RegExp(`/ar/admin/events/${ev}\\?tab=checkin&code=${codeA}$`));
    await admin.goto(`/ar/admin/events/${ev}?tab=registrations`);
    await expect(admin.getByTestId("mark-attended")).toHaveCount(1); // two were checked in at the door
    await expect(admin.locator("tr", { hasText: `لينا الباب ${info.project.name}` }).getByTestId("mark-attended")).toBeVisible();
    await admin.getByTestId("mark-attended").locator("button").click();
    await expect(admin).toHaveURL(new RegExp(`/ar/admin/events/${ev}\\?tab=registrations$`));
    await expect(admin.getByTestId("mark-attended")).toHaveCount(0);
    expect((await sql("select 1 from registrations where event_id = $1 and status = 'attended'", [ev])).length).toBe(3);
  });
});

test.describe.serial("closed groups and one notification marked as read", () => {
  const SLUG = "accountnet-accounting-hub";
  let email: string, m: string, group: string;
  let page: Page, admin: Page;

  test.beforeAll(async ({}, info) => {
    email = e2eEmail("closed", info, "m");
    m = await createMember(email, { full_name_ar: `محاسبة ${info.project.name}` });
    [{ id: group }] = await sql<{ id: string }>("select id from programs where slug = $1", [SLUG]);
    await sql("delete from group_members where member_id = $1", [m]);
    await sql("delete from notifications where member_id = $1", [m]);
  });
  test.afterAll(async () => {
    for (const p of [page, admin]) await p?.context().close();
    await sql("delete from group_members where member_id = $1", [m]);
    await sql("delete from notifications where member_id = $1", [m]);
  });

  test("a member outside a closed group does not see it; after an admin adds them they do, with no leave button", async ({ browser }) => {
    page = await signInAs(browser, email);
    await page.goto("/ar/app/groups");
    await expect(page.locator(`a[href="/ar/app/groups/${SLUG}"]`)).toHaveCount(0);
    expect((await page.goto(`/ar/app/groups/${SLUG}`))?.status()).toBe(404);

    admin = await (await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: test.info().project.use.viewport })).newPage();
    await demoAdmin(admin);
    await admin.goto("/ar/admin/programs");
    await admin.locator(`a[data-testid="group-manage"][href="/ar/admin/programs/${group}"]`).click();
    // ADM-20 (16 Nov 2026): one email per line in a text box
    await admin.getByTestId("group-add").locator('textarea[name="emails"]').fill(email);
    await admin.getByTestId("group-add").locator("button").click();
    await expect(admin.locator('[role="status"]', { hasText: G.added })).toBeVisible();
    await expect(admin.getByTestId("group-admin-members")).toContainText(email);
    await expectNoOverflow(admin, [390, 1440]);

    await page.goto("/ar/app/groups");
    await page.locator(`a[href="/ar/app/groups/${SLUG}"]`).click();
    await expect(page.getByTestId("group-closed")).toContainText(G.closed);
    await expect(page.getByRole("button", { name: G.leave })).toHaveCount(0);
    await expect(page.getByRole("button", { name: G.join })).toHaveCount(0);
    await expectNoOverflow(page, [390, 1440]);
  });

  test("opening one notification marks that one as read and goes to its page", async () => {
    await sql(
      `insert into notifications (member_id, kind, title, body, link) values
         ($1, 'broadcast', '{"ar":"خبر أول"}', '{"ar":"نص"}', '/app/events'), ($1, 'broadcast', '{"ar":"خبر ثانٍ"}', '{"ar":"نص"}', null)`, [m]);
    await page.goto("/ar/app/activity?tab=updates");
    const unread = page.getByTestId("activity-updates").locator('button[data-unread="1"]');
    await expect(unread).toHaveCount(2);
    await page.getByTestId("activity-updates").locator("button", { hasText: "خبر أول" }).click();
    await expect(page).toHaveURL(/\/ar\/app\/events$/);
    await page.goto("/ar/app/activity?tab=updates");
    await expect(unread).toHaveCount(1);
    expect((await sql("select 1 from notifications where member_id = $1 and read_at is null", [m])).length).toBe(1);
    await axe(page, "updates");
  });
});
