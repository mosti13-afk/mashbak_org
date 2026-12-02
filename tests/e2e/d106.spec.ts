import { expect, test } from "@playwright/test";
import { createMember, e2eEmail, signInAs } from "./members";

// PLAN D106: the تشبيك request form names what the asker's own profile lacks (photo, current role, help offers) and
// links to the part that holds the first one. The request still goes out.

const requestChat = "طلب تشبيك 20 دقيقة";

test.describe.serial("D106: profile hint on the تشبيك request form", () => {
  let thin: string, full: string, target: string;

  test.beforeAll(async ({}, info) => {
    thin = e2eEmail("d106", info, "thin");
    full = e2eEmail("d106", info, "full");
    const t = e2eEmail("d106", info, "target");
    await createMember(thin, { full_name_ar: `ناقص ${info.project.name}`, headline: null, help_offers: [], avatar_url: null });
    await createMember(full, { full_name_ar: `مكتمل ${info.project.name}`, headline: "مديرة منتج", help_offers: ["مراجعة سيرة ذاتية"], avatar_url: "/uploads/avatar-e2e.jpg" });
    target = await createMember(t, { full_name_ar: `هدف ${info.project.name}`, open_to_chats: true });
  });

  test("a member without photo, role and help offers sees them named, with a link to the profile part", async ({ browser }, info) => {
    const page = await signInAs(browser, thin);
    await page.goto(`/ar/app/members/${target}`);
    await page.locator("button:visible", { hasText: requestChat }).first().click();
    const dialog = page.locator("dialog[open]");
    const hint = dialog.getByTestId("chat-profile-hint");
    await expect(hint).toBeVisible();
    await expect(hint).toContainText("صورتك");
    await expect(hint).toContainText("ودورك الحالي");
    await expect(hint).toContainText("مجالات المساعدة");
    await expect(hint.getByRole("link", { name: "إكمال الملف" })).toHaveAttribute("href", "/ar/app/profile/edit/basics");
    await page.screenshot({ path: `test-results/d106-hint-${info.project.name}.png`, fullPage: false });
    // never blocking: the request is sent
    await dialog.locator('textarea[name="message"]').fill("مرحبا، أود أن أسأل عن تجربتك.");
    await dialog.locator('button[type="submit"]').click();
    await expect(page.getByTestId("chat-pending-pill")).toBeVisible();
    await page.context().close();
  });

  test("a member with all three sees no hint", async ({ browser }) => {
    const page = await signInAs(browser, full);
    await page.goto(`/ar/app/members/${target}`);
    await page.locator("button:visible", { hasText: requestChat }).first().click();
    await expect(page.locator("dialog[open] textarea[name='message']")).toBeVisible();
    await expect(page.getByTestId("chat-profile-hint")).toHaveCount(0);
    await page.context().close();
  });
});
