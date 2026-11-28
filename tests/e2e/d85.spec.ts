import { expect, test } from "@playwright/test";
import admin from "../../src/i18n/messages/admin.json";
import { clearRateLimits } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D85: Admin > Events shows which Google account sends the calendar invites. In tests Google is not configured:
// the card names the account and says the project needs setup, with no connect button.
const C = admin.ar.events.calendar;

test.beforeEach(clearRateLimits);

test("the calendar card names the sending account and fits the phone", async ({ browser }, info) => {
  const me = e2eEmail("d85", info, `${Date.now() % 1_000_000}`);
  await createMember(me, { role: "admin" });
  const page = await signInAs(browser, me);
  await page.goto("/ar/admin/events");
  const card = page.getByTestId("calendar-card");
  await expect(card).toContainText(C.title);
  await expect(card).toContainText("mashbak@co-impact.org.il");
  await expect(card).toContainText(C.setup);
  await expect(card.getByTestId("calendar-connect")).toHaveCount(0);
  await expectNoOverflow(page, [390, 1440]);
  // A result from Google's page is shown in words
  await page.goto("/ar/admin/events?calendar=wrong_account");
  await expect(page.getByRole("alert").filter({ hasText: C.results.wrong_account })).toBeVisible();
  await page.context().close();
});
