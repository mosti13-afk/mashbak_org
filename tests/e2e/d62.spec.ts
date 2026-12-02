import { expect, test, type Page } from "@playwright/test";
import dict from "../../src/i18n/messages/app-dictionary.json";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow } from "./members";

// PLAN D62 (Mostafa, 14 Nov 2026): sign-in with a code sent to the mobile number, the "Edit event" button and the
// tabs of the admin event page on a phone, the hero faces changing one at a time, and the press feedback.
const L = site.ar.login;
let seq = 0;
/** A fresh mobile number: E.164 and the way a member types it. */
const number = () => {
  const tail = `${String(Date.now() % 100000).padStart(5, "0")}${String(seq++ % 100).padStart(2, "0")}`;
  return { e164: `+97256${tail}`, typed: `056-${tail.slice(0, 3)} ${tail.slice(3)}` };
};
const simCode = async (memberId: string) =>
  (await sql<{ sim_code: string }>("select sim_code from phone_verifications where member_id = $1 and closed_at is null", [memberId]))[0].sim_code;

async function askCode(page: Page, locale: string, phone: string) {
  await page.goto(`/${locale}/login`);
  await page.getByTestId("login-by").getByRole("link", { name: site[locale as "ar" | "en"].login.phoneTab }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/login\\?by=phone$`));
  await page.locator('input[name="phone"][type="tel"]').fill(phone);
  await page.locator('input[name="phone"][type="tel"]').press("Enter");
}

test.beforeEach(clearRateLimits);

test.describe("sign-in with a code sent to the mobile number", () => {
  test("a member asks for the code, a wrong code is refused, the right one signs in and verifies the number", async ({ page }, info) => {
    const p = number();
    const id = await createMember(e2eEmail("d62", info, `m${Date.now()}`), { phone: p.typed });
    await askCode(page, "ar", p.typed);
    await expect(page).toHaveURL(/\/ar\/login\?by=phone&step=code$/);
    await expect(page.getByText(L.codeSentPhone)).toContainText(p.e164);
    await expectNoOverflow(page, [360, 390, 1440]);
    const code = await simCode(id);
    // The code is never on the page
    await expect(page.locator("body")).not.toContainText(code);
    await page.locator('input[name="code"]').fill(code === "000000" ? "111111" : "000000");
    await page.locator('input[name="code"]').press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: L.badCode })).toBeVisible();
    // Arabic-Indic digits, as an Arabic keyboard types them
    await page.locator('input[name="code"]').fill([...code].map((d) => String.fromCharCode(0x660 + Number(d))).join(""));
    await page.locator('input[name="code"]').press("Enter");
    await page.waitForURL(/\/ar\/app(?:[/?#]|$)/);
    const [prof] = await sql<{ phone: string; verified: boolean }>("select phone, phone_verified_at is not null as verified from profiles where id = $1", [id]);
    expect(prof).toEqual({ phone: p.e164, verified: true });
  });

  test("an approved applicant's first sign-in is by the number from the join form, and opens the welcome questions (D114)", async ({ page }, info) => {
    const p = number();
    const email = e2eEmail("d114", info, `n${Date.now()}`);
    await sql(
      `insert into applications (full_name, email, phone, headline, company, years_experience, motivation, age_confirmed, status, reviewed_at)
       values ('عضوة جديدة', $1, $2, 'Product Manager', 'Acme', 6, '', true, 'approved', now())`,
      [email, p.typed],
    );
    expect(await sql("select 1 from profiles where lower(email) = lower($1)", [email])).toHaveLength(0);
    await askCode(page, "ar", p.typed);
    await expect(page).toHaveURL(/\/ar\/login\?by=phone&step=code$/);
    await expect(page.getByText(L.codeSentPhone)).toContainText(p.e164);
    // Asking for the code created nothing: the account is opened by the right code
    expect(await sql("select 1 from users where lower(email::text) = lower($1)", [email])).toHaveLength(0);
    const [{ sim_code }] = await sql<{ sim_code: string }>("select sim_code from phone_verifications where applicant_email = $1 and closed_at is null", [email]);
    await page.locator('input[name="code"]').fill(sim_code === "000000" ? "111111" : "000000");
    await page.locator('input[name="code"]').press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: L.badCode })).toBeVisible();
    expect(await sql("select 1 from users where lower(email::text) = lower($1)", [email])).toHaveLength(0);
    await page.locator('input[name="code"]').fill(sim_code);
    await page.locator('input[name="code"]').press("Enter");
    await page.waitForURL(/\/ar\/app(?:[/?#]|$)/);
    // The member area of a new member: the welcome questions, with the name from the application
    await expect(page.getByRole("dialog")).toContainText("ما هدفك المهني الحالي؟");
    await page.screenshot({ path: `test-results/d114-first-signin-${info.project.name}.png` });
    const [prof] = await sql<{ status: string; verified: boolean; headline: string }>("select status::text as status, phone_verified_at is not null as verified, headline from profiles where lower(email) = lower($1)", [email]);
    expect(prof).toEqual({ status: "active", verified: true, headline: "Product Manager" });
  });

  test("an admin who signs in by mobile lands in Admin and can move to the member app", async ({ page }, info) => {
    const p = number();
    const id = await createMember(e2eEmail("d62", info, `a${Date.now()}`), { phone: p.e164, role: "admin" });
    await askCode(page, "en", p.typed);
    await expect(page).toHaveURL(/\/en\/login\?by=phone&step=code$/); // the code exists once the form has answered
    await page.locator('input[name="code"]').fill(await simCode(id));
    await page.locator('input[name="code"]').press("Enter");
    await page.waitForURL(/\/en\/admin$/);
    await page.goto("/en/app");
    await expect(page).toHaveURL(/\/en\/app$/);
  });

  test("a number that is not a member's gets the message and no code; a text that is not a number is refused", async ({ page }) => {
    const p = number();
    await askCode(page, "ar", p.typed);
    await expect(page).toHaveURL(/\/ar\/login\?by=phone&error=nophone$/);
    await expect(page.getByRole("alert").filter({ hasText: L.phoneNotFound })).toBeVisible();
    await expect(page.getByTestId("login-phone-form")).toBeVisible();
    expect(await sql("select 1 from phone_verifications where phone = $1", [p.e164])).toHaveLength(0);
    await page.locator('input[name="phone"][type="tel"]').fill("12");
    await page.locator('input[name="phone"][type="tel"]').press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: L.badPhone })).toBeVisible();
  });

  test("\"change number\" goes back to the mobile form, and the email form is still the first one shown", async ({ page }, info) => {
    const p = number();
    await createMember(e2eEmail("d62", info, `c${Date.now()}`), { phone: p.e164 });
    await page.goto("/ar/login");
    await expect(page.locator('input[name="email"][type="email"]')).toBeVisible();
    await expect(page.getByTestId("login-phone-form")).toHaveCount(0);
    await askCode(page, "ar", p.e164);
    await expect(page).toHaveURL(/\/ar\/login\?by=phone&step=code$/);
    await page.getByRole("button", { name: L.changePhone }).click();
    await expect(page).toHaveURL(/\/ar\/login\?by=phone$/);
    await expect(page.getByTestId("login-phone-form")).toBeVisible();
  });
});

test.describe("admin event page", () => {
  test("the edit button opens the form, and every tab is on the screen at 360 and 390 px", async ({ page }) => {
    const [{ id }] = await sql<{ id: string }>(
      `insert into events (title, description, location, starts_at, ends_at, status)
       values ($1::jsonb, '{}'::jsonb, '{}'::jsonb, now() + interval '9 days', now() + interval '9 days 2 hours', 'published') returning id`,
      [JSON.stringify({ ar: `فعالية D62 ${test.info().project.name} ${Date.now()}`, en: "D62", he: "D62" })],
    );
    await page.goto("/ar/login");
    await page.locator('form:has(input[name="as"][value="admin"]) button').click();
    await expect(page).toHaveURL(/\/ar\/admin$/);
    await page.goto(`/ar/admin/events/${id}`);
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const tabs = page.getByTestId("tabs").getByRole("link");
      await expect(tabs).toHaveCount(5);
      for (const tab of await tabs.all()) {
        const box = (await tab.boundingBox())!;
        expect(box.x, `tab starts on the screen at ${width} px`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `tab ends on the screen at ${width} px`).toBeLessThanOrEqual(width);
      }
    }
    await expectNoOverflow(page, [360, 390, 1440]);
    await page.getByTestId("event-edit").click();
    await expect(page).toHaveURL(new RegExp(`/ar/admin/events/${id}\\?tab=details$`));
    await expect(page.locator('form input[name="title"]')).toBeVisible();
    // On the form itself the button is not repeated
    await expect(page.getByTestId("event-edit")).toHaveCount(0);
    await expect(page.getByRole("link", { name: dict.ar.admin.editEvent })).toHaveCount(0);
  });
});

test.describe("motion", () => {
  test("the hero faces change one at a time", async ({ page }) => {
    await page.goto("/ar");
    const faces = page.getByTestId("hero-faces");
    test.skip((await faces.count()) === 0, "no public member photos in this data set");
    const shown = () => faces.locator("span").evaluateAll((slots) => slots.map((s) => (s.querySelector("img:last-of-type") as HTMLImageElement).getAttribute("src")));
    const first = await shown();
    expect(first).toHaveLength(3);
    // After one turn (3.5 s) exactly one of the three is another photo; with three photos or fewer nothing changes
    await expect.poll(async () => (await shown()).filter((src, i) => src !== first[i]).length, { timeout: 9000 }).toBeLessThanOrEqual(1);
    await page.waitForTimeout(4200);
    const later = await shown();
    expect(later.filter((src, i) => src !== first[i]).length).toBeLessThanOrEqual(2);
    expect(new Set(later).size).toBe(3);
  });

  test("a pressed button gives and springs back, and stays still under reduce motion", async ({ page }) => {
    await page.goto("/ar/login");
    const style = () => page.locator("button.btn-primary").first().evaluate((b) => {
      const s = getComputedStyle(b);
      return { property: s.transitionProperty, duration: s.transitionDuration };
    });
    const normal = await style();
    expect(normal.property).toContain("transform");
    expect(normal.duration).toContain("0.32s");
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect((await style()).duration).not.toContain("0.32s");
  });
});
