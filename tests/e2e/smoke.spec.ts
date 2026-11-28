import { expect, test, type Page } from "@playwright/test";
import { E2E_ENV } from "../../playwright.config";
import shell from "../../src/i18n/messages/app-shell-navigation.json";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits } from "./db";

// M1 smoke (docs/plans/M1.md task C4): locales, sign-in, member and admin shells, top bar, overflow.
const MEMBER = "demo-member@mashbak.test";

async function requestCode(page: Page, email: string) {
  await page.goto("/en/login");
  await page.getByRole("textbox").fill(email);
  await page.getByRole("button", { name: /code/i }).click();
}

async function enterCode(page: Page, code: string) {
  // Wait for the code step: until the redirect lands, the only textbox is still the email field
  await expect(page).toHaveURL(/\/en\/login\?step=code$/);
  await page.getByRole("textbox").fill(code);
  await page.getByRole("button", { name: /sign in|verify|continue/i }).click();
}

async function signInWithCode(page: Page, email: string) {
  await requestCode(page, email);
  await enterCode(page, E2E_ENV.E2E_FIXED_CODE);
}

// The login error paragraph (Next's route announcer also has role alert)
const loginError = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

/** Demo buttons (DEMO_LOGIN=1 in the e2e environment). */
async function demoSignIn(page: Page, locale: string, as: "member" | "admin") {
  await page.goto(`/${locale}/login`);
  await page.locator(`form:has(input[name="as"][value="${as}"]) button`).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/${as === "admin" ? "admin" : "app"}$`));
}

test.describe("visitor without a supported language preference", () => {
  // Accept-Language names none of ar, en, he, so the default applies (docs/specs/06-design-i18n.md)
  test.use({ locale: "fr-FR" });

  test("root redirects to Arabic, RTL (X1)", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/ar$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
});

test("English is LTR and Hebrew is RTL (X1)", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.goto("/he");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("anonymous visitor is sent from the member area to sign in", async ({ page }) => {
  await page.goto("/ar/app");
  await expect(page).toHaveURL(/\/ar\/login\?next=%2Far%2Fapp$/); // R23: the return path is kept
});

test.describe("email code sign-in", () => {
  test.beforeEach(clearRateLimits);

  test("demo member signs in with an email code (CL-6)", async ({ page }) => {
    await signInWithCode(page, MEMBER);
    await expect(page).toHaveURL(/\/en\/app$/);
  });

  test("member cannot open admin", async ({ page }) => {
    await signInWithCode(page, MEMBER);
    await expect(page).toHaveURL(/\/en\/app$/);
    await page.goto("/en/admin");
    await expect(page).toHaveURL(/\/en\/app$/);
  });

  test("a wrong code keeps the code step and shows the error (CL-6)", async ({ page }) => {
    await requestCode(page, MEMBER);
    await enterCode(page, "000000");
    await expect(page).toHaveURL(/\/en\/login\?step=code&error=code$/);
    await expect(loginError(page, site.en.login.badCode)).toBeVisible();
  });

  test("an email that is not a member is refused (CL-6)", async ({ page }) => {
    await requestCode(page, "not-a-member@mashbak.test");
    await expect(page).toHaveURL(/\/en\/login\?error=notfound$/);
    await expect(loginError(page, site.en.login.notFound)).toBeVisible();
  });
});

test("demo admin opens the admin overview and signs out", async ({ page, isMobile }) => {
  await demoSignIn(page, "en", "admin");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "Admin" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await page.goto("/en/admin");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fadmin$/); // R23: the return path is kept
});

test("Mashbakni has exactly one entry per device (C3)", async ({ page }) => {
  await demoSignIn(page, "ar", "member");
  await expect(page.getByTestId("mashbakni-entry").filter({ visible: true })).toHaveCount(1);
});

// A ref callback that is a new function on every render makes Next's <Link> stop and start watching the link
// (IntersectionObserver) on every render and schedule its prefetch again. Found 11 Nov 2026: webkit-mobile runs took
// 4 to 10 times longer. A plain tab is the reference, so the test does not depend on how often Next itself watches a link.
test("the Mashbakni button's link is watched for prefetch as often as a plain tab, not on every render", async ({ page }) => {
  await page.addInitScript(() => {
    const seen = new WeakMap<Element, number>();
    const observe = IntersectionObserver.prototype.observe;
    IntersectionObserver.prototype.observe = function (this: IntersectionObserver, el: Element) {
      seen.set(el, (seen.get(el) ?? 0) + 1);
      return observe.call(this, el);
    };
    Object.assign(window, { __watched: (el: Element) => seen.get(el) ?? 0 });
  });
  await page.setViewportSize({ width: 390, height: 844 }); // the bottom bar, where the button itself is the link
  await demoSignIn(page, "en", "member");
  const bar = page.getByRole("navigation", { name: shell.en.home, exact: true });
  const tab = (k: "home" | "jobs" | "members" | "events" | "mashbakni") => bar.getByRole("link", { name: shell.en[k], exact: true });
  for (const k of ["jobs", "members", "home"] as const) { // each move renders the bar again
    await tab(k).click();
    await expect(tab(k)).toHaveAttribute("aria-current", "page");
  }
  const watched = (k: "events" | "mashbakni") =>
    tab(k).evaluate((el) => (window as unknown as { __watched: (el: Element) => number }).__watched(el));
  const plain = await watched("events");
  expect(plain).toBeGreaterThan(0);
  expect(await watched("mashbakni")).toBe(plain);
});

test("the one-letter language switch is in the top bar (replaces CL-4, 10 Nov 2026)", async ({ page }) => {
  await page.goto("/ar");
  await expect(page.locator("header [data-testid='language-mini']")).toBeVisible();
  // closed: only the current letter; a tap opens the other two
  await expect(page.locator("header [data-testid='language-mini'] button")).toHaveCount(1);
  await page.locator("header [data-testid='language-mini']").getByRole("button", { name: "العربية" }).click();
  await page.locator("header [data-testid='language-mini']").getByRole("button", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en$/);
});

for (const path of ["/ar", "/en", "/he", "/ar/login"]) {
  test(`no horizontal overflow on ${path} (CL-17)`, async ({ page }) => {
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  });
}

test("no horizontal overflow on the member and admin shells (CL-17)", async ({ page }) => {
  for (const [as, path] of [["member", "/ar/app"], ["admin", "/ar/admin"]] as const) {
    await page.context().clearCookies();
    await demoSignIn(page, "ar", as);
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
