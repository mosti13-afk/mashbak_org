import { expect, test } from "@playwright/test";
import { E2E_ENV } from "../../playwright.config";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// M2/M3 review fixes: return path after sign-in (R23: a scanned check-in QR on a signed-out phone keeps its code) and the
// same-origin rule for `next` (R15/R23: validated after URL normalisation); a malformed company slug is a 404 (R26); a
// poster cannot reopen a job an admin closed (R2).

test.beforeEach(clearRateLimits);

const EVENT = "00000000-0000-4000-8000-000000000000";
const checkin = `/ar/admin/events/${EVENT}?tab=checkin&code=abcd1234`;

test("a signed-out admin opening a check-in link signs in and comes back to it (R23)", async ({ page }) => {
  await page.goto(checkin);
  await expect(page).toHaveURL(/\/ar\/login\?next=/);
  expect(new URL(page.url()).searchParams.get("next")).toBe(checkin);
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  // The event does not exist, so the page is a 404, but the URL is the one the QR encoded
  await expect(page).toHaveURL(new RegExp(`/ar/admin/events/${EVENT}\\?tab=checkin&code=abcd1234$`));
});

test("the email-code flow keeps `next` across both steps (R23)", async ({ page }, info) => {
  const email = e2eEmail("next", info, "m");
  await createMember(email);
  await page.goto("/ar/app/events");
  await expect(page).toHaveURL(/\/ar\/login\?next=%2Far%2Fapp%2Fevents$/);
  await page.locator('input[name="email"][type="email"]').fill(email);
  await page.locator('input[name="email"][type="email"]').press("Enter");
  await expect(page).toHaveURL(/\/ar\/login\?step=code&next=%2Far%2Fapp%2Fevents$/);
  await page.locator('input[name="code"]').fill(E2E_ENV.E2E_FIXED_CODE);
  await page.locator('input[name="code"]').press("Enter");
  await expect(page).toHaveURL(/\/ar\/app\/events$/);
});

for (const bad of ["//evil.example", "/ar/admin/../..//evil.example", "/ar/admin/%2e%2e/%2e%2e//evil.example", "https://evil.example/ar/app", "/ar/contact"]) {
  test(`next=${bad} is ignored after sign-in (R23)`, async ({ page }) => {
    await page.goto(`/ar/login?next=${encodeURIComponent(bad)}`);
    await expect(page.locator('input[name="next"]')).toHaveCount(0);
    await page.locator('form:has(input[name="as"][value="member"]) button').click();
    await expect(page).toHaveURL(/\/ar\/app$/);
  });
}

test("a malformed company slug is a 404, not a server error (R26)", async ({ page }) => {
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="member"]) button').click();
  await expect(page).toHaveURL(/\/ar\/app$/);
  const res = await page.goto("/ar/app/companies/%E0%A4%A");
  expect(res?.status()).toBe(404);
});

test("a poster sees no Reopen on a job an admin closed, only a note (R2)", async ({ browser }, info) => {
  const email = e2eEmail("closedjob", info, "p");
  const poster = await createMember(email);
  const [{ id }] = await sql<{ id: string }>(
    `insert into jobs (title, company, posted_by, description, source, is_open, closed_by_admin)
     values ($1, 'E2E Co', $2, 'An e2e job description that is long enough.', 'member', false, true) returning id`,
    [`E2E closed by admin ${info.project.name}`, poster]);
  const page = await signInAs(browser, email);
  await page.goto(`/ar/app/jobs/${id}`);
  await expect(page.getByTestId("closed-by-admin")).toBeVisible();
  await expect(page.getByTestId("poster-requests").getByRole("button", { name: "إعادة فتح" })).toHaveCount(0);
  await page.context().close();
});
