import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// e2e flow 8 without phone verification, e2e flow 12 for the account page, CL-4, CL-12 email part, CL-17, Q31
// (docs/plans/M3.md task A2.5): notification settings honoured by the pipeline, the account language rows, no language
// switcher in the top bar, the deletion request, and overflow plus axe on every A2 route.

const HOUR = 3_600_000;
const A2_ROUTES = ["/app/events", "/app/events?f=past", "/app/connections", "/app/activity", "/app/activity?tab=sent", "/app/activity?tab=updates",
  "/app/account", "/app/account/settings", "/app/account/notifications", "/app/mashbakni"];

test.describe.serial("account: notification settings, language, deletion request (e2e 8, e2e 12, CL-4, CL-12)", () => {
  let id: string, email: string, event: string, page: Page;

  test.beforeAll(async ({ browser }, info) => {
    email = e2eEmail("account", info, "a");
    id = await createMember(email, { full_name_ar: `حساب ${info.project.name}`, phone: "+972501119988", locale: "ar" });
    const starts = new Date(Date.now() + 96 * HOUR);
    [{ id: event }] = await sql<{ id: string }>(
      `insert into events (title, starts_at, ends_at, capacity, status) values ($1, $2, $3, 50, 'published') returning id`,
      [{ ar: `E2E إعدادات ${info.project.name}`, en: "E2E settings", he: "E2E settings" }, starts.toISOString(), new Date(starts.getTime() + HOUR).toISOString()],
    );
    page = await signInAs(browser, email);
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test("events by email off is saved and kept; a registration then writes the in-app row but no email (CL-12)", async () => {
    await page.goto("/ar/app/account/notifications");
    const box = page.locator('input[name="events.email"]');
    await expect(box).toBeChecked();
    await page.locator('label:has(input[name="events.email"])').click();
    await expect(box).not.toBeChecked();
    await page.locator("button:visible", { hasText: "حفظ التفضيلات" }).click();
    await expect(page).toHaveURL(/\/ar\/app\/account\/notifications\?saved=1$/);
    await expect(page.getByTestId("prefs-saved")).toBeVisible();
    await page.reload();
    await expect(page.locator('input[name="events.email"]')).not.toBeChecked();
    await expect(page.locator('input[name="requests.email"]')).toBeChecked();
    const [{ prefs }] = await sql<{ prefs: { events: { email: boolean } } }>("select notify_prefs as prefs from profiles where id = $1", [id]);
    expect(prefs.events.email).toBe(false);

    await page.goto(`/ar/app/events/${event}`);
    await page.locator("button:visible", { hasText: "حجز مقعدي" }).first().click();
    await expect(page).toHaveURL(/\?reg=registered$/);
    await expect.poll(async () => (await sql("select 1 from notifications where member_id = $1 and kind = 'event_registered'", [id])).length).toBeGreaterThan(0);
    const mails = await sql("select 1 from message_log where member_id = $1 and channel = 'email' and template = 'event_registered'", [id]);
    expect(mails).toHaveLength(0);
  });

  test("SMS toggles stay disabled without a verified phone (CL-12)", async () => {
    await page.goto("/ar/app/account/notifications");
    await expect(page.locator('input[name="notify_sms"]')).toBeDisabled();
    for (const c of ["requests", "updates", "events", "digest", "news"]) await expect(page.locator(`input[name="${c}.sms"]`)).toBeDisabled();
    // WhatsApp has no on/off switch (D91): a badge says it is on
    await expect(page.getByTestId("wa-always")).toBeVisible();
  });

  test("the account language rows switch to en and he, keep the path and save profiles.locale (A11)", async () => {
    await page.goto("/ar/app/account");
    await page.getByTestId("language-switcher").getByRole("button", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en\/app\/account$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    expect((await sql<{ locale: string }>("select locale from profiles where id = $1", [id]))[0].locale).toBe("en");

    await page.getByTestId("language-switcher").getByRole("button", { name: "עברית" }).click();
    await expect(page).toHaveURL(/\/he\/app\/account$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect((await sql<{ locale: string }>("select locale from profiles where id = $1", [id]))[0].locale).toBe("he");

    await page.getByTestId("language-switcher").getByRole("button", { name: "العربية" }).click();
    await expect(page).toHaveURL(/\/ar\/app\/account$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  test("no language switcher in the top bar on any member page (CL-4)", async () => {
    for (const p of ["/app", ...A2_ROUTES]) {
      await page.goto(`/ar${p}`);
      await expect(page.locator('header [data-testid="language-switcher"]'), p).toHaveCount(0);
      await expect(page.getByTestId("language-mini"), p).toHaveCount(0);
      if (p !== "/app/account") await expect(page.getByTestId("language-switcher"), p).toHaveCount(0);
    }
  });

  test("request account deletion, then cancel it (Q31)", async () => {
    // One step below the account hub since 10 Nov 2026: account -> "More settings"
    await page.goto("/ar/app/account");
    await expect(page.getByTestId("deletion")).toHaveCount(0);
    await page.getByRole("link", { name: "إعدادات إضافية" }).click();
    await expect(page).toHaveURL(/\/ar\/app\/account\/settings$/);
    await page.getByTestId("deletion").getByRole("button", { name: "طلب حذف الحساب" }).click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "طلب حذف الحساب" }).click();
    await expect(page).toHaveURL(/\/ar\/app\/account\/settings\?deletion=requested$/);
    await expect(page.getByTestId("deletion-requested")).toBeVisible();
    expect((await sql<{ at: string | null }>("select deletion_requested_at as at from profiles where id = $1", [id]))[0].at).not.toBeNull();
    // D97: one email tells the member, with the date the page shows and no placeholder left in it
    const mails = await sql<{ channel: string; subject: string; body: string }>("select channel, subject, body from message_log where member_id = $1 and template = 'account_deletion_requested'", [id]);
    expect(mails.map((m) => m.channel)).toEqual(["email"]);
    expect(mails[0].body).not.toMatch(/\{[a-z_]+\}/);
    expect(mails[0].body).toMatch(/20\d\d/);

    await page.getByTestId("deletion").getByRole("button", { name: "إلغاء الطلب" }).click();
    await expect(page).toHaveURL(/\/ar\/app\/account\/settings\?deletion=cancelled$/);
    await expect(page.getByTestId("deletion-requested")).toHaveCount(0);
    expect((await sql<{ at: string | null }>("select deletion_requested_at as at from profiles where id = $1", [id]))[0].at).toBeNull();
  });

  test("every A2 route fits 360 to 1440 px and has no serious axe violations (CL-17)", async () => {
    test.setTimeout(180_000);
    const paths = [...A2_ROUTES, `/app/events/${event}`];
    const bad: string[] = [];
    for (const p of paths) {
      await page.goto(`/ar${p}`);
      await expectNoOverflow(page);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      for (const v of violations) if (v.impact === "serious" || v.impact === "critical") bad.push(`${p}: ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    }
    expect(bad).toEqual([]);
  });
});
