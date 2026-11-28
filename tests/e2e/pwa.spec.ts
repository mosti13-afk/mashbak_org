import { expect, test } from "@playwright/test";
import pwa from "../../src/i18n/messages/pwa.json";
import shell from "../../src/i18n/messages/app-shell-navigation.json";
import { createMember, e2eEmail, signInAs } from "./members";

// PWA (spec 7.12, X4, A11; docs/plans/M5.md decision 17, task A2.4): manifest, service worker, offline page, install row.
// Chromium projects only: service workers under Playwright WebKit are unreliable (plan risk R8). Each test that needs a
// worker uses its own fresh context, so no worker carries over to other specs.

const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

test.beforeEach(({}, info) => {
  test.skip(info.project.name === "webkit-mobile", "service workers are not reliable under Playwright WebKit");
});

test("the manifest names the app, starts the member app standalone and lists its icons (7.12)", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({ name: pwa.ar.manifest.name, short_name: pwa.ar.manifest.shortName, start_url: "/app?source=pwa", display: "standalone", theme_color: "#0a476d" });
  for (const icon of m.icons as { src: string }[]) expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
});

test("the service worker is served uncached; the offline page is static", async ({ request }) => {
  const sw = await request.get("/sw.js");
  expect(sw.ok()).toBe(true);
  expect(sw.headers()["cache-control"]).toContain("no-cache");
  expect(sw.headers()["content-type"]).toContain("javascript");
  const off = await request.get("/offline.html");
  expect(off.ok()).toBe(true);
  expect(off.headers()["content-type"]).toContain("text/html");
});

test("after the first load the worker is active; offline navigations show the offline page in three languages", async ({ browser }) => {
  const use = test.info().project.use;
  const context = await browser.newContext({ baseURL: use.baseURL, viewport: use.viewport, userAgent: use.userAgent, isMobile: use.isMobile, hasTouch: use.hasTouch });
  try {
    const page = await context.newPage();
    await page.goto("/ar");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)).toBe("activated");
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    await page.goto("/ar/faq");
    for (const l of ["ar", "en", "he"] as const) {
      const block = page.locator(`section[lang="${l}"]`);
      await expect(block).toHaveAttribute("dir", l === "en" ? "ltr" : "rtl");
      await expect(block.locator("h1")).toHaveText(pwa[l].offline.title);
      await expect(block.getByRole("button", { name: pwa[l].offline.retry })).toBeVisible();
    }
    const { scroll, inner } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
    expect(scroll).toBeLessThanOrEqual(inner);

    await context.setOffline(false);
    await page.goto("/ar/faq");
    await expect(page.locator('section[lang="en"] h1')).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  } finally {
    await context.close();
  }
});

test("the install row shows the iPhone hint, and is absent once the app runs standalone (A11)", async ({ browser }, info) => {
  const email = e2eEmail("pwa", info, "a");
  await createMember(email, { locale: "ar" });
  const signedIn = await signInAs(browser, email);
  const storageState = await signedIn.context().storageState();
  await signedIn.context().close();
  const use = info.project.use;
  const label = shell.ar.acc.install;

  const iphone = await browser.newContext({ baseURL: use.baseURL, viewport: use.viewport, storageState, userAgent: IPHONE_UA, isMobile: use.isMobile, hasTouch: use.hasTouch });
  try {
    const page = await iphone.newPage();
    await page.goto("/ar/app/account");
    const row = page.getByTestId("install-row");
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: label }).click();
    await expect(row.getByRole("status")).toBeVisible();
  } finally {
    await iphone.close();
  }

  const installed = await browser.newContext({ baseURL: use.baseURL, viewport: use.viewport, storageState, userAgent: IPHONE_UA, isMobile: use.isMobile, hasTouch: use.hasTouch });
  try {
    await installed.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q: string) => (q.includes("display-mode: standalone") ? ({ ...real(q), matches: true, media: q } as MediaQueryList) : real(q));
    });
    const page = await installed.newPage();
    await page.goto("/ar/app/account");
    await page.waitForLoadState("networkidle"); // hydrated: the row would have appeared by now
    await expect(page.getByTestId("language-switcher")).toBeVisible();
    await expect(page.getByTestId("install-row")).toHaveCount(0);
  } finally {
    await installed.close();
  }
});
