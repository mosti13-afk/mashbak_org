import { expect, test, type Page } from "@playwright/test";
import dict from "../../src/i18n/messages/app-dictionary.json";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, sql } from "./db";

// Public-site gaps: the public event page for members and the visitor's return path after sign-in (P4, V2;
// docs/plans/M2.md decision 14), a member who applies again (P7, V3; decision 9) and the contact phone checked in the
// browser (P6). A pending applicant at sign-in is in login.spec.ts; the LinkedIn check on the application is in apply.spec.ts.
// The three Playwright projects share mashbak_e2e, so every new email carries the project name.

const DEMO_MEMBER = "demo-member@mashbak.test";
const A = site.en.application;
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

test.beforeEach(clearRateLimits);

// ---------- events ----------

/** An upcoming published event: the public page shows its action bar. */
async function upcomingEvent(): Promise<string> {
  const rows = await sql<{ id: string }>("select id from events where status = 'published' and starts_at > now() order by starts_at limit 1");
  expect(rows.length, "a seeded upcoming published event").toBe(1);
  return rows[0].id;
}

async function demoMember(page: Page) {
  await page.locator('form:has(input[name="as"][value="member"]) button').click();
}

test("a visitor's sign-in link on a public event returns to the member event page (P4, V2)", async ({ page }) => {
  const id = await upcomingEvent();
  const memberPage = `/en/app/events/${id}`;
  await page.goto(`/en/events/${id}`);
  const title = await page.getByRole("heading", { level: 1 }).innerText();
  // The action bar renders twice (inline from lg, fixed bar below lg): act on the visible one
  const link = page.getByRole("link", { name: dict.en.events.loginToRegister }).locator("visible=true");
  await expect(link).toHaveAttribute("href", `/en/login?next=${encodeURIComponent(memberPage)}`);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/en/login\\?next=${encodeURIComponent(memberPage)}$`));
  await demoMember(page);
  await expect(page).toHaveURL(new RegExp(`${memberPage}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
});

test("a signed-in member who opens a public event page lands on the member event page (P4, V2)", async ({ page }) => {
  const id = await upcomingEvent();
  await page.goto("/en/login");
  await demoMember(page);
  await expect(page).toHaveURL(/\/en\/app$/);
  await page.goto(`/en/events/${id}`);
  await expect(page).toHaveURL(new RegExp(`/en/app/events/${id}$`));
  // Member mode: the registration form or the member's registration state, which the public page never shows
  await expect(page.locator(`input[name="event_id"][value="${id}"], [data-testid^="reg-"]`).first()).toBeAttached();
  await expect(page.getByRole("link", { name: dict.en.events.loginToRegister })).toHaveCount(0);
});

// ---------- application form helpers (as in apply.spec.ts) ----------

/** The combobox trigger of a hidden form field (Combobox renders `<input type=hidden name>` then the button). */
const combo = (page: Page, name: string) => page.locator(`div:has(> input[type="hidden"][name="${name}"]) > button`);

/** Opens a combobox and picks the first option with the keyboard. */
async function pick(page: Page, name: string) {
  await combo(page, name).click();
  await page.locator("input[role=combobox]").press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

// Since 11 Nov 2026 the work details are step 1 and the personal details step 2 (no Mentoring question, LinkedIn required).
async function fillWork(page: Page) {
  await page.locator('input[name="headline"]').fill("Data Analyst");
  await pick(page, "company");
  await pick(page, "years");
  await pick(page, "sector");
  await page.locator('input[name="is_manager"][value="true"]').check();
}

async function fillPerson(page: Page, email: string) {
  await page.locator('input[name="full_name"]').fill("Rana Test");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[type="tel"]').fill("050-441-1004");
  await pick(page, "city");
  await page.locator('input[name="date_of_birth"]').fill("1994-06-15");
  await pick(page, "academic_title");
  await page.locator('input[name="gender"][value="female"]').check();
  // LinkedIn is the last question since 15 Nov 2026 (PLAN D75)
  await page.locator('input[name="linkedin_url"]').fill("linkedin.com/in/rana-test");
}

// ---------- application: a member applies again ----------

test("applying with a member's email shows the sign-in message with a link, not the under-review one (P7, V3)", async ({ page }) => {
  const stored = () => sql("select 1 from applications where lower(email) = $1", [DEMO_MEMBER]);
  const before = (await stored()).length;
  await page.goto("/en/application");
  await fillWork(page);
  await page.getByRole("button", { name: A.next }).click();
  await fillPerson(page, DEMO_MEMBER);
  await page.locator('input[name="privacy"]').check();
  await page.locator('input[name="channels_consent"]').check();
  await page.getByRole("button", { name: A.submit }).click();
  await expect(page).toHaveURL(/\/en\/application\?error=member$/);
  const notice = alert(page, A.errors.member);
  await expect(notice).toBeVisible();
  await expect(notice.getByRole("link", { name: site.en.login.title })).toHaveAttribute("href", "/en/login");
  await expect(alert(page, A.errors.dup)).toHaveCount(0);
  expect(await stored()).toHaveLength(before);
});

// ---------- contact ----------

test("a mistyped phone on the contact form is caught in the browser and the message is kept (P6)", async ({ page }, info) => {
  const email = `gaps-contact-${info.project.name}-${Date.now()}@mashbak.test`;
  const message = "I would like to hear about the programs.";
  const rows = () => sql<{ phone: string }>("select phone from contact_messages where email = $1", [email]);
  await page.goto("/en/contact");
  await page.locator('input[name="name"]').fill("Lina Haddad");
  await page.locator('input[name="email"]').fill(email);
  const phone = page.locator('input[name="phone"]');
  await phone.fill("12345");
  await page.locator('textarea[name="message"]').fill(message);
  await page.getByRole("button", { name: site.en.contact.send, exact: true }).click();
  expect(await phone.evaluate((i: HTMLInputElement) => i.validity.patternMismatch)).toBe(true);
  await expect(page).toHaveURL(/\/en\/contact$/);
  await expect(page.locator('textarea[name="message"]')).toHaveValue(message);
  expect(await rows()).toHaveLength(0);
  // The corrected number goes through, once
  await phone.fill("050-123 4567");
  await page.getByRole("button", { name: site.en.contact.send, exact: true }).click();
  await expect(page).toHaveURL(/\/en\/contact\?ok=1$/);
  expect(await rows()).toEqual([{ phone: "+972501234567" }]);
});
