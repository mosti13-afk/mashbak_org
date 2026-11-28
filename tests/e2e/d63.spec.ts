import { expect, test } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, sql } from "./db";

// PLAN D63 (Mostafa, 14 Nov 2026): spam in the contact messages (mark one, or all from one name; a name marked three
// times is filed on arrival and nobody is mailed; restore; delete all), the video poster taken from the video, and
// the phone interview step on the "we received your application" page.
const R = adminJson.ar.messages;
const say = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

test.beforeEach(clearRateLimits);

test("spam: all from one name leave the inbox, the next one from that name is filed without any mail, restore and delete", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const mark = `${test.info().project.name}-${Date.now()}`;
  const name = `Robert ${mark}`;
  for (let i = 0; i < 3; i++) {
    await sql("insert into contact_messages (name, email, subject, message, locale) values ($1, $2, 'Offer', $3, 'en')", [name, `spam${i}-${mark}@mashbak.test`, `Buy now ${mark} ${i}`]);
  }
  await sql("insert into contact_messages (name, email, subject, message, locale) values ($1, $2, 'Question', $3, 'ar')", [`Real ${mark}`, `real-${mark}@mashbak.test`, `Hello ${mark}`]);
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);

  await page.goto("/ar/admin/messages");
  const cards = page.getByTestId("contact-message");
  await expect(cards.filter({ hasText: `Buy now ${mark}` })).toHaveCount(3);
  // A name with one message offers "spam" only; a name with three offers "all from this name" too
  await expect(cards.filter({ hasText: `Hello ${mark}` }).getByTestId("spam-all")).toHaveCount(0);
  const first = cards.filter({ hasText: `Buy now ${mark} 0` });
  await expect(first.getByTestId("spam-all")).toContainText(say(R.spamAll, { name, n: 3 }));
  await first.getByTestId("spam-all").getByRole("button").click();
  await expect(page).toHaveURL(/\/ar\/admin\/messages\?spam=3$/);
  await expect(page.getByText(say(R.spamNotice, { n: 3 }))).toBeVisible();
  await expect(cards.filter({ hasText: `Buy now ${mark}` })).toHaveCount(0);
  await expect(cards.filter({ hasText: `Hello ${mark}` })).toHaveCount(1);

  // A visitor writes under the same name: the usual thank you, the message is filed as spam, and nobody is mailed
  const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const visitor = await ctx.newPage();
  const from = `spam-new-${mark}@mashbak.test`;
  await visitor.goto("/en/contact");
  await visitor.locator('input[name="name"]').fill(name);
  await visitor.locator('input[name="email"]').fill(from);
  await visitor.locator('textarea[name="message"]').fill(`Buy again ${mark}`);
  await visitor.getByRole("button", { name: site.en.contact.send }).click();
  await expect(visitor).toHaveURL(/\/en\/contact\?ok=1$/);
  await ctx.close();
  expect(await sql("select spam_at is not null as spam, spam_auto from contact_messages where email = $1", [from])).toEqual([{ spam: true, spam_auto: true }]);
  expect(await sql("select 1 from message_log where recipient = $1 or reply_to = $1", [from])).toHaveLength(0);

  // The Spam list: four messages, the new one marked "filed automatically"; one comes back to the inbox
  await page.getByTestId("tabs").getByRole("link", { name: R.spamTab }).click();
  await expect(page).toHaveURL(/\/ar\/admin\/messages\?box=spam$/);
  await expect(page.getByTestId("spam-head")).toContainText(R.spamHint);
  await expect(cards.filter({ hasText: mark })).toHaveCount(4);
  await expect(cards.filter({ hasText: `Buy again ${mark}` })).toContainText(R.auto);
  await cards.filter({ hasText: `Buy now ${mark} 2` }).getByRole("button", { name: R.notSpam }).click();
  await expect(page).toHaveURL(/box=spam&restored=1$/);
  await expect(cards.filter({ hasText: mark })).toHaveCount(3);

  // Delete all spam, behind the dialog
  await page.getByTestId("spam-head").getByRole("button", { name: R.deleteSpam }).click();
  await page.getByRole("dialog").getByRole("button", { name: R.deleteSpam }).click();
  await expect(page).toHaveURL(/box=spam&deleted=\d+$/);
  await expect(page.getByText(R.noSpam)).toBeVisible();
  expect(await sql("select 1 from contact_messages where spam_at is not null")).toHaveLength(0);
  expect(await sql("select 1 from contact_messages where message like $1", [`%${mark}%`])).toHaveLength(2); // the real one and the restored one
  await sql("delete from contact_messages where message like $1", [`%${mark}%`]);
});

test("the video poster on the About page is a frame of the video", async ({ page }) => {
  await page.goto("/ar/about");
  const video = page.locator('video[src="/videos/mashbek-intro.mp4"]');
  await expect(video).toHaveCount(1);
  await expect(video).toHaveAttribute("poster", "/media/home/video-poster-960.webp");
  expect((await page.request.get("/media/home/video-poster-960.webp")).headers()["content-type"]).toContain("image/webp");
});
