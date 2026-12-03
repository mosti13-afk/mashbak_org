import { expect, test } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import member from "../../src/i18n/messages/member-area.json";
import site from "../../src/i18n/messages/public-site.json";
import ops from "../../src/i18n/messages/admin-ops.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// D116 (3 Dec 2026, Mostafa: "do all the changes"): the UI and UX review (claude/ui-ux-review-2026-12-03.md).

test.beforeEach(clearRateLimits);

test("UI-02: the code step keeps the email whole, draws six boxes over one field and waits before a new code", async ({ page }, info) => {
  const email = e2eEmail("d116l", info, "a-rather-long-address-for-the-line");
  await createMember(email);
  await page.goto("/ar/login");
  await page.locator('input[name="email"][type="email"]').fill(email);
  await page.locator('input[name="email"][type="email"]').press("Enter");
  await expect(page).toHaveURL(/\/ar\/login\?step=code$/);
  // the address on its own line, one line high, never broken inside a word
  const line = page.getByTestId("login-email");
  await expect(line).toHaveText(email);
  const box = await line.boundingBox();
  expect(box!.height).toBeLessThan(34);
  // one real input: a pasted code fills the six boxes
  const code = page.getByTestId("login-code");
  await code.fill("2468");
  await expect(page.locator("label", { has: code }).locator("span.grid > span")).toHaveText(["2", "4", "6", "8", "", ""]);
  // a new code only after the countdown
  const resend = page.getByTestId("login-resend");
  await expect(resend).toBeDisabled();
  await expect(resend).toContainText("0:4");
  await expectNoOverflow(page, [360, 390, 1440]);
  await code.fill("246810");
  await code.press("Enter");
  await page.waitForURL(/\/ar\/app/);
});

test("UI-03: a field left empty on the join form says so under the field, in Arabic, and takes the focus", async ({ page }) => {
  await page.goto("/ar/apply");
  await page.getByRole("button", { name: site.ar.application.next }).click();
  const err = page.locator("[data-field-error]").first();
  await expect(err).toBeVisible();
  await expect(err).toHaveText(/مطلوب/);
  await expect(page.locator('[aria-invalid="true"]').first()).toBeFocused();
  const r = await err.boundingBox();
  // below the sticky header, inside the screen
  expect(r!.y).toBeGreaterThan(70);
  expect(r!.y + r!.height).toBeLessThan(page.viewportSize()!.height);
  // a list field (combobox): its message sits under the whole box and goes once a value is picked (review of D116)
  const list = page.locator("[data-field]:has(> button[aria-haspopup=listbox]):has(+ [data-field-error])").first();
  await expect(list).toBeVisible();
  const flagged = () => list.evaluate((el) => !!el.nextElementSibling?.hasAttribute("data-field-error"));
  expect(await flagged()).toBe(true);
  await list.locator("> button[aria-haspopup=listbox]").click();
  await list.getByRole("option").first().click();
  await expect.poll(flagged).toBe(false);
});

test("UI-07: the tour opens on Home only and once, even when the member leaves without touching it", async ({ browser }, info) => {
  const email = e2eEmail("d116t", info, `${Date.now() % 1_000_000}`);
  const id = await createMember(email);
  const page = await signInAs(browser, email);
  await sql("update profiles set tour_done_at = null where id = $1", [id]);
  await page.goto("/ar/app/members");
  await expect(page.getByTestId("app-tour")).toHaveCount(0);
  await page.goto("/ar/app");
  await expect(page.getByTestId("app-tour")).toHaveAttribute("data-step", "welcome");
  await expect.poll(async () => (await sql<{ done: boolean }>("select tour_done_at is not null as done from profiles where id = $1", [id]))[0].done).toBe(true);
  await page.reload();
  await expect(page.getByTestId("app-tour")).toHaveCount(0);
  await page.context().close();
});

test("UI-12, UI-24: a request is answered on the member's page, and sending one ends on a done moment", async ({ browser }, info) => {
  const me = e2eEmail("d116r", info, "me");
  const meId = await createMember(me);
  const fromId = await createMember(e2eEmail("d116r", info, "from"), { full_name_ar: "سلمى طلب", headline: "Engineer" });
  await sql("delete from connections where requester_id = $1 or recipient_id = $1", [meId]);
  await sql("insert into connections (requester_id, recipient_id, message) values ($1, $2, 'نحكي عن فريقك؟')", [fromId, meId]);
  const page = await signInAs(browser, me);
  await page.goto(`/ar/app/members/${fromId}`);
  const card = page.getByTestId("chat-incoming");
  await expect(card).toContainText("نحكي عن فريقك؟");
  await expectNoOverflow(page, [390, 1440]);
  await card.getByTestId("chat-incoming-accept").click();
  await page.waitForURL(/\/ar\/app\/activity\?accepted=/);
  expect((await sql<{ status: string }>("select status from connections where requester_id = $1 and recipient_id = $2", [fromId, meId]))[0].status).toBe("accepted");

  const other = await createMember(e2eEmail("d116r", info, "other"), { full_name_ar: "نور آخر" });
  await page.goto(`/ar/app/members/${other}?sent=1`);
  const done = page.getByTestId("chat-sent");
  await expect(done).toContainText(member.ar.members.chatSent);
  await expect(done.locator('[data-state="answered"]')).toBeVisible();
  await expect(done.getByRole("link", { name: guidance.ar.hub.next.other })).toHaveAttribute("href", "/ar/app/members");
  await page.context().close();
});

test("UI-13: an empty Updates tab speaks of updates, with Mashbakni resting", async ({ browser }, info) => {
  const me = e2eEmail("d116u", info, `${Date.now() % 1_000_000}`);
  const id = await createMember(me);
  await sql("delete from notifications where member_id = $1", [id]);
  const page = await signInAs(browser, me);
  await page.goto("/ar/app/activity?tab=updates");
  await expect(page.locator("main")).toContainText(member.ar.requests.emptyUpdates);
  await expect(page.locator('main [data-state="rest"]')).toBeVisible();
  await page.context().close();
});

test("UI-16: a job with no text has no empty box and one main action", async ({ browser }, info) => {
  const me = e2eEmail("d116j", info, "me");
  const id = await createMember(me);
  const title = `D116 job ${info.project.name} ${Date.now() % 100000}`;
  const [{ id: job }] = await sql<{ id: string }>("insert into jobs (title, company, description, posted_by, source, external_url) values ($1, 'Acme', '', $2, 'member', 'https://example.com/job') returning id", [title, id]);
  const page = await signInAs(browser, me);
  await page.goto(`/ar/app/jobs/${job}`);
  await expect(page.getByTestId("job-actions").locator(".btn")).toHaveCount(1);
  await expect(page.getByTestId("job-ask-mashbakni")).toBeVisible();
  await expect(page.getByTestId("job-text")).toHaveCount(0);
  await page.context().close();
});

test("UI-11: the job filters fold at every width and count the ones that are on", async ({ browser }, info) => {
  const me = e2eEmail("d116f", info, "me");
  await createMember(me);
  const page = await signInAs(browser, me);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ar/app/jobs");
  const fold = page.getByTestId("filters-fold");
  await expect(fold).toBeVisible();
  await expect(fold).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("filter-field")).toBeHidden();
  await page.goto("/ar/app/jobs?fld=finance&r=north");
  await expect(page.getByTestId("filters-count")).toHaveText("2");
  await expect(page.getByTestId("filter-field")).toBeVisible();
  await page.context().close();
});

test("UI-31, UI-33: settings switch on and off, and the members page starts with its search", async ({ browser }, info) => {
  const admin = e2eEmail("d116a", info, "admin");
  await createMember(admin, { role: "admin" });
  const page = await signInAs(browser, admin);
  await page.goto("/ar/admin/settings?key=COMING_EVENT#COMING_EVENT");
  const sw = page.getByTestId("setting-switch-COMING_EVENT");
  await expect(sw.locator("option")).toHaveText([ops.ar.settings.switchOn, ops.ar.settings.switchOff]);
  await expect(page.locator("main")).not.toContainText("COMING_EVENT");
  await page.goto("/ar/admin/members");
  const search = await page.locator('main form[role="search"]').boundingBox();
  const mentors = await page.getByTestId("mentor-requests").boundingBox();
  expect(search!.y).toBeLessThan(mentors!.y);
  await expectNoOverflow(page, [390, 1440]);
  await page.context().close();
});

test("UI-05: on a phone accept and reject stay at the bottom while an application is read", async ({ browser }, info) => {
  test.skip(info.project.name !== "mobile", "phone layout");
  const admin = e2eEmail("d116p", info, "admin");
  await createMember(admin, { role: "admin" });
  const email = e2eEmail("d116p", info, `app-${Date.now() % 100000}`);
  const [{ id }] = await sql<{ id: string }>(
    `insert into applications (full_name, email, phone, headline, company, years_experience, motivation, status, age_confirmed)
     values ('سماح عباس', $1, '+972500000104', 'Product Designer', 'Monday.com', 5, $2, 'pending', true) returning id`,
    [email, "التعرف على مصممين ومصممات من المجتمع. ".repeat(12)],
  );
  const page = await signInAs(browser, admin);
  await page.goto(`/ar/admin/applications?id=${id}`);
  const bar = page.getByTestId("review-actions");
  await expect(page.getByTestId("application-fields")).toBeVisible();
  const r = await bar.boundingBox();
  const h = page.viewportSize()!.height;
  expect(r!.y + r!.height).toBeLessThanOrEqual(h + 1);
  expect(r!.y + r!.height).toBeGreaterThan(h - 120);
  await page.context().close();
});
