import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import pages from "../../src/i18n/messages/site-pages.json";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// /attending («رح أكون هناك», Mustafa 29 Dec 2026): the story card with the visitor's photo on their first phone.
const PHOTO = "public/media/how-many-clicks/og.jpg";
const S = pages.ar.attending;

async function open(page: Page, path = "/ar/attending") {
  await page.goto(path);
  await expect(page.getByTestId("attend-canvas")).toHaveAttribute("data-ready", "true");
}
const pixels = (page: Page) => page.getByTestId("attend-canvas").evaluate((c) => (c as HTMLCanvasElement).toDataURL("image/jpeg", 0.5));

test.describe("the «رح أكون هناك» card", () => {
  test.use({ serviceWorkers: "block" }); // the site's worker answers later pictures itself, past page.route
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
    await expect(page.getByTestId("attend-message")).toHaveText(S.saved);
    // Where an in-app browser ignores the download, a long press on the finished card saves it
    await expect(page.getByTestId("attend-finished")).toHaveAttribute("src", /^data:image\/jpeg/);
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

  test("a second tap on share while the sheet is open does nothing, and a tap that came too late asks for another", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { calls: number; close: () => void };
      w.calls = 0;
      navigator.canShare = () => true;
      navigator.share = () => { w.calls++; return new Promise((_, no) => { w.close = () => no(new DOMException("", "NotAllowedError")); }); };
    });
    const downloads: string[] = [];
    page.on("download", (d) => downloads.push(d.suggestedFilename()));
    await open(page);
    await page.getByTestId("attend-file").setInputFiles(PHOTO);
    await expect(page.getByTestId("attend-add")).toHaveText(S.changePhoto);
    await page.getByTestId("attend-share").dblclick();
    await expect.poll(() => page.evaluate(() => (window as unknown as { calls: number }).calls)).toBe(1);
    await page.getByTestId("attend-share").click();
    expect(await page.evaluate(() => (window as unknown as { calls: number }).calls)).toBe(1);
    await page.evaluate(() => (window as unknown as { close: () => void }).close());
    await expect(page.getByTestId("attend-message")).toHaveText(S.shareAgain);
    expect(downloads).toEqual([]);
  });

  test("a phone still loading belongs on the saved card, and a failed one leaves no stale message", async ({ page }) => {
    let let6600: () => void = () => {};
    const wait = new Promise<void>((go) => { let6600 = go; });
    await page.route("**/attending/phones/nokia-n95.webp", (r) => r.abort());
    await page.route("**/attending/phones/nokia-6600.webp", async (r) => { await wait; await r.continue(); });
    await open(page);
    await page.getByTestId("attend-file").setInputFiles(PHOTO);
    await expect(page.getByTestId("attend-add")).toHaveText(S.changePhoto);
    await page.getByTestId("attend-phone-nokia-n95").click();
    await expect(page.getByTestId("attend-message")).toHaveText(S.phoneFailed);
    await expect(page.getByTestId("attend-phone-nokia-3310")).toHaveAttribute("aria-pressed", "true");
    const before = await pixels(page);
    await page.getByTestId("attend-phone-nokia-6600").click();
    await expect(page.getByTestId("attend-message")).toBeEmpty();
    await expect(page.getByTestId("attend-phone-nokia-6600")).toHaveAttribute("aria-pressed", "true");
    let saved = false;
    const download = page.waitForEvent("download").then((d) => { saved = true; return d; });
    await page.getByTestId("attend-save").click();
    await page.waitForTimeout(400);
    expect(saved).toBe(false);
    let6600();
    await download;
    await expect.poll(() => pixels(page)).not.toBe(before);
    await expect(page.getByTestId("attend-finished")).toBeVisible();
    await page.getByTestId("attend-phone-nokia-3310").click(); // the finished picture is of the old choice
    await expect(page.getByTestId("attend-finished")).toHaveCount(0);
  });

  test("when a first file fails, the advice to refresh stays", async ({ page }) => {
    await page.route("**/attending/strip.png", (r) => r.abort());
    await page.goto("/ar/attending");
    await expect(page.getByTestId("attend-message")).toHaveText(S.loadFailed);
    await page.getByTestId("attend-file").setInputFiles(PHOTO);
    await expect(page.getByTestId("attend-add")).toHaveText(S.changePhoto);
    await page.getByTestId("attend-save").click();
    await expect(page.getByTestId("attend-message")).toHaveText(S.loadFailed);
  });

  test("a second finger does not make the photo jump", async ({ page }) => {
    await open(page);
    await page.getByTestId("attend-file").setInputFiles(PHOTO);
    await expect(page.getByTestId("attend-add")).toHaveText(S.changePhoto);
    const send = (type: string, pointerId: number, dx: number) => page.getByTestId("attend-screen").evaluate((el, [t, id, x]) => {
      (el as HTMLElement).setPointerCapture = () => {};
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new window.PointerEvent(t as string, { bubbles: true, pointerId: id as number, clientX: r.left + (x as number), clientY: r.top + 5 }));
    }, [type, pointerId, dx] as const);
    await send("pointerdown", 1, 5);
    const start = await pixels(page);
    await send("pointerdown", 2, 60);
    await send("pointermove", 2, 90);
    await send("pointermove", 1, 5);
    await page.waitForTimeout(200);
    expect(await pixels(page)).toBe(start);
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

  test("the conference's event page leads a registered member to it, and Home does not", async ({ browser }, info) => {
    const email = e2eEmail("attend", info, "guest");
    const id = await createMember(email);
    const [ev] = await sql<{ id: string }>(
      `insert into events (title, location, starts_at, ends_at, status, snake_game) values ('{"ar":"المؤتمر","en":"Conference"}', '{"ar":"الناصرة"}', now() + interval '20 days', now() + interval '20 days 6 hours', 'published', true) returning id`);
    try {
      const page = await signInAs(browser, email);
      await page.goto(`/ar/app/events/${ev.id}`);
      await expect(page.getByTestId("snake-card")).toBeVisible();
      await expect(page.getByTestId("attend-card")).toHaveCount(0); // not registered yet
      await sql("insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [ev.id, id]);
      await page.goto("/ar/app");
      await expect(page.getByTestId("home-week")).toBeVisible();
      await expect(page.locator('a[href*="/attending"]')).toHaveCount(0);
      await page.goto(`/ar/app/events/${ev.id}`);
      await expect(page.getByTestId("attend-card")).toBeVisible();
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/event-${info.project.name}.png`, fullPage: true });
      await page.getByTestId("attend-card-open").click();
      await expect(page).toHaveURL(/\/ar\/attending$/);
    } finally {
      await sql("delete from events where id = $1", [ev.id]);
    }
  });
});
