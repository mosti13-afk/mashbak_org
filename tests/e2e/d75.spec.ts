import { expect, test, type Page } from "@playwright/test";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, phoneFor, sql } from "./db";

// PLAN D75 (Mostafa, 15 Nov 2026): an applicant left the join form to copy her LinkedIn link and found the form
// empty when she came back. What is typed is kept on the device until the application is sent, LinkedIn is the last
// question with a way to get the link, and whatever is pasted there becomes one clean address.
const A = site.ar.application;

/** Opens a dropdown of the form and takes its first option with the keyboard (as tests/e2e/apply.spec.ts does). */
async function pick(page: Page, name: string) {
  await page.locator(`div:has(> input[type="hidden"][name="${name}"]) > button`).click();
  await page.locator("input[role=combobox]").press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

test.beforeEach(clearRateLimits);

test("an unfinished application is still there after leaving and coming back; \"start over\" empties it", async ({ page }) => {
  await page.goto("/ar/application");
  await expect(page.getByTestId("draft-restored")).toHaveCount(0);
  await page.locator('input[name="headline"]').fill("محللة بيانات");
  await pick(page, "company");
  const company = await page.locator('input[type="hidden"][name="company"]').inputValue();
  await pick(page, "years");
  await page.locator('input[name="is_manager"][value="false"]').check();
  // She leaves for the LinkedIn app: the tab is closed and the form is opened again
  await page.goto("/ar/about");
  await page.goto("/ar/application");
  await expect(page.getByTestId("draft-restored")).toContainText(A.draftRestored);
  await expect(page.locator('input[name="headline"]')).toHaveValue("محللة بيانات");
  await expect(page.locator('input[type="hidden"][name="company"]')).toHaveValue(company);
  await expect(page.locator('input[name="is_manager"][value="false"]')).toBeChecked();
  // The consents are never kept
  await expect(page.locator('input[name="privacy"]')).not.toBeChecked();
  await page.getByRole("button", { name: A.draftClear }).click();
  await expect(page.getByTestId("draft-restored")).toHaveCount(0);
  await expect(page.locator('input[name="headline"]')).toHaveValue("");
  await page.reload();
  await expect(page.locator('input[name="headline"]')).toHaveValue("");
});

test("LinkedIn is the last question: a button opens the applicant's profile, and a pasted sentence or a profile name becomes the address", async ({ page }, info) => {
  const email = `e2e-d75-${info.project.name}-${Date.now()}@mashbak.test`.toLowerCase();
  await page.goto("/ar/application");
  await expect(page.locator('input[name="linkedin_url"]')).toBeHidden(); // not on the first step any more
  await page.locator('input[name="headline"]').fill("محللة بيانات");
  for (const n of ["company", "years", "sector"]) await pick(page, n);
  await page.locator('input[name="is_manager"][value="false"]').check();
  await page.getByRole("button", { name: A.next }).click();
  const field = page.getByTestId("linkedin-field");
  await expect(field).toContainText(A.linkedinHow);
  const open = field.getByTestId("linkedin-open");
  await expect(open).toHaveAttribute("href", "https://www.linkedin.com/in/me/");
  await expect(open).toHaveAttribute("target", "_blank");
  const linkedin = page.locator('input[name="linkedin_url"]');
  await linkedin.fill("Check out my profile on LinkedIn: https://www.linkedin.com/in/rana-d75?utm_source=share.");
  await linkedin.blur();
  await expect(linkedin).toHaveValue("https://www.linkedin.com/in/rana-d75"); // without the tracking tail (28 Nov 2026)
  await linkedin.fill("rana-d75");
  await linkedin.blur();
  await expect(linkedin).toHaveValue("https://www.linkedin.com/in/rana-d75");

  await page.locator('input[name="full_name"]').fill("رنا اختبار");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[type="tel"]').fill(phoneFor(email).replace("+972", "0"));
  for (const n of ["city", "academic_title"]) await pick(page, n);
  await page.locator('input[name="date_of_birth"]').fill("1994-06-15");
  await page.locator('input[name="gender"][value="female"]').check();
  await page.locator('input[name="privacy"]').check();
  await page.locator('input[name="channels_consent"]').check();
  await page.getByRole("button", { name: A.submit }).click();
  await expect(page.getByTestId("application-submitted")).toBeVisible();
  expect(await sql("select linkedin_url from applications where email = $1", [email])).toEqual([{ linkedin_url: "https://www.linkedin.com/in/rana-d75" }]);
  // Sent: nothing of it stays on the device
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem("mb_apply_draft"))).toBeNull();
  await page.goto("/ar/application");
  await expect(page.getByTestId("draft-restored")).toHaveCount(0);
});
