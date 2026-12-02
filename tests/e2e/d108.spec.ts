import { expect, test } from "@playwright/test";
import { createMember, e2eEmail, signInAs } from "./members";

// PLAN D108: a member switches on «أبحث عن مرشد أو مرشدة» in the private part of the profile; the team sees who asked
// on the admin Members page, and other members see nothing.

test.describe.serial("D108: looking for a mentor", () => {
  let member: string, admin: string, id: string, name: string;

  test.beforeAll(async ({}, info) => {
    member = e2eEmail("d108", info, "member");
    admin = e2eEmail("d108", info, "admin");
    name = `باحثة عن إرشاد ${info.project.name}`;
    id = await createMember(member, { full_name_ar: name });
    await createMember(admin, { role: "admin" });
  });

  test("the member switches it on in «ما أبحث عنه»", async ({ browser }, info) => {
    const page = await signInAs(browser, member);
    await page.goto("/ar/app/profile/edit/looking");
    const box = page.getByTestId("mentee-request");
    await expect(box).toContainText("أبحث عن مرشد أو مرشدة");
    await box.locator("label").click();
    await expect(box.locator('input[name="mentee_request"]')).toBeChecked();
    await page.screenshot({ path: `test-results/d108-toggle-${info.project.name}.png` });
    await page.locator('form button[type="submit"]').first().click();
    await page.waitForURL(/\/ar\/app\/profile(\?|$)/);
    await page.goto("/ar/app/profile/edit/looking");
    await expect(page.locator('input[name="mentee_request"]')).toBeChecked();
    await page.context().close();
  });

  test("the admin sees who asked; the member's public page says nothing", async ({ browser }, info) => {
    const page = await signInAs(browser, admin);
    await page.goto("/ar/admin/members");
    const list = page.getByTestId("mentee-requests");
    await expect(list).toContainText("يبحثون عن إرشاد");
    await expect(list).toContainText(name);
    await list.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/d108-admin-${info.project.name}.png` });
    await page.goto(`/ar/app/members/${id}`);
    await expect(page.locator("main")).not.toContainText("أبحث عن مرشد");
    await page.context().close();
  });
});
