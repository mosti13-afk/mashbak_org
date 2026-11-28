import { expect, test } from "@playwright/test";
import assistant from "../../src/i18n/messages/assistant.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Profile writer (e2e flow 9, A2, CL-14; docs/plans/M5.md task A1.5) with the fake driver: "Suggest" shows a headline and
// a bio; the form changes only on "Use this suggestion"; leaving without Save stores nothing; Save stores them.

const W = assistant.ar.writer;
const SAVE = "حفظ التغييرات";

test("suggest, show first, fill on request, save only on Save (flow 9, CL-14)", async ({ browser }, info) => {
  const email = e2eEmail("writer", info, "a");
  const id = await createMember(email, { headline: "محلل بيانات", company: "شركة الاختبار", years_experience: 5, bio: null });
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/profile/edit/about"); // the writer sits with the bio, in "About me" (PLAN D92)
  const form = page.locator("form#edit");
  const writer = page.getByTestId("profile-writer");

  await writer.getByRole("button", { name: W.open }).click();
  // three short questions, all optional (PLAN D95); the first one is answered here
  await expect(writer.getByText(W.intro)).toBeVisible();
  for (const q of W.q) await expect(writer.getByRole("textbox", { name: q.l })).toBeVisible();
  await writer.getByTestId("writer-q1").fill("قدت مشروع تحليل بيانات");
  await writer.getByRole("button", { name: W.go, exact: true }).click();
  const card = page.getByTestId("profile-writer-suggestion");
  await expect(card).toContainText("محلل بيانات في شركة الاختبار");
  await expect(card).toContainText("بخبرة 5 سنوات");
  // Nothing in the form changed yet.
  await expect(form.locator('input[name="headline"]')).toHaveValue("محلل بيانات");
  await expect(form.locator('textarea[name="bio"]')).toHaveValue("");
  await expectNoOverflow(page, [360, 390, 1440]);

  // Leaving without Save stores nothing.
  await page.goto("/ar/app");
  expect((await sql<{ headline: string; bio: string | null }>("select headline, bio from profiles where id = $1", [id]))[0]).toEqual({ headline: "محلل بيانات", bio: null });

  await page.goto("/ar/app/profile/edit/about"); // the writer sits with the bio, in "About me" (PLAN D92)
  await writer.getByRole("button", { name: W.open }).click();
  await writer.getByRole("button", { name: W.go, exact: true }).click();
  await writer.getByRole("button", { name: W.use }).click();
  await expect(form.locator('input[name="headline"]')).toHaveValue("محلل بيانات في شركة الاختبار");
  await expect(form.locator('textarea[name="bio"]')).toHaveValue(/بخبرة 5 سنوات/);
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=about$/);
  const [row] = await sql<{ headline: string; bio: string }>("select headline, bio from profiles where id = $1", [id]);
  expect(row.headline).toBe("محلل بيانات في شركة الاختبار");
  expect(row.bio).toContain("بخبرة 5 سنوات");
  await page.context().close();
});
