import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import pages from "../../src/i18n/messages/site-pages.json";

// /attending («رح أكون هناك», Mustafa 29 Dec 2026): the story card with the visitor's photo on their first phone.
const PHOTO = "public/media/how-many-clicks/og.jpg";
const S = pages.ar.attending;

async function open(page: Page, path = "/ar/attending") {
  await page.goto(path);
  await expect(page.getByTestId("attend-canvas")).toHaveAttribute("data-ready", "true");
}
const pixels = (page: Page) => page.getByTestId("attend-canvas").evaluate((c) => (c as HTMLCanvasElement).toDataURL("image/jpeg", 0.5));

test.describe("the «رح أكون هناك» card", () => {
  test("asks for a photo first, then saves a 1080 x 1920 card, and never sends the photo", async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (r) => { if (r.method() !== "GET" && (r.postDataBuffer()?.length ?? 0) > 10_000) posts.push(r.url()); });
    await open(page);
    await page.getByTestId("attend-save").click({ force: true });  // aria-disabled, but a tap says what is missing
    await expect(page.getByTestId("attend-message")).toHaveText(S.needPhoto);
    const empty = await pixels(page);
    await page.getByTestId("attend-file").setInputFiles(PHOTO);
    await expect(page.getByTestId("attend-add")).toHaveText(S.changePhoto);
    await expect.poll(() => pixels(page)).not.toBe(empty);
    const download = page.waitForEvent("download");
    await page.getByTestId("attend-save").click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe("mashbak-2027-story.jpg");
    const src = `data:image/jpeg;base64,${readFileSync(await saved.path()).toString("base64")}`;
    expect(await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); return [i.width, i.height]; }, src)).toEqual([1080, 1920]);
    await expect(page.getByTestId("attend-message")).toHaveText(S.done);
    expect(posts).toEqual([]);
  });

  test("every phone can be chosen and changes the card", async ({ page }) => {
    await open(page);
    const phones = page.locator('[data-testid^="attend-phone-"]');
    await expect(phones).toHaveCount(20);
    let last = "";
    for (const phone of await phones.all()) {
      await phone.click();
      await expect(phone).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => pixels(page)).not.toBe(last);
      last = await pixels(page);
    }
    await expect(page.getByTestId("attend-message")).toBeEmpty();
  });

  test("shares through the device's sheet, and saves where there is none", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { shared: string[] };
      w.shared = [];
      navigator.canShare = () => true;
      navigator.share = async (d) => { w.shared.push(`${d?.files?.[0]?.name} ${d?.files?.[0]?.type}`); };
    });
    await open(page);
    await page.getByTestId("attend-file").setInputFiles(PHOTO);
    await expect(page.getByTestId("attend-add")).toHaveText(S.changePhoto);
    await page.getByTestId("attend-share").click();
    await expect(page.getByTestId("attend-message")).toHaveText(S.done);
    expect(await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual(["mashbak-2027-story.jpg image/jpeg"]);
    await page.evaluate(() => { navigator.canShare = () => false; });
    const download = page.waitForEvent("download");
    await page.getByTestId("attend-share").click();
    await download;
    await expect(page.getByTestId("attend-message")).toHaveText(S.shareSaved);
  });

  test("fits every width in the three languages, and leads to the events", async ({ page }) => {
    for (const locale of ["ar", "en", "he"] as const) for (const width of [360, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await open(page, `/${locale}/attending`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(pages[locale].attending.title);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${locale} ${width}`).toBe(true);
      await expect(page.getByTestId("attend-cta")).toHaveAttribute("href", new RegExp(`^/${locale}/events`));
    }
  });
});
