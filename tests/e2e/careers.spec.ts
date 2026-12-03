import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import dict from "../../src/i18n/messages/app-dictionary.json";
import member from "../../src/i18n/messages/member-area.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Careers import and Sync now (D2, CL-7; docs/plans/M4.md decisions 3 to 6, task A2.7). The fetcher answers from
// tests/fixtures/careers (CAREERS_FIXTURES): the board "e2e-mashbak" has 3 Israeli jobs and 1 in London.
const A = adminJson.ar.companies;
const T = dict.ar;
const M = member.ar;
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const ISRAELI = ["E2E Frontend Developer", "E2E Data Engineer", "E2E Team Lead, Platform"];

async function demoAdmin(page: Page) {
  await clearRateLimits();
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
}
async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
}

test("admin adds a careers company, Sync now imports the Israeli jobs, members see them (D2, CL-7)", async ({ page, browser }, info) => {
  const slug = `e2e-careers-${info.project.name}`;
  const name = `E2E Careers ${info.project.name}`;
  await sql("delete from jobs where company_id in (select id from companies where slug = $1)", [slug]);
  await sql("delete from companies where slug = $1", [slug]);

  await demoAdmin(page);
  await page.goto("/ar/admin/companies");
  // D116 (UI-35): the first sentence of the intro is shown, the rest folds under "how sync works"
  await expect(page.getByTestId("companies-intro")).toContainText(A.intro.split(/(?<=\.)\s+/)[0]);
  await expect(page.getByTestId("companies-intro").locator("summary")).toHaveText(A.howItWorks);
  const add = page.locator("details", { hasText: A.add }).first();
  if (!(await add.getAttribute("open"))) await add.locator("summary").click();
  await add.locator('input[name="name"]').fill(name);
  await add.locator('input[name="careers_url"]').fill("https://boards.greenhouse.io/e2e-mashbak");
  await add.locator('input[name="slug"]').fill(slug);
  // Israel only since 12 Nov 2026: no "all locations" choice, the form always sends "israel"
  await expect(add.locator('select[name="location_filter"]')).toHaveCount(0);
  await expect(add.locator('input[type="hidden"][name="location_filter"]')).toHaveValue("israel");
  await add.getByRole("button", { name: A.save }).click();
  await expect(page).toHaveURL(/\/ar\/admin\/companies\?saved=1/);

  const card = page.locator(`details#${slug}`);
  // "Sync now" sits on the closed row, next to the details element (inside the summary it would be a nested control).
  const syncNow = page.locator(`div:has(> details#${slug})`).getByRole("button", { name: A.syncNow });
  await expect(card.locator("summary")).toContainText(A.never);
  await syncNow.click();
  await expect(page).toHaveURL(new RegExp(`synced=.*&n=3&new=3#${slug}$`));
  await expect(page.locator("main")).toContainText(fill(A.synced, { c: name, n: 3, new: 3 }));
  await expect(page.locator(`details#${slug} [data-testid="sync-line"]`)).toContainText("Greenhouse");
  const [co] = await sql<{ last_sync_status: string; last_sync_count: number }>("select last_sync_status, last_sync_count from companies where slug = $1", [slug]);
  expect(co).toEqual({ last_sync_status: "ok (greenhouse)", last_sync_count: 3 });
  if (info.project.name !== "webkit-mobile") await axe(page);
  await expectNoOverflow(page, [390, 1440]);

  // A member sees the 3 jobs under "From career sites", not the London one, and the company's automatic update line.
  await createMember(e2eEmail("careers", info, "member"));
  const m = await signInAs(browser, e2eEmail("careers", info, "member"));
  await m.goto(`/ar/app/jobs?f=careers&q=${encodeURIComponent(name)}`);
  const list = m.getByTestId("job-list");
  for (const t of ISRAELI) await expect(list).toContainText(t);
  await expect(m.locator("main")).not.toContainText("E2E London Sales Role");
  await expect(m.getByRole("link", { name: M.jobs.careers })).toBeVisible();
  await m.goto(`/ar/app/companies/${slug}`);
  await expect(m.getByTestId("careers-synced")).toHaveText(M.companies.synced);
  await expectNoOverflow(m, [360, 390, 1440]);

  // An admin closes one imported job; the next Sync now keeps it closed (decision 4: admin moderation wins).
  await page.goto("/ar/admin/jobs?source=careers&state=open");
  await page.locator("tr", { hasText: name }).filter({ hasText: "E2E Data Engineer" }).getByRole("button", { name: T.app.jobs.closeRole }).click();
  await expect(page).toHaveURL(/saved=1/);
  await page.goto(`/ar/admin/companies?at=${slug}#${slug}`); // the list is paged: at opens the page that holds this company
  await syncNow.click();
  await expect(page).toHaveURL(/&n=3&new=0#/);
  const open = await sql<{ title: string }>("select title from jobs j join companies c on c.id = j.company_id where c.slug = $1 and j.is_open order by title", [slug]);
  expect(open.map((r) => r.title)).toEqual(["E2E Frontend Developer", "E2E Team Lead, Platform"]);
  await m.goto(`/ar/app/jobs?f=careers&q=${encodeURIComponent(name)}`);
  await expect(m.getByTestId("job-list")).not.toContainText("E2E Data Engineer");
  await m.context().close();
});

test("the careers cron answers 401 without the bearer and syncs due companies with it (decision 5)", async () => {
  const { callCron } = await import("./cron");
  const res = await fetch(`${test.info().project.use.baseURL}/api/cron/careers`);
  expect(res.status).toBe(401);
  await sql("update companies set last_synced_at = now() where careers_url is not null");
  const r = await callCron("/api/cron/careers");
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ remaining: 0 });
});
