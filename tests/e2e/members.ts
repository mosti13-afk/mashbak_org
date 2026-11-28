import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { E2E_ENV } from "../../playwright.config";
import { clearRateLimits, sql } from "./db";

// Two-member e2e helpers (docs/plans/M3.md decision 15): each Playwright project creates its own members through SQL
// and signs each one in on its own browser context with the email-code flow and E2E_FIXED_CODE.

/** Inserts a user (handle_new_user makes the profile) and activates it with these fields; returns its id. Idempotent per email. */
export async function createMember(email: string, fields: Partial<Record<string, unknown>> = {}): Promise<string> {
  const [{ id }] = await sql<{ id: string }>(
    "insert into users (email) values ($1) on conflict (email) do update set email = excluded.email returning id",
    [email],
  );
  const name = email.split("@")[0];
  const all: Record<string, unknown> = { full_name_ar: name, full_name_en: name, ...fields, status: fields.status ?? "active" };
  const keys = Object.keys(all);
  for (const k of keys) if (!/^[a-z][a-z0-9_]*$/.test(k)) throw new Error(`createMember: bad column ${k}`);
  await sql(
    `update profiles set ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")}, onboarded_at = coalesce(onboarded_at, now()), tour_done_at = coalesce(tour_done_at, now()) where id = $1`, // the app tour (D91) has its own tests
    [id, ...keys.map((k) => all[k])],
  );
  return id;
}

/** New browser context signed in through the email-code flow with E2E_FIXED_CODE (rate limits cleared first). */
export async function signInAs(browser: Browser, email: string, locale: "ar" | "en" | "he" = "ar"): Promise<Page> {
  await clearRateLimits();
  // browser.newContext() does not apply the project's `use` block, so carry over the device and the base URL.
  const use = test.info().project.use;
  const context = await browser.newContext({
    baseURL: use.baseURL, viewport: use.viewport, userAgent: use.userAgent, deviceScaleFactor: use.deviceScaleFactor,
    isMobile: use.isMobile, hasTouch: use.hasTouch,
  });
  const page = await context.newPage();
  await page.goto(`/${locale}/login`);
  await page.locator('input[name="email"][type="email"]').fill(email);
  await page.locator('input[name="email"][type="email"]').press("Enter");
  await expect(page).toHaveURL(new RegExp(`/${locale}/login\\?step=code$`));
  await page.locator('input[name="code"]').fill(E2E_ENV.E2E_FIXED_CODE);
  await page.locator('input[name="code"]').press("Enter");
  await page.waitForURL(new RegExp(`/${locale}/(app|admin)(?:[/?#]|$)`));
  return page;
}

/** e2e-<flow>-<project>-<suffix>@mashbak.test (decision 15). */
export function e2eEmail(flow: string, info: TestInfo, suffix: string): string {
  return `e2e-${flow}-${info.project.name}-${suffix}@mashbak.test`.toLowerCase();
}

/** document.documentElement.scrollWidth <= innerWidth at each width (CL-17). Restores the viewport afterwards. */
export async function expectNoOverflow(page: Page, widths: number[] = [360, 390, 768, 1024, 1440]): Promise<void> {
  const before = page.viewportSize();
  try {
    for (const width of widths) {
      await page.setViewportSize({ width, height: before?.height ?? 844 });
      const { scroll, inner } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
      expect(scroll, `horizontal overflow at ${width} px`).toBeLessThanOrEqual(inner);
    }
  } finally {
    if (before) await page.setViewportSize(before);
  }
}
