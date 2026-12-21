import { expect, test } from "@playwright/test";
import pages from "../../src/i18n/messages/site-pages.json";

// /how-many-clicks («كم كبسة لتكتب اسمك؟», Mustafa 21 Dec 2026): the campaign keypad as a site page.

test.describe("how many presses to type your name", () => {
  test("opens with the example, counts real presses and starts over", async ({ page }) => {
    await page.goto("/ar/how-many-clicks");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const result = page.getByTestId("keypad-result");
    await expect(result).toContainText("مشبكني: 16 كبسة");
    await expect(result).toContainText(pages.ar.clicks.yourTurn);
    // م (8 five times), then a pause and ص (4 three times)
    const key = (k: string) => page.locator(`[data-key="${k}"]`);
    for (let i = 0; i < 5; i++) await key("8").click();
    await expect(result).toHaveText("م: 5 كبسات");
    await expect(page.getByTestId("keypad-letters").locator("span")).toHaveCount(5);
    await page.waitForTimeout(1200);
    for (let i = 0; i < 3; i++) await key("4").click();
    await expect(result).toHaveText("مص: 8 كبسات");
    await page.getByRole("button", { name: pages.ar.clicks.del }).click(); // the deleted letter's presses come off
    await expect(result).toHaveText("م: 5 كبسات");
    await page.getByRole("button", { name: pages.ar.clicks.clear }).click();
    await expect(result).toHaveText(pages.ar.clicks.prompt);
  });

  test("the keyboard's number keys type too, and the conference link goes to the application", async ({ page }) => {
    await page.goto("/en/how-many-clicks");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(pages.en.clicks.title);
    await page.locator('[data-key="2"]').waitFor();
    await expect(async () => {
      await page.keyboard.press("2");
      await expect(page.getByTestId("keypad-result")).toHaveText(/^ب: 1 press$/, { timeout: 500 });
    }).toPass();
    await expect(page.getByTestId("keypad-cta")).toHaveAttribute("href", "/en/application?for=conference");
  });

  test("a press during the demo starts the visitor's own word", async ({ page }) => {
    await page.goto("/ar/how-many-clicks");
    await page.getByTestId("keypad-demo").click();
    await expect(page.getByTestId("keypad-result")).toContainText("مش");
    await page.locator('[data-key="2"]').click();
    await expect(page.getByTestId("keypad-result")).toHaveText("ب: كبسة واحدة");
    await page.waitForTimeout(1500); // the stopped demo adds nothing later
    await expect(page.getByTestId("keypad-result")).toHaveText("ب: كبسة واحدة");
  });

  test("every key has a name for screen readers", async ({ page }) => {
    await page.goto("/he/how-many-clicks");
    await expect(page.locator("[data-key]")).toHaveCount(12);
    await expect(page.locator('[data-key="3"]')).toHaveAttribute("aria-label", "מקש 3: ا أ إ آ ى ؤ ئ ء");
    await expect(page.locator('[data-key="0"]')).toHaveAttribute("aria-label", "מקש 0: רווח");
  });

  test("fits the device: on a phone the screen and all twelve keys are in the first screen, on a tablet and desktop the whole phone", async ({ page }) => {
    for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/ar/how-many-clicks");
      for (const k of ["1", "#", "0"]) {
        const box = (await page.locator(`[data-key="${k}"]`).boundingBox())!;
        expect(box.y + box.height, `key ${k} at ${width}px`).toBeLessThanOrEqual(height);
        expect(box.x >= 0 && box.x + box.width <= width, `key ${k} inside at ${width}px`).toBe(true);
      }
      const lcd = (await page.locator("canvas").first().boundingBox())!;
      expect(lcd.y, `screen at ${width}px`).toBeGreaterThan(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no overflow at ${width}px`).toBe(true);
    }
  });

  test("on a phone the join bar stays away and the buttons fit", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/ar/how-many-clicks");
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(500);
    await expect(page.locator("div.fixed.bottom-0 a.btn")).toHaveCount(0);
    for (const b of await page.getByTestId("keypad-game").locator(".btn").all()) {
      expect(await b.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    }
  });

  test("a press plays its tone, with the audio started by the first touch and nothing blocked by the CSP", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.addInitScript(() => {
      const w = window as unknown as { __tones: number };
      w.__tones = 0;
      const make = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function (this: AudioContext) { w.__tones++; return make.call(this); };
    });
    await page.goto("/ar/how-many-clicks");
    const silent = page.waitForResponse((r) => r.url().endsWith("/media/how-many-clicks/silence.wav"));
    await page.locator('[data-key="2"]').click();
    expect((await silent).status()).toBeLessThan(400);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __tones: number }).__tones)).toBe(2); // two DTMF frequencies
    expect(errors).toEqual([]);
  });
});
