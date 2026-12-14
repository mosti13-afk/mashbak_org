import { expect, test } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import member from "../../src/i18n/messages/member-area.json";
import { clearRateLimits, sql } from "./db";
import { expectNoOverflow } from "./members";

// PLAN D65 (Mostafa's list of 14 Nov 2026): Co-Impact partner companies carry a badge on the company and on its jobs,
// and the directory holds the companies of the list.
const P = member.ar.companies.partner;

test.beforeEach(clearRateLimits);

test("a partner company shows the badge in the list, on its page and on its jobs; another company does not", async ({ page }) => {
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="member"]) button').click();
  await page.waitForURL(/\/ar\/app/);
  // The list: found by one of the spellings from the list
  await page.goto(`/ar/app/companies?q=${encodeURIComponent("Bank Discount")}`);
  const row = page.locator('[data-company="discount-bank"]');
  await expect(row.getByTestId("partner-badge")).toHaveText(P);
  await page.goto("/ar/app/companies?q=Wix");
  await expect(page.locator('[data-company="wix"]')).toBeVisible();
  await expect(page.locator('[data-company="wix"]').getByTestId("partner-badge")).toHaveCount(0);
  // A company added from the list
  await page.goto(`/ar/app/companies?q=${encodeURIComponent("El Al")}`);
  await expect(page.locator('[data-company="el-al"]').getByTestId("partner-badge")).toHaveText(P);
  // Its own page, and a job of a partner company
  const [{ id: amdocs }] = await sql<{ id: string }>("select id from companies where slug = 'amdocs'");
  const [{ id: poster }] = await sql<{ id: string }>("select id from profiles where status = 'active' and role = 'member' order by created_at limit 1");
  const title = `Partner job ${test.info().project.name} ${Date.now()}`;
  const [{ id: job }] = await sql<{ id: string }>(
    "insert into jobs (title, company, company_id, job_type, work_mode, description, posted_by) values ($1, 'Amdocs', $2, 'full_time', 'hybrid', 'x', $3) returning id",
    [title, amdocs, poster],
  );
  try {
    await page.goto("/ar/app/companies/amdocs");
    await expect(page.locator("header").getByTestId("partner-badge")).toHaveText(P);
    await expect(page.getByRole("link", { name: new RegExp(title) }).getByTestId("partner-badge")).toHaveText(P);
    await expectNoOverflow(page, [360, 390, 1440]);
  } finally {
    await sql("delete from jobs where id = $1", [job]);
  }
});

test("the directory has the companies of the list", async () => {
  const [{ n, partners, sites }] = await sql<{ n: number; partners: number; sites: number }>(
    "select count(*)::int as n, count(*) filter (where is_partner)::int as partners, count(*) filter (where website is not null)::int as sites from companies",
  );
  expect(n).toBeGreaterThanOrEqual(265); // 391 before the companies nobody could place were removed (PLAN D73)
  expect(partners).toBe(67); // 67 with Milotal (14 Dec 2026)
  expect(sites).toBeGreaterThanOrEqual(219);
});

test("an admin marks a company as a partner", async ({ page }) => {
  const slug = `e2e-partner-${test.info().project.name}-${Date.now()}`;
  await sql("insert into companies (slug, name, aliases) values ($1, $2, array[$3])", [slug, `E2E Partner ${slug}`, slug]);
  try {
    await page.goto("/ar/login");
    await page.locator('form:has(input[name="as"][value="admin"]) button').click();
    await expect(page).toHaveURL(/\/ar\/admin$/);
    await page.goto(`/ar/admin/companies?q=${encodeURIComponent(slug)}`);
    const form = page.locator(`form:has(input[name="slug"][value="${slug}"])`);
    const box = form.getByLabel(adminJson.ar.companies.partner);
    await box.evaluate((el) => el.closest("details")?.setAttribute("open", ""));
    await expect(box).not.toBeChecked();
    await box.check();
    await form.getByRole("button", { name: /حفظ/ }).click();
    await expect.poll(async () => (await sql<{ is_partner: boolean }>("select is_partner from companies where slug = $1", [slug]))[0].is_partner).toBe(true);
  } finally {
    await sql("delete from companies where slug = $1", [slug]);
  }
});
