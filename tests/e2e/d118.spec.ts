import { expect, test } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import member from "../../src/i18n/messages/member-area.json";
import opps from "../../src/i18n/messages/member-opportunities.json";
import ops from "../../src/i18n/messages/admin-ops.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D118 (Mostafa, 7 Dec 2026: "ask them once"): Home asks a member with a CV once whether the team may pass it to a
// partner company for a specific job; the profile's CV part changes it; the admin member page shows it.
const C = guidance.ar.hub.cvShare;
const P = ops.ar.members.page;

test.beforeEach(clearRateLimits);

test("home asks once about passing the CV on, and the profile switch changes it", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}`;
  const me = e2eEmail("d118", info, tag);
  const id = await createMember(me);
  await sql("update profiles set cv_url = 'https://example.com/cv.pdf', news_wa_asked_at = now() where id = $1", [id]);
  const page = await signInAs(browser, me);
  await page.goto("/ar/app");
  const card = page.getByTestId("cv-share-ask");
  await expect(card).toContainText(C.title);
  await expectNoOverflow(page, [390, 1440]);
  await card.getByRole("button", { name: C.yes }).click();
  await expect(page.getByTestId("cv-share-done")).toContainText(C.doneYes);
  await expect(page.getByTestId("cv-share-ask")).toHaveCount(0);
  expect((await sql<{ s: boolean }>("select cv_share as s from profiles where id = $1", [id]))[0].s).toBe(true);
  await page.goto("/ar/app");
  await expect(page.getByTestId("cv-share-ask")).toHaveCount(0);

  await page.goto("/ar/app/profile/edit/contact");
  const sw = page.getByTestId("cv-share-switch");
  await expect(sw).toContainText(member.ar.profile.cvShare);
  await expect(sw.getByRole("checkbox")).toBeChecked();
  await expectNoOverflow(page, [390, 1440]);
  await sw.locator("label").click();
  await page.getByRole("button", { name: opps.ar.profile.save, exact: true }).click();
  await expect(page).toHaveURL(/saved=contact/);
  expect((await sql<{ s: boolean }>("select cv_share as s from profiles where id = $1", [id]))[0].s).toBe(false);
  await page.context().close();
});

test("the WhatsApp news question goes first; the CV question comes after it", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}`;
  const me = e2eEmail("d118n", info, tag);
  const id = await createMember(me, { phone: "+972501190118" });
  await sql("update profiles set cv_url = 'https://example.com/cv.pdf' where id = $1", [id]);
  const page = await signInAs(browser, me);
  await page.goto("/ar/app");
  await expect(page.getByTestId("news-wa-ask")).toBeVisible();
  await expect(page.getByTestId("cv-share-ask")).toHaveCount(0);
  await page.getByTestId("news-wa-no").click();
  await expect(page.getByTestId("news-wa-done")).toBeVisible();
  await expect(page.getByTestId("cv-share-ask")).toBeVisible();
  await page.getByTestId("cv-share-no").click();
  await expect(page.getByTestId("cv-share-done")).toContainText(C.doneNo);
  expect((await sql<{ s: boolean }>("select cv_share as s from profiles where id = $1", [id]))[0].s).toBe(false);
  await page.context().close();
});

test("a member without a CV is not asked, and the admin page shows the consent", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}`;
  const plain = e2eEmail("d118p", info, tag);
  const pid = await createMember(plain);
  await sql("update profiles set news_wa_asked_at = now() where id = $1", [pid]);
  const m = await signInAs(browser, plain);
  await m.goto("/ar/app");
  await expect(m.locator("main")).toBeVisible();
  await expect(m.getByTestId("cv-share-ask")).toHaveCount(0);
  await m.context().close();

  const admin = e2eEmail("d118a", info, tag);
  await createMember(admin, { role: "admin" });
  await sql("update profiles set cv_url = 'https://example.com/cv.pdf', cv_share = true, cv_share_at = now() where id = $1", [pid]);
  const a = await signInAs(browser, admin);
  await a.goto(`/ar/admin/members/${pid}`);
  const box = a.getByTestId("member-cv");
  await expect(box).toContainText(P.cvOpen);
  await expect(a.getByTestId("cv-share")).toHaveText(P.cvShareYes);
  await expectNoOverflow(a, [390, 1440]);
  await a.context().close();
});
