import { expect, test, type Locator, type Page } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import dict from "../../src/i18n/messages/app-dictionary.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow } from "./members";

// Design and docs gaps, admin area (handoff admin screens 01 overview, 03 members, 07 companies; D1 to D3): the overview
// leads to the admin pages, a member's name opens the profile, and "Sync now" shows on the closed company row. Projects
// share mashbak_e2e, so each test uses data unique to its project and removes the companies it adds.
const T = dict.en;
const A = adminJson.en;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

async function demoAdmin(page: Page) {
  await page.goto("/en/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/en\/admin$/);
}

/** True when the two elements do not overlap on screen. */
async function apart(a: Locator, b: Locator): Promise<boolean> {
  const [p, q] = [await a.boundingBox(), await b.boundingBox()];
  if (!p || !q) throw new Error("apart: element without a box");
  return p.x + p.width <= q.x || q.x + q.width <= p.x || p.y + p.height <= q.y || q.y + q.height <= p.y;
}

test.describe("admin gaps as the demo admin", () => {
  test.beforeEach(async ({ page }) => demoAdmin(page));

  test("overview: Needs you, New event and the event rows lead to the admin pages (D1, ADM-04)", async ({ page }) => {
    const main = page.locator("main");
    // ADM-04 (16 Nov 2026): the six counters became "Needs you"; each row that shows leads to its page
    await expect(main.getByTestId("needs-you")).toBeVisible();
    for (const [key, href] of [["pending", "/en/admin/applications"], ["contact", "/en/admin/messages"]] as const) {
      const row = main.getByTestId(`needs-${key}`);
      if (await row.count()) await expect(row, key).toHaveAttribute("href", href);
    }

    const newEvent = page.getByRole("link", { name: T.admin.newEvent, exact: true });
    await expect(main.locator(newEvent)).toHaveAttribute("href", "/en/admin/events/new");
    const card = main.getByTestId("overview-events").locator("a.row").first();
    await expect(card, "a seeded upcoming event").toHaveAttribute("href", new RegExp(`^/en/admin/events/${UUID}$`));
    await expectNoOverflow(page, [390, 1440]);

    // The row opens the admin event page: the list includes drafts and cancelled events, which have no public page.
    const title = (await card.locator(".row-title").innerText()).trim();
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/en/admin/events/${UUID}$`));
    await expect(main.getByRole("heading", { level: 1 })).toContainText(title);
  });

  test("members: an active member's name opens the profile, a suspended member's name is not a link (D3)", async ({ page }, info) => {
    const email = e2eEmail("gapsadmin", info, "active");
    const id = await createMember(email);
    const off = e2eEmail("gapsadmin", info, "suspended");
    await createMember(off, { status: "suspended" });

    await page.goto(`/en/admin/members?q=${encodeURIComponent(email)}`);
    // The name links to the profile; "Manage" (D90) opens the admin member page
    const link = page.locator("tr", { hasText: email }).locator('a[href^="/en/app/members/"]');
    await expect(link).toHaveAttribute("href", `/en/app/members/${id}`);
    await expect(link).toContainText(email);
    await expectNoOverflow(page, [390, 1440]);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/en/app/members/${id}$`));
    await expect(page.locator("main")).toContainText(email.split("@")[0]);

    // Only active members have a profile page, so the other rows keep the plain name.
    await page.goto(`/en/admin/members?q=${encodeURIComponent(off)}`);
    const row = page.locator("tr", { hasText: off });
    await expect(row).toBeVisible();
    await expect(row.locator('a[href^="/en/app/members/"]')).toHaveCount(0);
  });

  test("companies: Sync now shows on the closed row of a company with a careers URL (D2)", async ({ page }, info) => {
    const slug = `e2e-gaps-sync-${info.project.name}`;
    const plain = `e2e-gaps-plain-${info.project.name}`;
    const name = `E2E Gaps Sync ${info.project.name}`;
    await sql("delete from companies where slug = any($1)", [[slug, plain]]);
    // sync_enabled off keeps both rows out of the careers cron that other specs call.
    await sql(
      "insert into companies (slug, name, careers_url, sync_enabled) values ($1, $2, 'https://boards.greenhouse.io/e2e-gaps', false), ($3, $4, null, false)",
      [slug, name, plain, `E2E Gaps Plain ${info.project.name}`],
    );
    try {
      const details = page.locator(`details#${slug}`);
      const summary = details.locator("summary").first();
      const row = page.locator(`div:has(> details#${slug})`);
      // Arabic and Hebrew first (RTL, and the longest label), English last for the steps below.
      for (const l of ["ar", "he", "en"] as const) {
        await page.goto(`/${l}/admin/companies?at=${slug}`); // the list is paged: at opens the page that holds this company
        const button = row.getByRole("button", { name: adminJson[l].companies.syncNow });
        await expect(details, l).toHaveJSProperty("open", false);
        await expect(button, l).toBeVisible();
        // Not inside the summary (a nested control), and not over the logo or the company's text.
        await expect(summary.getByRole("button"), l).toHaveCount(0);
        expect(await apart(button, summary.locator(":scope > span").first()), `${l}: Sync now clear of the logo`).toBe(true);
        expect(await apart(button, summary.locator(":scope > span").last()), `${l}: Sync now clear of the name and sync line`).toBe(true);
        if ((page.viewportSize()?.width ?? 0) < 1024) expect((await button.boundingBox())?.height, l).toBeGreaterThanOrEqual(44);
        await expectNoOverflow(page, [390, 1440]);
      }
      const sync = row.getByRole("button", { name: A.companies.syncNow });

      // The row still opens from its name, and the button stays in place.
      await summary.getByText(name).click();
      await expect(details).toHaveJSProperty("open", true);
      await expect(details.locator('input[name="careers_url"]')).toBeVisible();
      await expect(sync).toBeVisible();

      // A company without a careers URL has nothing to sync.
      await expect(page.locator(`details#${plain}`)).toBeVisible();
      await expect(page.locator(`div:has(> details#${plain})`).getByRole("button", { name: A.companies.syncNow })).toHaveCount(0);
    } finally {
      await sql("delete from companies where slug = any($1)", [[slug, plain]]);
    }
  });
});
