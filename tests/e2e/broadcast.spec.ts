import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// D3 (broadcast part), CL-15 (docs/plans/M4.md decision 11, task A1.5): the demo admin broadcasts to a fresh sector with
// email ticked and a link; both sector members get the in-app row, only the one who keeps news email gets an email row on
// the bulk lane (batch broadcast:<id>), the outsider gets nothing, the history lists it, and members cannot open the page.
const L = adminJson.ar.notifications;
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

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

test.describe("admin broadcast (D3 broadcast part, CL-15)", () => {
  test("sector broadcast with email: in-app for both, email only where news email is on, history, members kept out", async ({ page, browser }, info) => {
    test.setTimeout(120_000);
    const sector = `e2e-bc-${info.project.name}`;
    const start = (await sql<{ now: string }>("select now()::text as now"))[0].now;
    const m1Email = e2eEmail("bc", info, "one");
    const [m1, m2, out] = await Promise.all([
      createMember(m1Email, { sector, notify_prefs: {} }),
      createMember(e2eEmail("bc", info, "two"), { sector, notify_prefs: { news: { email: false } } }),
      createMember(e2eEmail("bc", info, "out"), { sector: "e2e-bc-elsewhere" }),
    ]);
    const title = `فعالية هذا الأسبوع ${info.project.name} ${Date.now()}`;

    await demoAdmin(page);
    await page.goto("/ar/admin/notifications");
    const form = page.locator("form#broadcast");
    await form.locator('input[name="title"]').fill(title);
    await form.locator('textarea[name="message"]').fill("انضموا إلينا يوم الخميس في حيفا.");
    await form.locator('select[name="audience"]').selectOption(`sector:${sector}`);
    await form.locator('input[name="link"]').fill("/app/events");
    await form.locator('input[name="email"]').check();
    await form.getByRole("button", { name: L.sendB, exact: true }).click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog.getByTestId("broadcast-confirm-body")).toContainText(sector);
    await dialog.getByRole("button", { name: L.sendB, exact: true }).click();
    await expect(page).toHaveURL(/\/ar\/admin\/notifications\?sent=2#broadcast$/);
    await expect(page.locator("main")).toContainText(fmt(L.sent, { n: 2 }));
    await expect(page.locator("dialog[open]")).toHaveCount(0); // review A2: the dialog closes after the send

    const [bc] = await sql<{ id: string; recipients: number; channels: string[] }>(
      "select id, recipients, channels from broadcasts where title ->> 'ar' = $1 or title ->> 'en' = $1", [title]);
    expect(bc.recipients).toBe(2);
    expect(bc.channels).toContain("email");

    const inapp = async (id: string) => (await sql("select 1 from notifications where member_id = $1 and link = '/app/events' and created_at >= $2", [id, start])).length;
    const emails = async (id: string) => (await sql("select 1 from message_log where member_id = $1 and channel = 'email' and batch = $2", [id, `broadcast:${bc.id}`])).length;
    await expect.poll(() => inapp(m1)).toBe(1);
    await expect.poll(() => inapp(m2)).toBe(1);
    await expect.poll(() => emails(m1)).toBe(1);
    expect(await emails(m2)).toBe(0);
    expect(await inapp(out)).toBe(0);
    expect(await sql("select 1 from notifications where member_id = $1 and created_at >= $2", [out, start])).toHaveLength(0);

    const row = page.getByTestId("broadcast-history").locator("tr", { hasText: title });
    await expect(row).toBeVisible();
    await expect(row.locator(`td[data-label="${L.hRecipients}"]`)).toHaveText("2");

    await expectNoOverflow(page);
    await axe(page, "/ar/admin/notifications");

    const member = await signInAs(browser, m1Email);
    await member.goto("/ar/app/activity?tab=updates");
    // each update is a button that marks itself as read on the way to its page (13 Nov 2026)
    await member.getByTestId("activity-updates").locator("button", { hasText: title }).first().click();
    await expect(member).toHaveURL(/\/ar\/app\/events$/);
    await member.goto("/ar/admin/notifications");
    await expect(member).toHaveURL(/\/ar\/app$/);
    await member.context().close();
  });

  // Review A1, A2, A3: Enter in a field never sends (the confirm dialog is the only way); after a send the dialog closes
  // and the same mounted form gets a fresh nonce, so a second broadcast is a new one, not a duplicate of the first.
  test("Enter in the title sends nothing; two sends from one page make two broadcasts", async ({ page }, info) => {
    test.setTimeout(90_000);
    const sector = `e2e-bc-enter-${info.project.name}`;
    await createMember(e2eEmail("bc", info, "enter"), { sector });
    const stamp = Date.now();
    const titles = [`إدخال ${info.project.name} ${stamp}`, `ثانية ${info.project.name} ${stamp}`];
    const count = async () => (await sql("select 1 from broadcasts where title ->> 'ar' = any($1::text[])", [titles])).length;
    await demoAdmin(page);
    await page.goto("/ar/admin/notifications");
    const form = page.locator("form#broadcast");
    await form.locator('select[name="audience"]').selectOption(`sector:${sector}`);
    await form.locator('textarea[name="message"]').fill("رسالة اختبار لمفتاح الإدخال.");
    const titleField = form.locator('input[name="title"]');
    await titleField.fill(titles[0]);
    await titleField.press("Enter");
    await form.locator('input[name="link"]').fill("/app");
    await form.locator('input[name="link"]').press("Enter");
    await page.waitForTimeout(1500);
    await expect(page).toHaveURL(/\/ar\/admin\/notifications$/);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    expect(await count()).toBe(0);

    for (const [i, title] of titles.entries()) {
      await titleField.fill(title);
      if (i === 0) await form.locator('textarea[name="message"]').fill("رسالة اختبار لمفتاح الإدخال.");
      await form.locator('select[name="audience"]').selectOption(`sector:${sector}`);
      await form.getByRole("button", { name: L.sendB, exact: true }).click();
      await page.locator("dialog[open]").getByRole("button", { name: L.sendB, exact: true }).click();
      await expect(page).toHaveURL(/\/ar\/admin\/notifications\?sent=1#broadcast$/);
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await expect.poll(count).toBe(i + 1);
      if (i === 0) await form.locator('textarea[name="message"]').fill("رسالة ثانية من الصفحة نفسها.");
    }
  });

  test("an invalid link is refused with the broadcast error and nothing is sent", async ({ page }) => {
    const title = `رابط خاطئ ${Date.now()}`;
    await demoAdmin(page);
    await page.goto("/ar/admin/notifications");
    const form = page.locator("form#broadcast");
    await form.locator('input[name="title"]').fill(title);
    await form.locator('textarea[name="message"]').fill("رسالة مع رابط خارجي.");
    await form.locator('input[name="link"]').fill("https://evil.example");
    await form.getByRole("button", { name: L.sendB, exact: true }).click();
    await page.locator("dialog[open]").getByRole("button", { name: L.sendB, exact: true }).click();
    await expect(page).toHaveURL(/\/ar\/admin\/notifications\?error=broadcast#broadcast$/);
    await expect(page.locator("main")).toContainText(L.errorBroadcast);
    expect(await sql("select 1 from broadcasts where title ->> 'ar' = $1 or title ->> 'en' = $1", [title])).toHaveLength(0);
  });
});
