import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import { clearRateLimits, sql } from "./db";
import { expectNoOverflow } from "./members";

// Admin channels (D3, CL-15, CL-17; docs/plans/M5.md task A2.4, decision 18): channel cards with the states the e2e env
// gives (no Graph, Meta or Twilio credentials, AI_FAKE=1), a WhatsApp test send that lands in the delivery log as
// simulated with its template, the Meta template note, and a member kept out.

const L = adminJson.ar.notifications;
const TEST_PHONE = "+972500000009";

async function demoAdmin(page: Page) {
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
}

async function axeSerious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

test.describe("admin notifications channels (D3, CL-15)", () => {
  test.beforeEach(async ({ page }) => {
    await clearRateLimits();
    await demoAdmin(page);
  });

  test("five channel cards show the e2e states, with setup hints and the Mashbakni usage card", async ({ page }) => {
    await page.goto("/ar/admin/notifications");
    const cards = page.getByTestId("channel-cards");
    await expect(cards.locator("[data-state]")).toHaveCount(5);
    for (const k of ["email", "whatsapp", "sms", "verify"]) await expect(page.getByTestId(`channel-${k}`)).toHaveAttribute("data-state", "simulated");
    await expect(page.getByTestId("channel-ai")).toHaveAttribute("data-state", "fake");
    await expect(page.getByTestId("channel-ai")).toContainText(L.fake);
    await expect(page.getByTestId("channel-whatsapp")).toContainText(L.waHint);
    await expect(page.getByTestId("channel-verify")).toContainText(L.verifyHint);
    await expect(page.getByTestId("ai-usage")).toContainText(L.aiUsage);
    await expect(page.getByTestId("ai-cost")).toContainText("$50.00");
    await expect(page.getByTestId("ai-flagged")).toBeVisible();
  });

  test("a WhatsApp test is logged as simulated with the broadcast template (D3)", async ({ page }) => {
    const since = (await sql<{ t: Date }>("select now() as t"))[0].t;
    await page.goto("/ar/admin/notifications");
    const form = page.getByTestId("test-send");
    await form.locator("label", { has: page.locator('input[name="channel"][value="whatsapp"]') }).click();
    await expect(form.locator('input[name="template"], select[name="template"]')).toHaveCount(0);
    const to = form.locator('input[name="to"]');
    await expect(to).toHaveAttribute("type", "tel");
    await to.fill("050-000-0009");
    await form.getByRole("button", { name: L.test }).click();
    await expect(page).toHaveURL(/\/ar\/admin\/notifications\?tested=1$/);
    await expect(page.getByText(L.tested)).toBeVisible();

    const rows = await sql<{ status: string; template: string; payload: { name: string } }>(
      "select status, template, payload from message_log where recipient = $1 and channel = 'whatsapp' and created_at >= $2", [TEST_PHONE, since]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "simulated", template: "broadcast", payload: { name: "mashbak_broadcast" } });

    await page.goto("/ar/admin/notifications?tab=log&channel=whatsapp");
    await expect(page.locator("main")).toContainText(TEST_PHONE);
    await expect(page.getByTestId("wa-payload").first()).toContainText("mashbak_broadcast");
    await expectNoOverflow(page);
    expect(await axeSerious(page)).toEqual([]);
  });

  test("an invalid phone keeps what was typed and says why (lesson f)", async ({ page }) => {
    await page.goto("/ar/admin/notifications");
    const form = page.getByTestId("test-send");
    await form.locator("label", { has: page.locator('input[name="channel"][value="sms"]') }).click();
    await form.locator('input[name="to"]').fill("05 abc");
    await form.getByRole("button", { name: L.test }).click();
    await expect(page.getByTestId("test-error")).toContainText(L.testErrors.invalid);
    await expect(page.getByTestId("test-send").locator('input[name="to"]')).toHaveValue("05 abc");
    await expect(page.getByTestId("test-send").locator('input[name="channel"][value="sms"]')).toBeChecked();
  });

  test("the templates tab names the approved Meta template, or says there is none", async ({ page }) => {
    await page.goto("/ar/admin/notifications?tab=templates");
    await expect(page.locator("#application_approved [data-testid=meta-note]")).toContainText("mashbak_application_approved");
    await expect(page.locator("#ask_reply [data-testid=meta-note]")).toContainText(L.metaNone);
  });

  test("the overview and templates tabs fit 360 to 1440 px and pass axe (CL-17)", async ({ page }) => {
    test.setTimeout(120_000);
    const bad: string[] = [];
    for (const p of ["/ar/admin/notifications", "/ar/admin/notifications?tab=templates", "/en/admin/notifications", "/he/admin/notifications"]) {
      await page.goto(p);
      await expectNoOverflow(page);
      bad.push(...(await axeSerious(page)).map((x) => `${p}: ${x}`));
    }
    expect(bad).toEqual([]);
  });
});

test("a member cannot open the admin notifications page", async ({ page }) => {
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="member"]) button').click();
  await expect(page).toHaveURL(/\/ar\/app$/);
  await page.goto("/ar/admin/notifications");
  await expect(page).toHaveURL(/\/ar\/app$/);
});
