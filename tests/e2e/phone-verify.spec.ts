import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import channels from "../../src/i18n/messages/channels.json";
import community from "../../src/i18n/messages/member-community.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// e2e flow 8 (A3, CL-12; docs/plans/M5.md task A2.4): phone verification by a simulated code on the notifications page,
// then SMS can be switched on and an event registration writes a simulated SMS row. Hebrew and English smoke. Each
// project uses its own member and fictional number (+972 50 000 01xx), reset in beforeAll so reruns start fresh.

const HOUR = 3_600_000;
const C = channels.ar;
const P = community.ar.prefs;
const PAGE = "/ar/app/account/notifications";
const PHONE: Record<string, string> = { desktop: "+972500000101", mobile: "+972500000102", "webkit-mobile": "+972500000103" };

async function axeSerious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

test.describe.serial("phone verification and SMS (e2e 8, A3, CL-12)", () => {
  let id: string, event: string, page: Page, phone: string;

  test.beforeAll(async ({ browser }, info) => {
    const email = e2eEmail("phone", info, "a");
    phone = PHONE[info.project.name] ?? "+972500000109";
    id = await createMember(email, { full_name_ar: `هاتف ${info.project.name}`, locale: "ar" });
    // Fresh state on every run (createMember is idempotent per email): no phone, no SMS, no open verification.
    await sql("update profiles set phone = null, phone_verified_at = null, phone_verified_via = null, notify_sms = false, notify_prefs = default where id = $1", [id]);
    await sql("delete from phone_verifications where member_id = $1 or phone = $2", [id, phone]);
    await sql("delete from message_log where member_id = $1", [id]);
    const starts = new Date(Date.now() + 96 * HOUR);
    [{ id: event }] = await sql<{ id: string }>(
      "insert into events (title, starts_at, ends_at, capacity, status) values ($1, $2, $3, 50, 'published') returning id",
      [{ ar: `E2E هاتف ${info.project.name}`, en: "E2E phone", he: "E2E phone" }, starts.toISOString(), new Date(starts.getTime() + HOUR).toISOString()],
    );
    page = await signInAs(browser, email);
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test("without a verified phone the SMS switch is off and disabled, with the reason", async () => {
    await page.goto(PAGE);
    await expect(page.locator('input[name="notify_sms"]')).toBeDisabled();
    await expect(page.locator('label:has(input[name="notify_sms"])')).toContainText(P.smsNeeds);
    await expect(page.getByTestId("phone-badge")).toHaveText(P.notVerified);
    await expect(page.getByTestId("verify-start")).toBeVisible();
  });

  test("sends a code by SMS, shows the simulated code; a wrong code keeps the code step; the right one verifies", async () => {
    await page.goto(PAGE);
    const start = page.getByTestId("verify-start");
    await start.locator('input[name="phone"]').fill(phone.replace("+972", "0"));
    await start.locator("label", { has: page.locator('input[value="sms"]') }).click();
    await expect(start.locator('input[value="sms"]')).toBeChecked();
    await start.getByRole("button", { name: C.send }).click();
    await expect(page).toHaveURL(/\/ar\/app\/account\/notifications\?verify=code$/);
    await expect(page.getByTestId("verify-code")).toContainText(phone);
    const sim = page.getByTestId("sim-code");
    await expect(sim).toContainText(C.sim);
    const code = ((await sim.locator("b").textContent()) ?? "").trim();
    expect(code).toMatch(/^\d{6}$/);

    // The code step fits and passes axe (CL-17)
    await expectNoOverflow(page);
    expect(await axeSerious(page)).toEqual([]);

    const wrong = code === "000000" ? "111111" : "000000";
    const input = page.getByTestId("verify-code").locator('input[name="code"]');
    await expect(input).toHaveAttribute("inputmode", "numeric");
    await expect(input).toHaveAttribute("autocomplete", "one-time-code");
    await input.fill(wrong);
    await page.getByRole("button", { name: C.confirm }).click();
    await expect(page.getByTestId("verify-error")).toContainText(C.status.bad);
    await expect(page.getByTestId("verify-code").locator('input[name="code"]')).toHaveValue(wrong);

    await page.getByTestId("verify-code").locator('input[name="code"]').fill(code);
    await page.getByRole("button", { name: C.confirm }).click();
    await expect(page).toHaveURL(/\/ar\/app\/account\/notifications\?verify=done$/);
    await expect(page.getByTestId("verify-done")).toContainText(C.status.done);
    await expect(page.getByTestId("phone-badge")).toHaveText(P.verified);
    await expect(page.getByTestId("phone-number")).toHaveText(phone);
    await expect(page.locator('input[name="notify_sms"]')).toBeEnabled();
    const [row] = await sql<{ phone: string; via: string }>("select phone, phone_verified_via as via from profiles where id = $1", [id]);
    expect(row).toEqual({ phone, via: "simulated" });
  });

  test("SMS for events is saved, and an event registration writes a simulated SMS row (CL-12)", async () => {
    await page.goto(PAGE);
    await page.locator('label:has(input[name="notify_sms"])').click();
    await expect(page.locator('input[name="notify_sms"]')).toBeChecked();
    const chip = page.locator('input[name="events.sms"]');
    if (!(await chip.isChecked())) await page.locator('label:has(input[name="events.sms"])').click();
    await expect(chip).toBeChecked();
    await page.locator("button:visible", { hasText: P.save }).click();
    await expect(page).toHaveURL(/\/ar\/app\/account\/notifications\?saved=1$/);
    const [saved] = await sql<{ sms: boolean; prefs: { events: { sms: boolean } } }>("select notify_sms as sms, notify_prefs as prefs from profiles where id = $1", [id]);
    expect(saved.sms).toBe(true);
    expect(saved.prefs.events.sms).toBe(true);

    await page.goto(`/ar/app/events/${event}`);
    await page.locator("button:visible", { hasText: "حجز مقعدي" }).first().click();
    await expect(page).toHaveURL(/\?reg=registered$/);
    await expect.poll(async () => (await sql<{ status: string; recipient: string }>(
      "select status, recipient from message_log where member_id = $1 and channel = 'sms' and template = 'event_registered'", [id])), { timeout: 10_000 })
      .toEqual([{ status: "simulated", recipient: phone }]);
  });

  test("English and Hebrew: the verified card and the change-number disclosure", async () => {
    for (const l of ["en", "he"] as const) {
      await page.goto(`/${l}/app/account/notifications`);
      await expect(page.locator("html")).toHaveAttribute("lang", l);
      await expect(page.getByTestId("phone-badge")).toHaveText(community[l].prefs.verified);
      await page.getByText(channels[l].change, { exact: true }).click();
      await expect(page.getByTestId("verify-start").getByRole("button", { name: channels[l].send })).toBeVisible();
      await expect(page.getByTestId("verify-start").locator('input[name="phone"]')).toHaveValue(phone);
      await expectNoOverflow(page);
    }
  });

  test("the notifications page with a verified phone fits and passes axe (CL-17)", async () => {
    await page.goto(PAGE);
    await expectNoOverflow(page);
    expect(await axeSerious(page)).toEqual([]);
  });
});
