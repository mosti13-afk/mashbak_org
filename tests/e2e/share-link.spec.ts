import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import careers from "../../src/i18n/messages/careers.json";
import member from "../../src/i18n/messages/member-area.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Share a job from a link (A5, Q27; docs/plans/M4.md decision 7, task A2.7). The preview reads the Greenhouse job
// 1001 of the fixture board "e2e-mashbak"; each project shares its own link (a ?p= query) so runs never collide.
const S = member.ar.share;
const J = member.ar.jobs;
const K = careers.ar.share;

test("a member pastes a job link, fetches the details, publishes, and a second share lands on the same job (A5)", async ({ browser }, info) => {
  const link = `https://boards.greenhouse.io/e2e-mashbak/jobs/1001?p=${info.project.name}`;
  await sql("update jobs set is_open = false where external_url = $1", [link]);
  const email = e2eEmail("sharelink", info, "member");
  await createMember(email);
  const page = await signInAs(browser, email);

  await page.goto("/ar/app/jobs/new");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const input = page.getByLabel(S.link);
  await expect(input).toHaveAttribute("type", "url");
  await expect(input).toHaveAttribute("inputmode", "url");
  await expect(input).toHaveAttribute("dir", "ltr");
  expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  if (info.project.name !== "webkit-mobile") {
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  }
  await expectNoOverflow(page, [360, 390, 1440]);

  await input.fill(link);
  await page.getByRole("button", { name: S.fetch }).click();
  await expect(page.getByTestId("share-notice")).toHaveText(S.fetched);
  await expect(page.locator('input[name="title"]')).toHaveValue("E2E Frontend Developer");
  await expect(page.locator('textarea[name="description"]')).toHaveValue(/Build the Mashbak member app/);
  await expect(page.locator('input[name="company"]')).toHaveValue("E2E Mashbak");
  await expect(page.locator('input[name="external_url"]')).toHaveValue(link);
  await page.getByRole("button", { name: S.publish }).click();
  await expect(page).toHaveURL(/\/ar\/app\/jobs\/[0-9a-f-]{36}\?posted=1$/);
  const jobUrl = page.url().split("?")[0];
  await expect(page.locator("h1")).toHaveText("E2E Frontend Developer");
  await expect(page.locator("main")).toContainText("Build the Mashbak member app with React and TypeScript.");
  await expect(page.getByRole("link", { name: J.apply })).toHaveAttribute("href", link);
  const [row] = await sql<{ source: string; apply_url: string }>("select source, apply_url from jobs where external_url = $1 and is_open", [link]);
  expect(row).toEqual({ source: "link", apply_url: link });

  // The same link again: no duplicate, the member lands on the existing job with the notice.
  await page.goto("/ar/app/jobs/new");
  await page.getByLabel(S.link).fill(link);
  await page.getByRole("button", { name: S.fetch }).click();
  await expect(page.locator('input[name="title"]')).toHaveValue("E2E Frontend Developer");
  await page.getByRole("button", { name: S.publish }).click();
  await expect(page).toHaveURL(new RegExp(`${jobUrl.replace(/[/.]/g, "\\$&")}\\?exists=1$`));
  await expect(page.locator("main")).toContainText(K.exists);
  expect(await sql("select 1 from jobs where external_url = $1 and is_open", [link])).toHaveLength(1);

  // An unreadable link: the failed notice, and the manual fields still publish (as a member job).
  await page.goto("/ar/app/jobs/new");
  await page.getByLabel(S.link).fill("https://careers.example-unknown.com/jobs/1");
  await page.getByRole("button", { name: S.fetch }).click();
  await expect(page.getByTestId("share-notice")).toHaveText(S.failed);
  const manual = `E2E manual role ${info.project.name} ${Date.now()}`;
  await page.locator('input[name="title"]').fill(manual);
  await page.locator('input[name="company"]').fill("Acme");
  await page.locator('textarea[name="description"]').fill("A role written by hand after a failed fetch.");
  await page.getByRole("button", { name: S.publish }).click();
  await expect(page).toHaveURL(/\?posted=1$/);
  expect(await sql<{ source: string }>("select source from jobs where title = $1", [manual])).toEqual([{ source: "member" }]);

  // http:// is refused before any request.
  await page.goto("/ar/app/jobs/new");
  await page.getByLabel(S.link).fill("http://boards.greenhouse.io/e2e-mashbak/jobs/1001");
  await page.getByRole("button", { name: S.fetch }).click();
  await expect(page.getByTestId("share-notice")).toHaveText(K.url);
  await page.context().close();
});
