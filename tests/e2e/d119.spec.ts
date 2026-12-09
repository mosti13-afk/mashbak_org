import { expect, test } from "@playwright/test";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D119 (9 Dec 2026): the safe items from Fadi's review that show on screen.
test.beforeEach(clearRateLimits);

test("the About video has its transcript, closed until opened", async ({ page }) => {
  await page.goto("/ar/about");
  const t = page.getByTestId("video-transcript");
  await expect(t.locator("summary")).toHaveText(site.ar.about.transcriptTitle);
  await expect(t.getByText(site.ar.about.transcript[1])).toBeHidden();
  await t.locator("summary").click();
  await expect(t.getByText(site.ar.about.transcript[1])).toBeVisible();
  await expectNoOverflow(page, [390, 1440]);
  await page.goto("/he/about");
  await page.getByTestId("video-transcript").locator("summary").click();
  await expect(page.getByTestId("video-transcript")).toContainText(site.he.about.transcript[0]);
});

test("the join form shows the privacy notice above the submit button", async ({ page }) => {
  await page.goto("/he/application");
  const n = page.getByTestId("privacy-notice");
  await expect(n).toHaveText(site.he.application.notice);
  // Step 2 holds both; the notice comes before the submit button in the page
  const before = await n.evaluate((el) => {
    const submit = el.closest("form")?.querySelector('button[type="submit"]');
    return !!submit && !!(el.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(before).toBe(true);
});

test("an admin opening a member's CV is written to the audit log", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}`;
  const admin = e2eEmail("d119a", info, tag);
  await createMember(admin, { role: "admin" });
  const m = await createMember(e2eEmail("d119m", info, tag));
  await sql("update profiles set cv_url = 'https://example.com/cv.pdf' where id = $1", [m]);
  const rows = () => sql<{ actor: string }>("select actor from audit_log where action = 'cv.view' and detail->>'member' = $1", [m]);
  // a member is refused and nothing is written
  const other = await createMember(e2eEmail("d119o", info, tag));
  const mp = await signInAs(browser, (await sql<{ email: string }>("select email from profiles where id = $1", [other]))[0].email);
  expect((await mp.request.get(`/api/cv/member/${m}`, { maxRedirects: 0 })).status()).toBe(403);
  expect(await rows()).toHaveLength(0);
  await mp.context().close();
  const page = await signInAs(browser, admin);
  const res = await page.request.get(`/api/cv/member/${m}`, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  const adminId = (await sql<{ id: string }>("select id from profiles where email = $1", [admin]))[0].id;
  expect((await rows()).map((r) => r.actor)).toEqual([adminId]);
  await page.context().close();
});
