import { expect, test } from "@playwright/test";
import assistant from "../../src/i18n/messages/assistant.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Referral draft (M3 drafting, decision 16; docs/plans/M5.md task A1.5) with the fake driver: pick an insider, "Draft it
// with Mashbakni" shows a draft card, the message box is unchanged until "Use this draft".

const P = assistant.ar.pitch;

test("draft card first, message box filled only on Use this draft (M3 drafting)", async ({ browser }, info) => {
  const t = info.project.name.replace(/[^a-z0-9]/gi, "").toLowerCase();
  const name = `E2E Draft Co ${t}`;
  const [{ id: cid }] = await sql<{ id: string }>(
    `insert into companies (slug, name, aliases, sync_enabled) values ($1, $2, array[lower($2)], false)
     on conflict (slug) do update set name = excluded.name returning id`, [`e2e-draft-${t}`, name]);
  const email = e2eEmail("draft", info, "a");
  const a = await createMember(email, { full_name_ar: `رنا ${t}`, full_name_en: `Rana ${t}`, headline: "مهندسة", years_experience: 4 });
  const b = await createMember(e2eEmail("draft", info, "b"), { full_name_ar: `بشير ${t}`, full_name_en: `Bashir ${t}`, company: name, company_id: cid, open_to_referrals: true });
  await sql("delete from jobs where company_id = $1", [cid]);
  await sql("delete from ai_calls where member_id = $1", [a]);
  const [{ id: job }] = await sql<{ id: string }>(
    `insert into jobs (title, company, company_id, posted_by, description, source) values ($1, $2, $3, $4, 'An e2e job description that is long enough.', 'member') returning id`,
    [`E2E draft role ${t}`, name, cid, b]);

  const page = await signInAs(browser, email);
  await page.goto(`/ar/app/jobs/${job}`);
  const box = page.getByTestId("referral-box");
  await box.locator(`[data-insider-id="${b}"] input[type="radio"]`).check();
  const message = box.locator('textarea[name="message"]');
  await message.fill("مسودتي");
  await box.getByTestId("referral-draft").click();
  const card = box.getByTestId("referral-draft-card");
  await expect(card).toContainText(`مرحبًا بشير،`);
  await expect(card).toContainText(`E2E draft role ${t}`);
  await expect(message).toHaveValue("مسودتي"); // unchanged until Use this draft
  await expectNoOverflow(page, [360, 390, 1440]);

  await card.getByRole("button", { name: P.use }).click();
  await expect(card).toHaveCount(0);
  await expect(message).toHaveValue(/^مرحبًا بشير،/);
  // The counter follows the filled text.
  const n = (await message.inputValue()).trim().length;
  await expect(box.getByText(`${n}/1500`)).toBeVisible();
  await page.context().close();
});
