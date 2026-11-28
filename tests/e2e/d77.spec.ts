import { expect, test } from "@playwright/test";
import assistant from "../../src/i18n/messages/assistant.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D77 (Mostafa, 15 Nov 2026, five ideas for Mashbakni): the Mashbakni screen offers two more questions to start
// from: what a role is like, and how to change fields. The line "from my experience" on the profile was removed on
// 22 Nov 2026 (Mostafa: "remove"): not asked, not shown, not quoted; what members wrote stays in the database.
test.beforeEach(clearRateLimits);

test("\"from my experience\" is no longer asked on the profile or shown on the member page; an older answer is kept (Mostafa, 22 Nov 2026)", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
  const writer = e2eEmail("d77", info, `w${tag}`);
  const reader = e2eEmail("d77", info, `r${tag}`);
  const id = await createMember(writer, { full_name_ar: `كاتبة ${tag}`, headline: "Product Manager" });
  await createMember(reader);
  const text = `في إدارة المنتج، الإصغاء للعملاء أهم من أي أداة ${tag}.`;
  await sql("update profiles set role_insight = $2 where id = $1", [id, text]);

  const page = await signInAs(browser, writer);
  await page.goto("/ar/app/profile/edit/about");
  await expect(page.locator('form#edit [name="role_insight"]')).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(text);
  await page.locator("form#edit").getByRole("button", { name: /حفظ/ }).last().click();
  await expect(page).toHaveURL(/saved=about$/);
  expect((await sql<{ role_insight: string | null }>("select role_insight from profiles where id = $1", [id]))[0].role_insight).toBe(text);
  await page.context().close();

  const other = await signInAs(browser, reader);
  await other.goto(`/ar/app/members/${id}`);
  await expect(other.getByTestId("member-insight")).toHaveCount(0);
  await expect(other.locator("main")).not.toContainText(text);
  await expectNoOverflow(other, [360, 390, 1440]);
  await other.context().close();
});

test("the Mashbakni screen offers the role question and the career change question to start from", async ({ browser }, info) => {
  const email = e2eEmail("d77", info, `m${Date.now() % 1_000_000}`);
  await createMember(email);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/mashbakni");
  const starters = assistant.ar.chat.suggestions;
  expect(starters).toHaveLength(7); // the fourth asks for an About me since PLAN D95; the two of D77 are the last two
  for (const s of starters.slice(5)) await expect(page.getByRole("button", { name: s })).toBeVisible();
  await expectNoOverflow(page, [360, 390, 1440]);
  await page.context().close();
});
