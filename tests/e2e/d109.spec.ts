import { expect, test } from "@playwright/test";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// The decisions of 2 Dec 2026 after the full analysis, in a real browser, Arabic:
// D109 the jobs question on a phone and the seventh goal, D110 a rejection told the next working morning, D111 a slimmer home page,
// D112 live notifications, D113 the topics of questions to Mashbakni for the team.

test("D109: the three answers to «هل تهمّك عروض عمل جديدة؟» fit a phone, one per row", async ({ browser }, info) => {
  const me = e2eEmail("d109", info, "jobs");
  await createMember(me);
  const page = await signInAs(browser, me);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar/app/jobs");
  const buttons = page.getByTestId("jobs-question").locator("button[name='job_search']");
  await expect(buttons).toHaveCount(3);
  const boxes = await buttons.evaluateAll((els) => els.map((e) => ({ cut: e.scrollWidth > e.clientWidth + 1, y: Math.round(e.getBoundingClientRect().top), w: Math.round(e.getBoundingClientRect().width) })));
  expect(boxes.every((b) => !b.cut), JSON.stringify(boxes)).toBe(true);
  expect(new Set(boxes.map((b) => b.y)).size).toBe(3);
  expect(new Set(boxes.map((b) => b.w)).size).toBe(1);
  await page.getByTestId("jobs-question").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/d109-jobs-question-${info.project.name}.png` });
  await expectNoOverflow(page, [360, 390, 1440]);
  await page.context().close();
});

test("D109: the welcome questions offer «التطوّر في دوري الحالي»", async ({ browser }, info) => {
  const me = e2eEmail("d109", info, "goal");
  const id = await createMember(me);
  await sql("update profiles set onboarded_at = null where id = $1", [id]);
  const page = await signInAs(browser, me);
  await page.goto("/ar/app");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("ما هدفك المهني الحالي؟");
  await expect(dialog.getByText("التطوّر في دوري الحالي", { exact: true })).toBeVisible();
  await page.screenshot({ path: `test-results/d109-goal-${info.project.name}.png` });
  await page.context().close();
});

test("D110: rejecting an application sends nothing now and says when the notice goes out", async ({ browser }, info) => {
  const admin = e2eEmail("d110", info, "admin");
  await createMember(admin, { role: "admin" });
  const email = e2eEmail("d110", info, "applicant");
  const [{ id }] = await sql<{ id: string }>(
    `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed)
     values ('مرشّحة للرفض', $1, '+972500000931', 'Engineer', 2, '', true) returning id`,
    [email],
  );
  const page = await signInAs(browser, admin);
  await page.goto(`/ar/admin/applications?id=${id}`);
  const form = page.getByTestId("review-form");
  await form.getByRole("button", { name: "رفض", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("يُرسل الرفض صباح يوم العمل التالي");
  await page.screenshot({ path: `test-results/d110-dialog-${info.project.name}.png` });
  await page.locator('textarea[name="reject_reason"]').fill("خبرة أقل من أربع سنوات");
  await page.getByTestId("reject-send").click();
  await page.waitForURL(/done=rejected/);
  await page.goto(`/ar/admin/applications?status=rejected&id=${id}`);
  await expect(page.getByTestId("reject-notice")).toContainText("يُرسل إشعار الرفض في");
  await page.screenshot({ path: `test-results/d110-notice-${info.project.name}.png` });
  expect(await sql("select 1 from message_log where template = 'application_rejected' and lower(recipient) = lower($1)", [email])).toHaveLength(0);
  const [row] = await sql<{ due: boolean }>("select reject_notify_at > now() and extract(hour from reject_notify_at at time zone 'Asia/Jerusalem') = 10 as due from applications where id = $1", [id]);
  expect(row.due).toBe(true);
  await page.context().close();
});

test("D111: a newcomer sees who joined; later the home page is shorter, and the profile bar can be put away", async ({ browser }, info) => {
  const fresh = e2eEmail("d111", info, "fresh");
  const old = e2eEmail("d111", info, "old");
  await createMember(fresh, { phone: "+972501190111" });
  const oldId = await createMember(old, { phone: "+972501190112" });
  await sql("update profiles set created_at = now() - interval '30 days' where id = $1", [oldId]);

  const a = await signInAs(browser, fresh);
  await a.setViewportSize({ width: 390, height: 844 });
  await a.goto("/ar/app");
  await expect(a.getByTestId("home-new-members")).toBeVisible();
  // On a phone Mashbakni is the centre tab; the button beside the search shows from the wide layout up
  await expect(a.getByTestId("home-ask")).toBeHidden();
  await a.setViewportSize({ width: 1440, height: 900 });
  await expect(a.getByTestId("home-ask")).toBeVisible();
  await a.context().close();

  const b = await signInAs(browser, old);
  await b.setViewportSize({ width: 390, height: 844 });
  await b.goto("/ar/app");
  await expect(b.getByTestId("home-week")).toBeVisible();
  await expect(b.getByTestId("home-new-members")).toHaveCount(0);
  await expect(b.getByTestId("news-wa-ask")).toHaveCount(0);
  const bar = b.getByTestId("profile-completion");
  await expect(bar).toBeVisible();
  await b.screenshot({ path: `test-results/d111-home-${info.project.name}.png`, fullPage: true });
  await b.getByTestId("completion-hide").click();
  await b.waitForURL(/\/ar\/app$/);
  await expect(b.getByTestId("profile-completion")).toHaveCount(0);
  await b.reload();
  await expect(b.getByTestId("profile-completion")).toHaveCount(0);
  // The Profile page keeps it
  await b.goto("/ar/app/profile");
  await expect(b.getByTestId("profile-completion")).toBeVisible();
  await expectNoOverflow(b, [390, 1440]);
  await b.context().close();
});

test("D112: a new notification reaches the open page: the bell counts it and a toast names it", async ({ browser }, info) => {
  const me = e2eEmail("d112", info, `me${Date.now() % 1_000_000}`); // a member of this run only: the bell must read 1
  const id = await createMember(me);
  const page = await signInAs(browser, me);
  await page.goto("/ar/app");
  // The page as the member returns to its tab: it asks the server again (as it does once a minute)
  const back = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // The baseline: the page has heard from the server at least once, and nothing is unread
  const heard = page.waitForResponse((r) => r.url().includes("/api/live") && r.ok());
  await back();
  await heard;
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("live-toast")).toHaveCount(0);
  const title = `طلب تشبيك من عضوة ${info.project.name}`;
  await sql("insert into notifications (member_id, kind, title, body, link) values ($1, 'test', $2::jsonb, '{}'::jsonb, null)", [id, JSON.stringify({ ar: title })]);
  await expect(async () => {
    await back();
    await expect(page.getByTestId("live-toast")).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
  const toast = page.getByTestId("live-toast");
  await expect(toast).toContainText(title);
  // The bell: the top bar on a phone, the sidebar row on a wide screen; either way its link now carries the number
  await expect(page.locator('a[href$="/app/activity"]:visible .dot')).toHaveText("1");
  await page.screenshot({ path: `test-results/d112-toast-${info.project.name}.png` });
  await expectNoOverflow(page, [390, 1440]);
  await page.getByTestId("live-toast-view").click();
  await page.waitForURL(/\/ar\/app\/activity\?tab=updates/);
  await expect(page.locator("main")).toContainText(title);
  // Marked read on the same page: the server counts again and the bell follows at once, although the number it sends
  // (0) is the one this page was loaded with (review of D112)
  await page.getByRole("button", { name: "اعتبار الكل مقروءًا" }).click();
  await expect(page.locator('a[href$="/app/activity"]:visible .dot')).toHaveCount(0);
  await page.context().close();
});

test("D113: the admin overview shows what members ask Mashbakni about", async ({ browser }, info) => {
  const admin = e2eEmail("d113", info, "admin");
  await createMember(admin, { role: "admin" });
  await sql("insert into ai_topics_weekly (week, topic, n) values (date_trunc('week', now() at time zone 'Asia/Jerusalem')::date, 'salary', 3) on conflict (week, topic) do update set n = ai_topics_weekly.n + 3");
  const page = await signInAs(browser, admin);
  await page.goto("/ar/admin");
  const card = page.getByTestId("insight-topics");
  await expect(card).toContainText("مواضيع الأسئلة لمشبكني");
  await expect(card).toContainText("الراتب والتفاوض");
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/d113-topics-${info.project.name}.png` });
  await page.context().close();
});
