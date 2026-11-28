import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import area from "../../src/i18n/messages/member-area.json";
import engagement from "../../src/i18n/messages/member-engagement.json";
import shell from "../../src/i18n/messages/app-shell-navigation.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// e2e flow 7, M6, CL-10 asks part (docs/plans/M4.md decision 1, task A1.5): A posts an ask, B replies privately (once),
// A sees the reply and gets ask_reply in-app and by email, C never sees B's reply, A closes and reopens the post,
// "Ask the community" from a job without insiders prefills the form, and every asks route fits 360 to 1440 px.
const A = area.ar.asks;
const E = engagement.ar.asks;
const S = shell.ar;
const UUID = "[0-9a-f-]{36}";

async function axe(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test.describe.serial("asks and offers: post, private reply, close and reopen (e2e 7, M6, CL-10)", () => {
  let a: string, b: string, c: string, aEmail: string, bEmail: string, cEmail: string;
  let pa: Page, pb: Page, pc: Page;
  let askId: string, title: string;
  const reply = `أستطيع المساعدة، انتقلت إلى المنتج قبل سنتين ${Date.now()}`;

  test.beforeAll(async ({}, info) => {
    aEmail = e2eEmail("asks", info, "a");
    bEmail = e2eEmail("asks", info, "b");
    cEmail = e2eEmail("asks", info, "c");
    a = await createMember(aEmail, { full_name_ar: `سائلة ${info.project.name}`, headline: "QA Lead" });
    b = await createMember(bEmail, { full_name_ar: `مجيب ${info.project.name}`, headline: "Product Manager" });
    c = await createMember(cEmail, { full_name_ar: `قارئة ${info.project.name}` });
    title = `أبحث عن شخص انتقل من QA إلى Product ${info.project.name} ${Date.now()}`;
  });

  test.afterAll(async () => {
    for (const p of [pa, pb, pc]) await p?.context().close();
  });

  test("A posts an ask with two tags and B sees it under Asks", async ({ browser }) => {
    pa = await signInAs(browser, aEmail);
    pb = await signInAs(browser, bEmail);
    // No tags field since review 16 Nov 2026 (UX-18): tags come with the address, as from a group page
    await pa.goto(`/ar/app/asks/new?tags=${encodeURIComponent("Product, تغيير مسار")}`);
    await expect(pa.locator('input[name="tags"]')).toHaveAttribute("type", "hidden");
    await expect(pa.locator('input[name="kind"]')).toHaveValue("ask"); // help requests only (PLAN D69)
    await pa.locator('input[name="title"]').fill(title);
    await pa.locator('textarea[name="body"]').fill("أفكر بالانتقال للمنتج بعد 9 سنوات في الجودة.");
    await pa.getByRole("button", { name: A.publish, exact: true }).click();
    await expect(pa).toHaveURL(new RegExp(`/ar/app/asks/${UUID}\\?posted=1$`));
    askId = pa.url().match(new RegExp(`asks/(${UUID})`))![1];
    await expect(pa.locator("main")).toContainText(E.posted);
    const [row] = await sql<{ kind: string; tags: string[]; member_id: string }>("select kind, tags, member_id from asks where id = $1", [askId]);
    expect(row).toEqual({ kind: "ask", tags: ["Product", "تغيير مسار"], member_id: a });

    await pb.goto("/ar/app/asks");
    await expect(pb.getByTestId("ask-list").getByRole("link", { name: new RegExp(title) })).toBeVisible();
  });

  test("B replies once: You replied, no second form, a forced second POST returns ?error=duplicate", async () => {
    await pb.goto(`/ar/app/asks/${askId}`);
    await pb.locator('textarea[name="message"]').fill(reply);
    await pb.getByRole("button", { name: A.reply, exact: true }).click();
    await expect(pb).toHaveURL(new RegExp(`/ar/app/asks/${askId}\\?replied=1$`));
    await expect(pb.locator("main")).toContainText(A.youReplied);
    await expect(pb.locator('textarea[name="message"]')).toHaveCount(0);

    // Forced POST: open another member's post and re-point its hidden ask_id at A's post. The database decides.
    const [{ id: other }] = await sql<{ id: string }>("insert into asks (member_id, kind, title) values ($1, 'offer', $2) returning id", [c, `عرض للتجربة ${Date.now()}`]);
    await pb.goto(`/ar/app/asks/${other}`);
    await pb.locator('input[name="ask_id"]').evaluate((el, id) => ((el as HTMLInputElement).value = id), askId);
    await pb.locator('textarea[name="message"]').fill("ردّ ثانٍ على المنشور نفسه");
    await pb.getByRole("button", { name: A.reply, exact: true }).click();
    await expect(pb).toHaveURL(new RegExp(`/ar/app/asks/${askId}\\?error=duplicate$`));
    await expect(pb.locator("main")).toContainText(E.error.duplicate);
    expect(await sql("select 1 from ask_replies where ask_id = $1 and member_id = $2", [askId, b])).toHaveLength(1);
  });

  test("A sees B's reply with B's name and Connect", async () => {
    await pa.goto(`/ar/app/asks/${askId}`);
    const replies = pa.getByTestId("ask-replies");
    await expect(replies).toContainText(reply);
    await expect(replies).toContainText(`مجيب ${test.info().project.name}`);
    await expect(replies.getByRole("link", { name: A.connect })).toHaveAttribute("href", `/ar/app/members/${b}`);
    await expect(pa.locator("main")).toContainText(`${A.repliesTitle} (1)`);
  });

  test("C opens the post and the page never contains B's reply", async ({ browser }) => {
    pc = await signInAs(browser, cEmail);
    await pc.goto(`/ar/app/asks/${askId}`);
    await expect(pc.locator('textarea[name="message"]')).toBeVisible();
    expect(await pc.content()).not.toContain(reply);
  });

  test("A gets ask_reply: an Activity update linking to the post and an email row", async () => {
    await expect.poll(async () => (await sql("select 1 from notifications where member_id = $1 and kind = 'ask_reply'", [a])).length).toBeGreaterThan(0);
    await pa.goto("/ar/app/activity?tab=updates");
    // each update is a button that marks itself as read on the way to its page (13 Nov 2026)
    await pa.locator('button[data-kind="ask_reply"]').first().click();
    await expect(pa).toHaveURL(new RegExp(`/ar/app/asks/${askId}$`));
    await expect.poll(async () => (await sql("select 1 from message_log where member_id = $1 and template = 'ask_reply' and channel = 'email'", [a])).length).toBeGreaterThan(0);
  });

  test("A closes the post: gone from B's All, closed under A's My posts, no reply form for C; then A reopens it", async () => {
    await pa.goto(`/ar/app/asks/${askId}`);
    await pa.getByRole("button", { name: A.close, exact: true }).click();
    await expect(pa).toHaveURL(new RegExp(`/ar/app/asks/${askId}$`));
    await expect(pa.getByRole("button", { name: A.reopen, exact: true })).toBeVisible();

    await pb.goto("/ar/app/asks");
    await expect(pb.locator("main")).not.toContainText(title);
    await pa.goto("/ar/app/asks?f=mine");
    const mine = pa.getByTestId("ask-list").getByRole("link", { name: new RegExp(title) });
    await expect(mine).toBeVisible();
    await expect(mine).toContainText(A.closed);
    await pc.goto(`/ar/app/asks/${askId}`);
    await expect(pc.locator("main")).toContainText(A.closed);
    await expect(pc.locator('textarea[name="message"]')).toHaveCount(0);

    await pa.goto(`/ar/app/asks/${askId}`);
    await pa.getByRole("button", { name: A.reopen, exact: true }).click();
    await expect(pa.getByRole("button", { name: A.close, exact: true })).toBeVisible();
    await pb.goto("/ar/app/asks");
    await expect(pb.getByTestId("ask-list")).toContainText(title);
  });

  test("the Community tabs show Asks; English and Hebrew detail pages render", async () => {
    await pa.goto("/ar/app/members");
    await expect(pa.getByRole("link", { name: S.asks, exact: true })).toHaveAttribute("href", "/ar/app/asks");
    await pa.goto(`/en/app/asks/${askId}`);
    await expect(pa.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(pa.locator("main")).toContainText(area.en.asks.repliesTitle);
    await pa.goto(`/he/app/asks/${askId}`);
    await expect(pa.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(pa.locator("main")).toContainText(area.he.asks.repliesTitle);
  });

  test("every asks route fits 360 to 1440 px and has no serious axe violations (CL-17)", async () => {
    test.setTimeout(120_000);
    for (const [p, path] of [[pa, "/ar/app/asks"], [pa, "/ar/app/asks/new"], [pa, `/ar/app/asks/${askId}`], [pc, `/ar/app/asks/${askId}`], [pb, "/ar/app/asks?f=mine"]] as const) {
      await p.goto(path);
      await expectNoOverflow(p);
      await axe(p, path);
    }
  });

  test("Ask the community on a job without insiders opens the form with the title prefilled", async ({}, info) => {
    const slug = `e2e-asks-${info.project.name}`;
    const company = `Asks Co ${info.project.name}`;
    const [{ id: cid }] = await sql<{ id: string }>(
      `insert into companies (slug, name, aliases, sync_enabled) values ($1, $2, array[lower($2)], false)
       on conflict (slug) do update set name = excluded.name returning id`, [slug, company]);
    const job = `E2E asks role ${Date.now()}`;
    // No poster (a deleted member's job) and nobody works there: the page shows "Ask the community" instead of insiders.
    const [{ id: jid }] = await sql<{ id: string }>(
      "insert into jobs (title, company, company_id, posted_by, description, source) values ($1, $2, $3, null, 'A role with no insiders for the asks e2e.', 'member') returning id",
      [job, company, cid]);
    await pa.goto(`/ar/app/jobs/${jid}`);
    await pa.getByRole("link", { name: area.ar.job.askCommunity }).click();
    await expect(pa).toHaveURL(/\/ar\/app\/asks\/new\?/);
    await expect(pa.locator('input[name="kind"]')).toHaveValue("ask"); // help requests only (PLAN D69)
    await expect(pa.locator('input[name="title"]')).toHaveValue(`${job} @ ${company}`);
  });
});

// Review A4: a server-side validation error keeps everything the member typed (the form runs through useActionState).
test("a refused post keeps the member's title, details and tags", async ({ browser }, info) => {
  const email = e2eEmail("asks", info, "keep");
  await createMember(email);
  const page = await signInAs(browser, email);
  await page.goto(`/ar/app/asks/new?tags=${encodeURIComponent("Product, تغيير مسار")}`);
  // Five characters for the browser, two after the server trims them: only the server refuses it.
  await page.locator('input[name="title"]').fill("ab   ");
  const body = `سطر أول من التفاصيل ${Date.now()}\nسطر ثانٍ`;
  await page.locator('textarea[name="body"]').fill(body);
  await page.getByRole("button", { name: A.publish, exact: true }).click();
  await expect(page.locator("main")).toContainText(E.error.title);
  await expect(page).toHaveURL(/\/ar\/app\/asks\/new(\?tags=.*)?$/);
  await expect(page.locator('textarea[name="body"]')).toHaveValue(body);
  await expect(page.locator('input[name="tags"]')).toHaveValue("Product, تغيير مسار");
  await expect(page.locator('input[name="title"]')).toHaveValue("ab   ");
  expect(await sql("select 1 from asks where body = $1", [body])).toHaveLength(0);

  await page.locator('input[name="title"]').fill("Looking for a CV review");
  await page.getByRole("button", { name: A.publish, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/ar/app/asks/${UUID}\\?posted=1$`));
  expect(await sql("select 1 from asks where body = $1 and kind = 'ask'", [body])).toHaveLength(1);
  await page.context().close();
});
