import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import dict from "../../src/i18n/messages/app-dictionary.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Admin jobs, companies and account deletion (D5, D6 manual part, Q27, Q31; docs/plans/M3.md task A3.5).
const T = dict.ar;
const A = adminJson.ar;
const tag = () => `${test.info().project.name}-${Date.now()}`;

async function demoAdmin(page: Page) {
  await clearRateLimits();
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
}

/** Opens the dialog behind a trigger button and clicks the confirm button with the same label. */
async function confirm(page: Page, scope: ReturnType<Page["locator"]>, label: string) {
  await scope.getByRole("button", { name: label }).first().click();
  await page.locator("dialog[open]").getByRole("button", { name: label }).click();
}

test.describe("admin moderation", () => {
  test("closes a member job, which leaves the member jobs list, then reopens it (D5, Q27)", async ({ page, browser }, info) => {
    const title = `Role ${tag()}`;
    const poster = await createMember(e2eEmail("adminops", info, "poster"));
    await sql("insert into jobs (title, company, description, posted_by, source) values ($1, 'Acme', 'A role shared by a member for e2e.', $2, 'member')", [title, poster]);
    await demoAdmin(page);
    await page.goto("/ar/admin/jobs?source=member&state=open");
    const row = page.locator("tr", { hasText: title });
    await row.getByRole("button", { name: T.app.jobs.closeRole }).click();
    await expect(page).toHaveURL(/\/ar\/admin\/jobs\?source=member&state=open&saved=1$/);
    expect((await sql<{ is_open: boolean }>("select is_open from jobs where title = $1", [title]))[0].is_open).toBe(false);

    const member = await signInAs(browser, e2eEmail("adminops", info, "poster"));
    await member.goto("/ar/app/jobs");
    await expect(member.locator("main")).not.toContainText(title);

    await page.goto("/ar/admin/jobs?state=closed");
    await page.locator("tr", { hasText: title }).getByRole("button", { name: T.app.jobs.reopen }).click();
    await expect(page).toHaveURL(/saved=1/);
    await member.goto("/ar/app/jobs");
    await expect(member.locator("main")).toContainText(title);

    if (info.project.name === "desktop") {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
    }
    await expectNoOverflow(page, [390, 1440]);
    await member.context().close();
  });

  test("adds a company that members then see, and deletes it (D6)", async ({ page, browser }, info) => {
    const name = `E2E Company ${tag()}`;
    await demoAdmin(page);
    await page.goto("/ar/admin/companies");
    const add = page.locator("details", { hasText: A.companies.add }).first();
    await add.locator("summary").click();
    await add.locator('input[name="name"]').fill(name);
    await add.locator('input[name="aliases"]').fill("E2E Co");
    await add.getByRole("button", { name: A.companies.save }).click();
    await expect(page).toHaveURL(/\/ar\/admin\/companies\?saved=1/);
    const [c] = await sql<{ slug: string; aliases: string[] }>("select slug, aliases from companies where name = $1", [name]);
    expect(c.slug).toMatch(/^e2e-company-/);
    expect(c.aliases).toContain("e2e co");

    await createMember(e2eEmail("adminops", info, "viewer"));
    const member = await signInAs(browser, e2eEmail("adminops", info, "viewer"));
    // A company with no members or jobs yet is under "show all" (11 Nov 2026) and is always found by a search
    await member.goto("/ar/app/companies");
    await expect(member.locator("main")).not.toContainText(name);
    await member.getByTestId("companies-toggle").click();
    await expect(member.locator("main")).toContainText(name);
    await member.goto(`/ar/app/companies?q=${encodeURIComponent(name)}`);
    await expect(member.locator("main")).toContainText(name);
    await member.context().close();

    if (info.project.name === "desktop") {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
    }
    await expectNoOverflow(page, [390, 1440]);

    const card = page.locator(`details#${c.slug}`);
    await card.locator("summary").click();
    await confirm(page, card, T.common.delete);
    await expect(page).toHaveURL(/\/ar\/admin\/companies\?deleted=1$/);
    expect(await sql("select 1 from companies where name = $1", [name])).toHaveLength(0);
  });

  test("lists a deletion request with the days left and deletes the account; the job stays without a name (Q31)", async ({ page }, info) => {
    const email = e2eEmail("adminops", info, "leaving");
    const id = await createMember(email, { deletion_requested_at: new Date(Date.now() - 5 * 86_400_000).toISOString() });
    const title = `Kept role ${tag()}`;
    await sql("insert into jobs (title, company, description, posted_by, source) values ($1, 'Acme', 'A role that outlives its poster.', $2, 'member')", [title, id]);
    await demoAdmin(page);
    await page.goto("/ar/admin/members?status=deletion");
    const row = page.locator("tr", { hasText: email });
    await expect(row).toContainText(A.deletion.daysLeft.replace("{n}", "25"));
    await expectNoOverflow(page, [390, 1440]);
    await confirm(page, row, A.deletion.delete);
    await expect(page).toHaveURL(/\/ar\/admin\/members\?status=deletion&deleted=1$/);
    await expect(page.locator("main")).toContainText(A.deletion.deleted);
    expect(await sql("select 1 from users where id = $1", [id])).toHaveLength(0);
    expect((await sql<{ posted_by: string | null }>("select posted_by from jobs where title = $1", [title]))[0].posted_by).toBeNull();
  });

  test("a member cannot open the admin events page", async ({ browser }, info) => {
    await createMember(e2eEmail("adminops", info, "plain"));
    const member = await signInAs(browser, e2eEmail("adminops", info, "plain"));
    await member.goto("/ar/admin/events");
    await expect(member).toHaveURL(/\/ar\/app$/);
    await member.context().close();
  });
});
