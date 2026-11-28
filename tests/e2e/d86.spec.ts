import { expect, test } from "@playwright/test";
import admin from "../../src/i18n/messages/admin.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D86: Admin > Notifications > Send on WhatsApp. Outside production without a WhatsApp account id the dropdown
// holds sample templates: picking one changes the variables, the image step and the preview; the recipients dropdown
// switches between a phone list and members (picked by name here), counted live; the test goes to the admin's number
// (simulated in tests).
const C = admin.ar.notifications.campaign;

test.beforeEach(clearRateLimits);

test("send on WhatsApp: template dropdown, variables, preview, recipients and a test", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}`;
  const me = e2eEmail("d86", info, tag);
  await createMember(me, { role: "admin", phone: "+972501110086" });
  const rana = e2eEmail("d86r", info, tag);
  await createMember(rana, { full_name_ar: `رنا ${tag}`, phone: "+972501110087" });
  // Picked members go by "community news", off on WhatsApp by default (D87): this member turned it on
  await sql(`update profiles set notify_prefs = jsonb_build_object('news', jsonb_build_object('email', true, 'whatsapp', true, 'sms', false)) where lower(email) = lower($1)`, [rana]);
  const page = await signInAs(browser, me);
  await page.goto("/ar/admin/notifications?tab=campaign");
  await expect(page.getByRole("link", { name: C.tab })).toBeVisible();

  const tpl = page.getByTestId("campaign-template");
  await expect(tpl).toHaveValue("mashbak_event_invite|ar");
  await expect(page.getByTestId("campaign-pending")).toContainText("mashbak_waiting");
  // Two variables (first name, fixed text) and a header image
  const vars = page.getByTestId("campaign-vars");
  await expect(vars.getByRole("combobox")).toHaveCount(2);
  await expect(page.getByTestId("campaign-image-step")).toContainText(C.imageNeeded);
  await vars.getByPlaceholder(C.varTextPh.replace("{n}", "2")).fill("عشاء القادة");
  const preview = page.getByTestId("campaign-preview").filter({ visible: true });
  await expect(preview.getByTestId("campaign-preview-body")).toContainText("ندعوك إلى عشاء القادة");
  await expect(preview).toContainText("سأحضر");

  // A template with one variable and no image
  await tpl.selectOption("mashbak_hello|ar");
  await expect(vars.getByRole("combobox")).toHaveCount(1);
  await expect(page.getByTestId("campaign-image-step")).toHaveCount(0);

  // A pasted list fills the name in the preview
  await page.getByRole("textbox", { name: C.list }).fill("0501110088,سارة\n0501110089,علي");
  await expect(page.getByTestId("campaign-count").filter({ visible: true })).toContainText(C.countValid.replace("{n}", "2"));
  await expect(preview.getByTestId("campaign-preview-body")).toContainText("مرحبًا سارة");

  // Members picked by name, counted by the server
  await page.getByTestId("campaign-audience").selectOption("pick");
  const pick = page.getByTestId("campaign-pick");
  await pick.getByRole("searchbox").fill(`رنا ${tag}`);
  await pick.getByRole("checkbox").first().check();
  await expect(page.getByTestId("campaign-count").filter({ visible: true })).toContainText(C.willGet.replace("{n}", "1"));
  await expect(preview.getByTestId("campaign-preview-body")).toContainText("مرحبًا رنا");
  await expect(page.getByTestId("campaign-confirm")).toBeEnabled();

  // The recipients' other choices
  await page.getByTestId("campaign-audience").selectOption("event");
  await expect(page.getByText(C.subset, { exact: true }).or(page.getByText(C.noEvents))).toBeVisible();
  await expect(page.getByTestId("campaign-count").filter({ visible: true })).not.toContainText(C.counting);

  await expectNoOverflow(page, [390, 1440]);
  await page.screenshot({ path: info.outputPath("d86-1440.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.screenshot({ path: info.outputPath("d86-390.png"), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });

  // Test to my number, before anyone is picked: simulated outside production
  await page.getByTestId("campaign-audience").selectOption("pick");
  await page.getByTestId("campaign-pick").getByRole("checkbox").first().uncheck();
  await page.getByRole("button", { name: C.testBtn }).click();
  await expect(page.getByRole("status").filter({ hasText: C.testResult.simulated })).toBeVisible();
  await page.context().close();
});
