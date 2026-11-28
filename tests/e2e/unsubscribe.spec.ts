import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import vars from "../../src/i18n/messages/notify-vars.json";
import { callCron } from "./cron";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow } from "./members";

// One-click unsubscribe from the digest email (CL-12, CL-17; docs/plans/M4.md decision 13, task B5): the link in the
// stored HTML opens the confirmation page, the button turns digest email off, the page has no overflow at 360 px and
// no serious axe findings. Phones only (mobile and webkit-mobile).
const U = vars.en.unsubscribe;

/** Same setup as digest.spec.ts (a spec cannot import another spec). */
async function digestMember(flow: string, info: Parameters<typeof e2eEmail>[1]) {
  const email = e2eEmail(flow, info, "m");
  const id = await createMember(email, { locale: "en", notify_prefs: {}, notify_email: true });
  const slug = `e2e-${flow}-${info.project.name}`.toLowerCase();
  await sql("delete from notify_once where key like $1", [`digest:%:${id}`]);
  await sql("delete from message_log where member_id = $1", [id]);
  await sql("delete from notifications where member_id = $1", [id]);
  await sql("delete from companies where slug = $1", [slug]);
  const [{ id: companyId }] = await sql<{ id: string }>("insert into companies (slug, name) values ($1, $2) returning id", [slug, `E2E Digest ${info.project.name}`]);
  await sql("insert into company_follows (member_id, company_id) values ($1, $2)", [id, companyId]);
  await sql("insert into jobs (title, company, company_id, source) values ($1, $2, $3, 'member')", [`E2E Digest Role ${info.project.name}`, `E2E Digest ${info.project.name}`, companyId]);
  return { id, email };
}

test("the digest email's unsubscribe link turns digest email off after confirming (CL-12)", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "phones only");
  const { id } = await digestMember("unsub", info);
  expect((await callCron("/api/cron/digest", { force: "1" })).status).toBe(200);
  const [{ html }] = await sql<{ html: string }>("select html from message_log where member_id = $1 and template = 'weekly_digest' and channel = 'email'", [id]);
  const url = html.match(/href="(http:\/\/localhost:3100\/en\/unsubscribe\?t=[A-Za-z0-9_.-]+)"/)?.[1];
  expect(url, "unsubscribe link in the email").toBeTruthy();

  await page.goto(url!);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText(U.body.replace("{category}", U.categories.digest))).toBeVisible();
  await expectNoOverflow(page, [360, 390]);
  if (info.project.name !== "webkit-mobile") {
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  }
  await page.getByRole("button", { name: U.confirm }).click();
  await expect(page.getByTestId("unsubscribe-done")).toHaveText(U.done.replace("{category}", U.categories.digest));
  const [{ prefs }] = await sql<{ prefs: { digest: { email: boolean }; news: { email: boolean } } }>("select notify_prefs as prefs from profiles where id = $1", [id]);
  expect(prefs.digest.email).toBe(false);
  expect(prefs.news.email).toBe(true);
  await expectNoOverflow(page, [360]);
});
