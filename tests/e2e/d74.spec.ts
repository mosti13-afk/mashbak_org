import { expect, test } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import { clearRateLimits } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D74 (Mostafa, 15 Nov 2026): "when you go to the member list, you don't see yourself ... I wanna see myself
// maybe at the bottom of the list". The member's own card stands under the list and opens the profile as members see it.
test.beforeEach(clearRateLimits);

test("a member sees their own card under the members list, and it opens their profile as others see it", async ({ browser }, info) => {
  const tag = `zs${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
  const email = e2eEmail("d74", info, tag);
  const id = await createMember(email, { full_name_ar: `${tag} أنا`, headline: "Finance Manager", company: "Teva", city: "حيفا" });
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/members");
  // Not among the others, and once under them
  await expect(page.getByTestId("member-list").locator("a.row", { hasText: `${tag} أنا` })).toHaveCount(0);
  const self = page.getByTestId("member-self").locator("a.row");
  await expect(self).toHaveCount(1);
  await expect(self).toContainText(`${tag} أنا`);
  await expect(self.getByTestId("person-you")).toHaveText(guidance.ar.find.you);
  await expect(self.getByTestId("person-role")).toHaveText("Finance Manager");
  const list = (await page.getByTestId("member-list").boundingBox())!;
  expect((await self.boundingBox())!.y).toBeGreaterThanOrEqual(list.y + list.height);
  await expectNoOverflow(page, [360, 390, 1440]);
  // A search lists other people only
  await page.goto("/ar/app/members?q=Teva");
  await expect(page.getByTestId("member-self")).toHaveCount(0);
  await page.goto("/ar/app/members");
  await self.click();
  await expect(page).toHaveURL(new RegExp(`/ar/app/members/${id}\\?preview=1$`));
  await expect(page.getByTestId("profile-preview")).toBeVisible();
  await page.context().close();
});
