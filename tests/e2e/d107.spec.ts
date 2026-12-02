import { expect, test } from "@playwright/test";
import { createMember, e2eEmail, signInAs } from "./members";

// PLAN D107: a second field of work on the profile, and the community insights of the admin overview.

test.describe.serial("D107: second field and community insights", () => {
  let member: string, admin: string, id: string;

  test.beforeAll(async ({}, info) => {
    member = e2eEmail("d107", info, "member");
    admin = e2eEmail("d107", info, "admin");
    id = await createMember(member, { full_name_ar: `مجالان ${info.project.name}`, sector: null });
    await createMember(admin, { role: "admin" });
  });

  test("a member picks a second field, and other members see both", async ({ browser }, info) => {
    const page = await signInAs(browser, member);
    await page.goto("/ar/app/profile/edit/basics");
    const first = page.locator('select[name="sector"]');
    const second = page.getByTestId("sector-2");
    await expect(second).toBeVisible();
    const options = await first.locator("option").evaluateAll((os) => os.map((o) => ({ v: (o as HTMLOptionElement).value, l: o.textContent ?? "" })).filter((o) => o.v));
    expect(options.length).toBeGreaterThan(1);
    await first.selectOption(options[0].v);
    await second.selectOption(options[1].v);
    await page.screenshot({ path: `test-results/d107-fields-${info.project.name}.png`, fullPage: true });
    await page.locator('form button[type="submit"]').first().click();
    await page.waitForURL(/\/ar\/app\/profile(\?|$)/);
    await page.context().close();

    const other = await signInAs(browser, admin);
    await other.goto(`/ar/app/members/${id}`);
    const meta = other.getByTestId("member-meta");
    await expect(meta).toContainText(options[0].l.trim());
    await expect(meta).toContainText(options[1].l.trim());
    await other.context().close();
  });

  test("the admin overview shows the community insights, without names", async ({ browser }, info) => {
    const page = await signInAs(browser, admin);
    await page.goto("/ar/admin");
    const box = page.getByTestId("community-insights");
    await expect(box).toBeVisible();
    await expect(box).toContainText("ملامح المجتمع");
    for (const t of ["insight-fields", "insight-goals", "insight-challenges", "insight-help", "insight-jobs", "insight-regions", "insight-profile", "insight-mentors"]) await expect(page.getByTestId(t)).toBeVisible();
    await expect(box).not.toContainText(`مجالان ${info.project.name}`);
    await box.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/d107-insights-${info.project.name}.png`, fullPage: true });
    await page.context().close();
  });
});
