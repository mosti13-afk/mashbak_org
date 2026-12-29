import { expect, test } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import ops from "../../src/i18n/messages/admin-ops.json";
import { clearRateLimits, phoneFor, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D90: Home asks once about community news on WhatsApp; the answer sticks. Admin > Members > one member corrects
// a phone number, keeps what was typed on an error, and shows the member's channels.
const N = guidance.ar.hub.newsWa;
const P = ops.ar.members.page;

test.beforeEach(clearRateLimits);

test("home asks once about community news on WhatsApp", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}`;
  const me = e2eEmail("d90", info, tag);
  await createMember(me, { phone: "+972501190090" });
  const page = await signInAs(browser, me);
  await page.goto("/ar/app");
  const card = page.getByTestId("news-wa-ask");
  await expect(card).toContainText(N.title);
  await expectNoOverflow(page, [390, 1440]);
  await card.getByRole("button", { name: N.yes }).click();
  await expect(page.getByTestId("news-wa-done")).toContainText(N.doneYes);
  await expect(page.getByTestId("news-wa-ask")).toHaveCount(0);
  const [row] = await sql<{ on: boolean; asked: boolean }>(
    "select (notify_prefs->'news'->>'whatsapp')::boolean as on, news_wa_asked_at is not null as asked from profiles where lower(email) = lower($1)", [me]);
  expect(row).toEqual({ on: true, asked: true });
  await page.goto("/ar/app");
  await expect(page.getByTestId("news-wa-ask")).toHaveCount(0);
  await page.context().close();
});

test("admin corrects a member's phone on the member page", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}`;
  const admin = e2eEmail("d90a", info, tag);
  await createMember(admin, { role: "admin" });
  const who = e2eEmail("d90m", info, tag);
  const id = await createMember(who, { full_name_ar: `سلمى ${tag}`, phone: "+972501190091" });
  const page = await signInAs(browser, admin);
  await page.goto(`/ar/admin/members?q=${encodeURIComponent(who)}`);
  await page.getByTestId("member-manage").first().click();
  await expect(page).toHaveURL(new RegExp(`/ar/admin/members/${id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`سلمى ${tag}`);
  await expectNoOverflow(page, [390, 1440]);

  // A wrong number: an error, and what was typed stays
  await page.getByLabel(P.nameEn).fill(`Salma ${tag}`);
  await page.getByLabel(P.phone).fill("12");
  await page.getByRole("button", { name: P.save }).click();
  await expect(page.getByRole("alert").filter({ hasText: P.badPhone })).toBeVisible();
  await expect(page.getByLabel(P.nameEn)).toHaveValue(`Salma ${tag}`);

  await page.getByLabel(P.phone).fill(phoneFor(who).replace("+972", "0"));
  await page.getByRole("button", { name: P.save }).click();
  await expect(page.getByRole("status").filter({ hasText: P.saved })).toBeVisible();
  const [row] = await sql<{ phone: string; full_name_en: string }>("select phone, full_name_en from profiles where id = $1", [id]);
  expect(row).toEqual({ phone: phoneFor(who), full_name_en: `Salma ${tag}` });
  await page.context().close();
});
