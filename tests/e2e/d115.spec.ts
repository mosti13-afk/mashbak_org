import { expect, test } from "@playwright/test";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D115 (security review of D114): an account first opened by phone has an email nobody proved. The admin member
// page says so, next to the same badge for the phone number.
test("D115: the admin member page says whether the member's email was confirmed", async ({ browser }, info) => {
  const admin = e2eEmail("d115", info, "admin");
  await createMember(admin, { role: "admin" });
  const id = await createMember(e2eEmail("d115", info, "member"), { phone: "+972501150001" });
  await sql("update users set email_verified_at = null where id = $1", [id]);
  const page = await signInAs(browser, admin);
  await page.goto(`/ar/admin/members/${id}`);
  const badge = page.getByTestId("email-verified");
  await expect(badge).toHaveText("البريد غير مؤكد");
  await badge.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/d115-member-${info.project.name}.png` });
  await expectNoOverflow(page, [390, 1440]);
  await sql("update users set email_verified_at = now() where id = $1", [id]);
  await page.reload();
  await expect(page.getByTestId("email-verified")).toHaveText("البريد مؤكد");
  await page.context().close();
});
