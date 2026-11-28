import { expect, test, type Page } from "@playwright/test";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, sql } from "./db";

// Sign-in states (e2e flow 3; CL-6; docs/specs/03-auth.md "Sign-in gate", docs/plans/M2.md task A2.5).
const L = site.en.login;
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

async function requestCode(page: Page, email: string) {
  await page.goto("/en/login");
  await page.locator('input[name="email"]').fill(email);
  await page.getByRole("button", { name: L.sendCode }).click();
}

test.beforeEach(clearRateLimits);

test("an unknown email gets the not-found state", async ({ page }) => {
  await requestCode(page, `nobody-${test.info().project.name}-${Date.now()}@mashbak.test`);
  await expect(page).toHaveURL(/\/en\/login\?error=notfound$/);
  await expect(alert(page, L.notFound)).toBeVisible();
});

test("a pending applicant cannot get a code yet and sees the under-review state", async ({ page }) => {
  const email = `pending-${test.info().project.name}-${Date.now()}@mashbak.test`;
  await sql(
    `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed)
     values ('Pending Person', $1, '+972500000970', 'Engineer', 3, '', true)`,
    [email],
  );
  await requestCode(page, email);
  await expect(page).toHaveURL(/\/en\/login\?error=pending$/);
  const notice = page.getByTestId("login-pending");
  await expect(notice).toContainText(L.pendingTitle);
  await expect(notice).toContainText(L.pendingBody);
  // No session, so no sign-out button; the not-found message is for emails we do not know
  await expect(notice.getByRole("button")).toHaveCount(0);
  await expect(alert(page, L.notFound)).toHaveCount(0);
  expect(await sql("select 1 from login_codes where email = $1", [email])).toHaveLength(0);
});

test("no Google or LinkedIn button without configuration", async ({ page }) => {
  for (const locale of ["ar", "en", "he"]) {
    await page.goto(`/${locale}/login`);
    await expect(page.locator("input[name=email]")).toBeVisible();
    await expect(page.getByTestId("google-signin")).toHaveCount(0);
    await expect(page.getByTestId("linkedin-signin")).toHaveCount(0);
    await expect(page.locator('script[src*="accounts.google.com"]')).toHaveCount(0);
  }
});

test("LinkedIn start without configuration goes back to the login page", async ({ page }) => {
  await page.goto("/auth/linkedin?locale=he");
  await expect(page).toHaveURL(/\/he\/login$/);
});

test("?error=oauth shows the provider notice", async ({ page }) => {
  await page.goto("/en/login?error=oauth");
  await expect(alert(page, L.oauthFailed)).toBeVisible();
  await page.goto("/ar/login?error=oauth");
  await expect(alert(page, site.ar.login.oauthFailed)).toBeVisible();
});

test("the login page has no horizontal overflow and a 16 px email input (CL-17)", async ({ page }) => {
  await page.goto("/ar/login");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const size = await page.locator('input[name="email"]').evaluate((i) => Number.parseFloat(getComputedStyle(i).fontSize));
  expect(size).toBeGreaterThanOrEqual(16);
});
