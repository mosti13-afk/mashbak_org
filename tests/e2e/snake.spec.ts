import { expect, test } from "@playwright/test";
import pages from "../../src/i18n/messages/site-pages.json";

// /snake (Mustafa 21 Dec 2026): Snake on the old phone, open to everyone; a visitor's run stays off the members' board.

test.describe("snake on the old phone", () => {
  test("a visitor plays a round that ends on the wall, off the board, and is shown the way in", async ({ page }) => {
    await page.goto("/ar/snake");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(pages.ar.snake.title);
    await page.locator('[data-key="5"]').waitFor();
    await expect(async () => {
      await page.keyboard.press("Space");
      await expect(page.getByTestId("snake-start")).toHaveText(pages.ar.snake.pause, { timeout: 500 });
    }).toPass();
    // Nobody turns: the snake runs into the wall within a few seconds.
    await expect(page.getByTestId("snake-result")).toContainText(pages.ar.snake.unranked, { timeout: 15_000 });
    await expect(page.getByTestId("snake-start")).toHaveText(pages.ar.snake.again);
    await expect(page.getByTestId("snake-login")).toHaveAttribute("href", "/ar/login?next=%2Far%2Fapp%2Fsnake");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test("with no game running the arrows scroll the page and start nothing", async ({ page }) => {
    await page.goto("/ar/snake");
    await page.locator('[data-key="5"]').waitFor();
    await page.waitForTimeout(500);
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(300);
    await expect(page.getByTestId("snake-start")).toHaveText(pages.ar.snake.start);
  });

  test("the keys pause and resume", async ({ page }) => {
    await page.goto("/en/snake");
    const start = page.getByTestId("snake-start");
    await page.locator('[data-key="5"]').waitFor();
    await expect(async () => {
      await page.locator('[data-key="5"]').click();
      await expect(start).toHaveText(pages.en.snake.pause, { timeout: 500 });
    }).toPass();
    await page.locator('[data-key="5"]').click();
    await expect(start).toHaveText(pages.en.snake.resume);
    await page.locator('[data-key="8"]').click(); // a turn resumes the game
    await expect(start).toHaveText(pages.en.snake.pause);
  });
});
