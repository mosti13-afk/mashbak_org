import { expect, test, type Page } from "@playwright/test";
import { clearRateLimits, sql } from "./db";
import { expectNoOverflow } from "./members";

// PLAN D71 (Mostafa, 15 Nov 2026): "the event when we upload a photo ... whether vertical, horizontal, whatever size
// it is, make it fit". The photo is stored whole (before: cut to 1600 x 900) and shown whole (before: cut to 2:1).

test.beforeEach(clearRateLimits);

const photo = (page: Page) => page.getByTestId("event-cover-photo");
/** What the visitor sees of the photo: its own proportions, how it is fitted and how tall it stands. */
const seen = (page: Page) => photo(page).evaluate((img: HTMLImageElement) => {
  const box = img.getBoundingClientRect();
  return { natural: [img.naturalWidth, img.naturalHeight], fit: getComputedStyle(img).objectFit, width: Math.round(box.width), height: Math.round(box.height), view: window.innerWidth };
});

test("a vertical poster uploaded for an event is stored and shown whole, on a phone and on a wide screen", async ({ page }) => {
  const [{ id }] = await sql<{ id: string }>(
    `insert into events (title, description, location, starts_at, ends_at, status)
     values ($1::jsonb, '{}'::jsonb, '{}'::jsonb, now() + interval '12 days', now() + interval '12 days 2 hours', 'published') returning id`,
    [JSON.stringify({ ar: `فعالية D71 ${test.info().project.name} ${Date.now()}`, en: "D71", he: "D71" })],
  );
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
  await page.goto(`/ar/admin/events/${id}?tab=details`);
  const uploaded = page.waitForResponse((r) => r.url().includes("/api/upload/event-cover") && r.request().method() === "POST");
  await page.getByTestId("cover-input").setInputFiles("tests/fixtures/uploads/poster.jpg");
  expect((await uploaded).status()).toBe(200);
  // The admin's preview shows the poster in its own proportions too
  const preview = page.locator('img[src*="/api/media/event/"]').first();
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalHeight > img.naturalWidth && getComputedStyle(img).objectFit === "contain")).toBe(true);

  for (const path of [`/ar/events/${id}`, `/ar/app/events/${id}`]) {
    await page.goto(path);
    await expect(photo(page)).toBeVisible();
    await expect.poll(async () => (await seen(page)).natural[0]).toBeGreaterThan(0);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const s = await seen(page);
      // Stored whole: 1080 x 1920 kept its 9:16 shape, not a 1600 x 900 cut. With srcset (PERF-02, 16 Nov 2026) the
      // browser reports the natural size divided by the chosen copy's density, so the shape is what is checked.
      expect(Math.abs(s.natural[1] / s.natural[0] - 1600 / 900), `${path} at ${width}`).toBeLessThan(0.02);
      expect(s.fit).toBe("contain");
      // The event's name stays in sight under it: no taller than 60% of the window, at most 640 px
      expect(s.height).toBeLessThanOrEqual(Math.min(640, Math.ceil(844 * 0.6)) + 1);
      expect(s.width).toBeLessThanOrEqual(width);
    }
    await expectNoOverflow(page, [360, 390, 1440]);
  }
});

test("a wide photo fills the width of the event page as before", async ({ page }) => {
  const [{ id }] = await sql<{ id: string }>(
    `insert into events (title, description, location, starts_at, ends_at, status)
     values ($1::jsonb, '{}'::jsonb, '{}'::jsonb, now() + interval '13 days', now() + interval '13 days 2 hours', 'published') returning id`,
    [JSON.stringify({ ar: `فعالية D71 أفقية ${test.info().project.name} ${Date.now()}`, en: "D71 wide", he: "D71 wide" })],
  );
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
  await page.goto(`/ar/admin/events/${id}?tab=details`);
  const uploaded = page.waitForResponse((r) => r.url().includes("/api/upload/event-cover") && r.request().method() === "POST");
  await page.getByTestId("cover-input").setInputFiles("tests/fixtures/uploads/photo.jpg");
  expect((await uploaded).status()).toBe(200);
  await page.goto(`/ar/events/${id}`);
  await expect(photo(page)).toBeVisible();
  await expect.poll(async () => (await seen(page)).natural[0]).toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 844 });
  const s = await seen(page);
  expect(Math.abs(s.natural[0] / s.natural[1] - 1600 / 1067)).toBeLessThan(0.02); // 3000 x 2000, whole (shape: see above)
  // The photo spans its frame, shown whole (contain). The frame starts at 16:10 so the page does not jump while the
  // photo loads (PERF-03), then takes the photo's own shape, so no band or corner shows around it (Mostafa, 15 Dec 2026).
  await expect(page.getByTestId("event-cover")).toHaveAttribute("data-fit", "photo");
  const frame = (await page.getByTestId("event-cover").boundingBox())!;
  expect(Math.abs(s.width - Math.round(frame.width))).toBeLessThanOrEqual(1);
  expect(Math.abs(s.height - Math.round(frame.height))).toBeLessThanOrEqual(1);
  expect(s.fit).toBe("contain");
  expect(Math.abs(frame.width / frame.height - 3 / 2)).toBeLessThan(0.02);
});
