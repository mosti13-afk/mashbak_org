import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { E2E_ENV } from "../../playwright.config";
import dict from "../../src/i18n/messages/app-dictionary.json";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, phoneFor, sql } from "./db";

// Joining (e2e flows 1 and 2; V3, V4, D1, CL-5, CL-6; docs/plans/M2.md task A2.5). The three Playwright projects share
// mashbak_e2e, so every email and typed value carries the project name.
const A = site.en.application;
// B4 (notify hooks) lands after this spec: until then the message_log checks are skipped and the test says so.
// Phase F: remove this guard once src/server/notify/hooks.ts has real bodies.
const unique = (info: TestInfo, tag: string) => `${tag}-${info.project.name}-${Date.now()}`;
const emailFor = (info: TestInfo, tag: string) => `apply-${unique(info, tag)}@mashbak.test`;

/** The combobox trigger of a hidden form field (Combobox renders `<input type=hidden name>` then the button). */
const combo = (page: Page, name: string) => page.locator(`div:has(> input[type="hidden"][name="${name}"]) > button`);

/** Opens a combobox and picks with the keyboard: the typed text (new value) or the first option. */
async function pick(page: Page, name: string, typed?: string) {
  await combo(page, name).click();
  const search = page.locator("input[role=combobox]");
  if (typed) await search.fill(typed);
  await search.press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

// Since 11 Nov 2026 the work details are step 1 and the personal details step 2 (no Mentoring question, LinkedIn required).
async function fillPerson(page: Page, email: string, o: { city?: string; dob?: string } = {}) {
  await page.locator('input[name="full_name"]').fill("Rana Test");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[type="tel"]').fill(phoneFor(email).replace("+972", "0"));
  await pick(page, "city", o.city);
  await page.locator('input[name="date_of_birth"]').fill(o.dob ?? "1994-06-15");
  await pick(page, "academic_title");
  await page.locator('input[name="gender"][value="female"]').check();
  // LinkedIn is the last question since 15 Nov 2026 (PLAN D75)
  await page.locator('input[name="linkedin_url"]').fill("linkedin.com/in/rana-test");
}

async function fillWork(page: Page) {
  await page.locator('input[name="headline"]').fill("Data Analyst");
  await pick(page, "company");
  await pick(page, "years");
  await pick(page, "sector");
  await page.locator('input[name="is_manager"][value="true"]').check();
}

async function fillConsents(page: Page, news = true) {
  // Two steps since 10 Nov 2026: the consents sit at the end of step 2; channels default to email plus WhatsApp.
  // The news consent is optional since PLAN D120.
  await page.locator('input[name="privacy"]').check();
  if (news) await page.locator('input[name="channels_consent"]').check();
}

/** Fills both steps; `before` runs just before submitting. */
async function apply(page: Page, email: string, o: { city?: string; dob?: string; news?: boolean; before?: () => Promise<void> } = {}) {
  await page.goto("/en/application");
  await fillWork(page);
  await page.getByRole("button", { name: A.next }).click();
  await fillPerson(page, email, o);
  await fillConsents(page, o.news ?? true);
  await o.before?.();
  await page.getByRole("button", { name: A.submit }).click();
}

const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const appRow = async (email: string) =>
  (await sql<{ id: string; status: string; whatsapp_opt_in: boolean; sms_opt_in: boolean; referral_source: string | null; locale: string; phone: string; linkedin_url: string; years_experience: number }>(
    "select id, status, whatsapp_opt_in, sms_opt_in, referral_source, locale, phone, linkedin_url, years_experience from applications where email = $1",
    [email],
  ))[0];
const logRows = (template: string, recipient: string) => sql("select status from message_log where template = $1 and recipient = $2", [template, recipient]);

async function demoAdmin(page: Page) {
  await page.goto("/en/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/en\/admin$/);
}

test.beforeEach(clearRateLimits);

test("step 1 Next is blocked while required fields are empty; a text that is not a LinkedIn profile and a date under 18 block sending (CL-5)", async ({ page }) => {
  await page.goto("/en/application");
  await page.getByRole("button", { name: A.next }).click();
  await expect(page.locator('input[name="full_name"]')).toBeHidden();
  await fillWork(page);
  await page.getByRole("button", { name: A.next }).click();
  await expect(page.locator('input[name="full_name"]')).toBeVisible();
  await expect(page.getByTestId("review-note")).toHaveText(A.reviewNote);
  await fillPerson(page, emailFor(test.info(), "young"));
  await fillConsents(page);
  // Another site's address is refused in the browser, with the sentence that says what is expected
  const linkedin = page.locator('input[name="linkedin_url"]');
  await linkedin.fill("example.com/rana");
  await linkedin.blur();
  await page.getByRole("button", { name: A.submit }).click();
  await expect(page).toHaveURL(/\/en\/application$/);
  expect(await linkedin.evaluate((i: HTMLInputElement) => i.validationMessage)).toBe(A.linkedinBad);
  await linkedin.fill("linkedin.com/in/rana-test");
  await linkedin.blur();
  await page.locator('input[name="date_of_birth"]').fill("2015-01-01");
  await page.getByRole("button", { name: A.submit }).click();
  await expect(page).toHaveURL(/\/en\/application$/);
  expect(await page.locator('input[name="date_of_birth"]').evaluate((i: HTMLInputElement) => i.validity.rangeOverflow)).toBe(true);
  // 28 Nov 2026: the words are the page's own, not the browser's ("Value must be 11/28/2008 or earlier.")
  expect(await page.locator('input[name="date_of_birth"]').evaluate((i: HTMLInputElement) => i.validationMessage)).toBe(A.ageError);
});

test("the server refuses an under-18 date with the age error (CL-5)", async ({ page }) => {
  const email = emailFor(test.info(), "age");
  // Remove the browser's max limit to reach the server check
  await page.goto("/en/application");
  await page.locator('input[name="date_of_birth"]').evaluate((i) => i.removeAttribute("max"));
  await fillWork(page);
  await page.getByRole("button", { name: A.next }).click();
  await fillPerson(page, email, { dob: "2012-03-03" });
  // ... and the form's own age message (28 Nov 2026), which does not depend on the max attribute
  await page.locator('input[name="date_of_birth"]').evaluate((i: HTMLInputElement) => i.setCustomValidity(""));
  await fillConsents(page);
  await page.getByRole("button", { name: A.submit }).click();
  await expect(page).toHaveURL(/\/en\/application\?error=age$/);
  await expect(alert(page, A.errors.age)).toBeVisible();
  expect(await appRow(email)).toBeUndefined();
});

test("a full application is stored, confirmed and notified; a second one with the same email is a duplicate (V3, V4)", async ({ page }) => {
  const info = test.info();
  const email = emailFor(info, "full");
  const city = `Testville ${unique(info, "city")}`;
  await apply(page, email, { city });
  await expect(page).toHaveURL(/\/en\/application\?ok=1$/);
  await expect(page.getByRole("heading", { level: 1, name: A.successTitle })).toBeVisible();
  for (const s of A.confirmation.steps) await expect(page.getByTestId("application-submitted").locator("ol")).toContainText(s);

  const row = await appRow(email);
  expect(row).toMatchObject({ status: "pending", whatsapp_opt_in: true, sms_opt_in: false, referral_source: null, locale: "en", phone: phoneFor(email), linkedin_url: "https://linkedin.com/in/rana-test" });
  // The new city became a suggestion for admins
  expect(await sql("select status, is_active from dropdown_options where type = 'CITY' and key = $1", [city])).toEqual([{ status: "pending", is_active: false }]);
  expect(await logRows("application_received", email)).toHaveLength(1);
  expect(await logRows("admin_new_application", "admins@mashbak.test")).not.toHaveLength(0);

  await apply(page, email);
  await expect(page).toHaveURL(/\/en\/application\?error=dup$/);
  await expect(alert(page, A.errors.dup)).toBeVisible();
  expect(await sql("select 1 from applications where email = $1", [email])).toHaveLength(1);
});

test("the news consent is optional: an application without it is stored with news_consent false (PLAN D120)", async ({ page }) => {
  const email = emailFor(test.info(), "nonews");
  await apply(page, email, { news: false });
  await expect(page).toHaveURL(/\/en\/application\?ok=1$/);
  expect(await sql("select news_consent from applications where email = $1", [email])).toEqual([{ news_consent: false }]);
  const yes = emailFor(test.info(), "news");
  await apply(page, yes);
  await expect(page).toHaveURL(/\/en\/application\?ok=1$/); // stored before it is read
  expect(await sql("select news_consent from applications where email = $1", [yes])).toEqual([{ news_consent: true }]);
});

test("an accepted applicant who applies again is pointed to sign-in, and no second application is stored (D115)", async ({ page }) => {
  const email = emailFor(test.info(), "accepted");
  await sql(
    `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status, reviewed_at)
     values ('Accepted Already', $1, '+972501150119', 'Engineer', 5, '', true, 'approved', now())`,
    [email],
  );
  await apply(page, email);
  await expect(page).toHaveURL(/\/en\/application\?error=member$/);
  await expect(alert(page, A.errors.member)).toBeVisible();
  expect(await sql("select 1 from applications where email = $1", [email])).toHaveLength(1);
});

test("a phone number that is already with us under another email is refused, however it is written (D129)", async ({ page }) => {
  const first = emailFor(test.info(), "phone-a");
  const second = emailFor(test.info(), "phone-b");
  await sql(
    `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status, reviewed_at)
     values ('Same Phone', $1, $2, 'Engineer', 5, '', true, 'approved', now())`,
    [first, phoneFor(second).replace("+972", "00972")],
  );
  await apply(page, second);
  await expect(page).toHaveURL(/\/en\/application\?error=phone$/);
  const notice = alert(page, A.errors.phone);
  await expect(notice).toBeVisible();
  await expect(notice.getByRole("link", { name: site.en.login.title })).toHaveAttribute("href", "/en/login");
  await expect(notice.locator('a[href="/en/contact"]')).toBeVisible();
  expect(await appRow(second)).toBeUndefined();
});

test("a filled honeypot shows success and stores nothing", async ({ page }) => {
  const email = emailFor(test.info(), "bot");
  await apply(page, email, { before: () => page.locator('input[name="website"]').evaluate((i: HTMLInputElement) => { i.value = "spam"; }) });
  await expect(page).toHaveURL(/\/en\/application\?ok=1$/);
  expect(await appRow(email)).toBeUndefined();
});

test("admin approves; the applicant signs in with the email code and lands in the member area (D1, CL-6)", async ({ page, browser }) => {
  const info = test.info();
  const email = emailFor(info, "approve");
  await apply(page, email);
  await expect(page).toHaveURL(/\/en\/application\?ok=1$/);
  const { id } = await appRow(email);

  await demoAdmin(page);
  await page.goto(`/en/admin/applications?status=pending&id=${id}`);
  const detail = page.getByTestId("application-detail");
  await expect(detail.getByText(email)).toBeVisible();
  await detail.getByRole("button", { name: dict.en.admin.approve, exact: true }).click();
  // Accepting asks first (D97): nothing is changed or sent until the dialog's own button is pressed
  await expect(detail.getByTestId("approve-send")).toBeVisible();
  expect((await appRow(email)).status).toBe("pending");
  await detail.getByTestId("approve-send").click();
  // the admin is told it worked (11 Nov 2026)
  await expect(page).toHaveURL(/\/en\/admin\/applications\?done=approved$/);
  await expect(page.getByTestId("review-done")).toHaveText(dict.en.admin.applications.doneApproved);
  expect((await appRow(email)).status).toBe("approved");
  expect(await logRows("application_approved", email)).toHaveLength(1);

  const ctx = await browser.newContext();
  const applicant = await ctx.newPage();
  await applicant.goto("/en/login");
  await applicant.locator('input[name="email"]').fill(email);
  await applicant.getByRole("button", { name: site.en.login.sendCode }).click();
  await expect(applicant).toHaveURL(/\/en\/login\?step=code$/);
  await applicant.locator('input[name="code"]').fill(E2E_ENV.E2E_FIXED_CODE);
  await applicant.getByRole("button", { name: site.en.login.verify }).click();
  // a new member's first visit opens the onboarding pop-up over the member area (12 Nov 2026)
  await expect(applicant).toHaveURL(/\/en\/app$/);
  await expect(applicant.getByTestId("onboarding")).toBeVisible();
  const profile = await sql<{ status: string; headline: string; phone: string }>("select status, headline, phone from profiles where lower(email) = $1", [email]);
  expect(profile).toEqual([{ status: "active", headline: "Data Analyst", phone: phoneFor(email) }]);
  await ctx.close();
});

test("a rejection with \"do not notify\" writes no application_rejected message (D1)", async ({ page }) => {
  const email = emailFor(test.info(), "reject");
  await apply(page, email);
  await expect(page).toHaveURL(/\/en\/application\?ok=1$/);
  const { id } = await appRow(email);
  await demoAdmin(page);
  await page.goto(`/en/admin/applications?status=pending&id=${id}`);
  const detail = page.getByTestId("application-detail");
  await detail.locator('input[name="silent"]').check();
  // ADM-06 (16 Nov 2026): "Reject" opens a dialog with the reason and "Send rejection"
  await detail.getByRole("button", { name: dict.en.admin.reject, exact: true }).click();
  await detail.locator('textarea[name="reject_reason"]').fill("Not a fit right now");
  await detail.getByTestId("reject-send").click();
  await expect(page).toHaveURL(/\/en\/admin\/applications\?done=rejected$/);
  await expect(page.getByTestId("review-done")).toHaveText(dict.en.admin.applications.doneRejected);
  expect((await appRow(email)).status).toBe("rejected");
  expect(await logRows("application_rejected", email)).toHaveLength(0);
});

test("the application page has no horizontal overflow and keeps 48 px inputs (CL-17)", async ({ page }) => {
  await page.goto("/ar/application");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const h = await page.locator('input[name="headline"]').evaluate((i) => i.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(48);
  await page.goto("/ar/application?ok=1");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
