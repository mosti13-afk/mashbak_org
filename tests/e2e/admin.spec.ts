import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import dict from "../../src/i18n/messages/app-dictionary.json";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, sql } from "./db";
import { expectNoOverflow } from "./members";

// Admin core (e2e flow 11; D3 email part, D4, D9 to D12, CL-15, CL-17; docs/plans/M2.md task A3.9). Projects share mashbak_e2e,
// so every test uses data unique to its project and run (decision 17) and restores what it changes through the admin UI
// (which revalidates the public pages).
const T = dict.ar;
const A = adminJson.ar;
const tag = () => `${test.info().project.name}-${Date.now()}`;

async function demoAdmin(page: Page) {
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
}

/** Opens a <details> card and returns it. */
async function open(card: Locator): Promise<Locator> {
  await card.locator("summary").first().click();
  return card;
}

const saveIn = (scope: Locator) => scope.getByRole("button", { name: T.common.save, exact: true });
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe("admin as the demo admin", () => {
  test.beforeEach(async ({ page }) => demoAdmin(page));

  test("edits a FAQ answer and the FAQ page shows it (D4)", async ({ page }) => {
    const mark = tag();
    await page.goto("/ar/admin/faqs");
    const card = await open(page.locator("details.card").first());
    const answer = card.locator('textarea[name="answer_ar"]');
    const original = await answer.inputValue();
    await answer.fill(`${original} ${mark}`);
    await saveIn(card).click();
    await expect(page).toHaveURL(/\/ar\/admin\/faqs\?saved=1$/);
    await page.goto("/ar/faq");
    await expect(page.locator("main")).toContainText(mark);

    await page.goto("/ar/admin/faqs");
    const again = await open(page.locator("details.card").first());
    await again.locator('textarea[name="answer_ar"]').fill(original);
    await saveIn(again).click();
    await expect(page).toHaveURL(/saved=1/);
  });

  test("a program set inactive leaves the programs page, then comes back (D4)", async ({ page }) => {
    const [p] = await sql<{ slug: string; title: string }>("select slug, title->>'ar' as title from programs where is_active order by sort_order limit 1");
    expect(p, "an active seeded program").toBeTruthy();
    const toggle = async (on: boolean) => {
      await page.goto("/ar/admin/programs");
      const card = await open(page.locator(`#program-${p.slug}`));
      await card.locator('input[name="is_active"]').setChecked(on);
      await saveIn(card).click();
      await expect(page).toHaveURL(/\/ar\/admin\/programs\?saved=1$/);
    };
    await toggle(false);
    await page.goto("/ar/our_programs");
    await expect(page.locator("main")).not.toContainText(p.title);
    await toggle(true);
    await page.goto("/ar/our_programs");
    await expect(page.locator("main")).toContainText(p.title);
  });

  test("HERO_FACTS companies shows on the landing page (Q23)", async ({ page }) => {
    const value = `+${100 + (Date.now() % 800)}`;
    const save = async (v: string) => {
      await page.goto("/ar/admin/settings");
      const card = await open(page.locator("#HERO_FACTS"));
      const field = card.locator('input[name="companies_ar"]');
      const before = await field.inputValue();
      await field.fill(v);
      await saveIn(card).click();
      await expect(page).toHaveURL(/saved=1&key=HERO_FACTS/);
      return before;
    };
    const original = await save(value);
    await page.goto("/ar");
    await expect(page.locator("main")).toContainText(value);
    await save(original);
  });

  test("invalid settings JSON is refused with an error (D11)", async ({ page }) => {
    await page.goto("/ar/admin/settings");
    const card = await open(page.locator("#CONTACT_INFO"));
    await card.locator('textarea[name="value"]').fill("{ not json");
    await saveIn(card).click();
    await expect(page).toHaveURL(/error=json&key=CONTACT_INFO/);
    await expect(page.locator("#CONTACT_INFO").getByRole("alert")).toContainText(A.settings.bad);

    // A section with an unsafe SVG is refused and names the field (decision 18)
    const hero = await open(page.locator("#HERO_SECTION"));
    const value = hero.locator('textarea[name="value"]');
    const json = JSON.parse(await value.inputValue()) as Record<string, unknown>;
    await value.fill(JSON.stringify({ ...json, badgeIconSvg: '<svg onload="alert(1)"></svg>' }));
    await saveIn(hero).click();
    await expect(page).toHaveURL(/error=invalid&key=HERO_SECTION/);
    await expect(page.locator("#HERO_SECTION").getByRole("alert")).toContainText("badgeIconSvg: svg");
  });

  test("a long list shows 30 rows a page with previous and next (site review, 13 Nov 2026)", async ({ page }) => {
    const [{ n }] = await sql<{ n: number }>("select count(*)::int as n from dropdown_options where type = 'CITY' and status = 'approved'");
    expect(n, "the seed has more than one page of cities").toBeGreaterThan(30);
    await page.goto("/ar/admin/dropdowns?type=CITY");
    const rows = page.locator("main ul.card > li");
    await expect(rows).toHaveCount(30);
    const pager = page.getByTestId("pager");
    await expect(pager).toContainText(A.ui.pageOf.replace("{page}", "1").replace("{pages}", String(Math.ceil(n / 30))));
    await expect(pager.getByRole("link", { name: A.ui.prev })).toHaveCount(0); // nothing before the first page
    const first = await rows.first().innerText();
    await pager.getByRole("link", { name: A.ui.next }).click();
    await expect(page).toHaveURL(/type=CITY&page=2$/);
    await expect(rows.first()).not.toHaveText(first);
    await expect(page.getByTestId("pager").getByRole("link", { name: A.ui.prev })).toBeVisible();
    await expectNoOverflow(page, [390, 1440]);
    // a page past the end is the last page, not an empty one
    await page.goto("/ar/admin/dropdowns?type=CITY&page=999");
    expect(await rows.count()).toBeGreaterThan(0);
  });

  test("approving a city suggestion adds it to the application form (D10)", async ({ page, browser }) => {
    const city = `E2E City ${tag()}`;
    await sql("insert into dropdown_options (type, key, label, status, is_active) values ('CITY', $1, '{}', 'pending', false)", [city]);
    try {
      await page.goto("/ar/admin/dropdowns");
      const row = page.getByTestId("pending-option").filter({ hasText: city });
      await row.getByRole("button", { name: A.dropdowns.approve }).click();
      await expect(page).toHaveURL(/type=CITY&saved=1/);
      await expect(page.getByTestId("pending-option").filter({ hasText: city })).toHaveCount(0);
      // Signed-in members and admins are sent from the application page to /app, so a visitor checks it
      const ctx = await browser.newContext();
      const visitor = await ctx.newPage();
      await visitor.goto("/ar/application");
      expect(await visitor.content()).toContain(city);
      await ctx.close();
    } finally {
      await sql("delete from dropdown_options where key = $1", [city]);
    }
  });

  test("replying to a contact message emails the sender and marks it replied (D9)", async ({ page }) => {
    const mark = tag();
    const email = `sender-${mark}@mashbak.test`;
    const [m] = await sql<{ id: string }>(
      "insert into contact_messages (name, email, subject, message, locale) values ('E2E Sender', $1, 'E2E', $2, 'en') returning id",
      [email, `Hello ${mark}`],
    );
    await page.goto("/ar/admin/messages");
    const card = page.getByTestId("contact-message").filter({ hasText: mark });
    await expect(card.locator('select[name="lang"]')).toHaveValue("en");
    await card.locator('textarea[name="reply"]').fill(`Thanks ${mark}`);
    await card.getByRole("button", { name: A.messages.send }).click();
    await expect(page).toHaveURL(/\/ar\/admin\/messages\?replied=1$/);
    const [row] = await sql<{ replied_at: string | null }>("select replied_at from contact_messages where id = $1", [m.id]);
    expect(row.replied_at).not.toBeNull();
    await expect.poll(async () => (await sql("select 1 from message_log where template = 'contact_reply' and recipient = $1", [email])).length).toBeGreaterThan(0);
  });

  test("a template subject override is used by a test send and listed in the delivery log (CL-15)", async ({ page }) => {
    const mark = tag();
    const to = `test-${mark}@mashbak.test`;
    const key = "application_approved";
    await page.goto("/ar/admin/notifications?tab=templates");
    const card = await open(page.locator(`#${key}`));
    await card.locator('input[name="subject_ar"]').fill(`E2E ${mark}`);
    await saveIn(card).click();
    await expect(page).toHaveURL(/tab=templates&saved=1/);

    await page.goto("/ar/admin/notifications");
    await page.locator('select[name="template"]').selectOption(key);
    await page.locator('select[name="lang"]').selectOption("ar");
    await page.locator('input[name="to"]').fill(to);
    await page.getByRole("button", { name: adminJson.ar.notifications.test }).click();
    await expect(page).toHaveURL(/\/ar\/admin\/notifications\?tested=1$/);
    await expect.poll(async () => (await sql("select 1 from message_log where recipient = $1 and subject like $2", [to, `%E2E ${mark}%`])).length).toBeGreaterThan(0);

    await page.goto(`/ar/admin/notifications?tab=log&template=${key}`);
    await expect(page.locator("table")).toContainText(to);

    // Restore the default text (confirmation dialog)
    await page.goto("/ar/admin/notifications?tab=templates");
    const again = await open(page.locator(`#${key}`));
    await again.getByRole("button", { name: A.notifications.reset }).click();
    await page.locator("dialog[open]").getByRole("button", { name: A.notifications.reset }).click();
    await expect(page).toHaveURL(/tab=templates&reset=1/);
  });

  test("a suspended member cannot sign in, then is reactivated (D3)", async ({ page, browser }) => {
    const email = "tamer@mashbak.test";
    await page.goto(`/ar/admin/members?q=${encodeURIComponent(email)}`);
    await page.getByRole("button", { name: T.admin.suspend, exact: true }).click();
    await page.locator("dialog[open]").getByRole("button", { name: T.admin.suspend, exact: true }).click();
    await expect(page).toHaveURL(/updated=1/);
    try {
      await clearRateLimits();
      const ctx = await browser.newContext();
      const other = await ctx.newPage();
      await other.goto("/en/login");
      await other.locator('input[name="email"]').fill(email);
      await other.getByRole("button", { name: site.en.login.sendCode }).click();
      await expect(other).toHaveURL(/\/en\/login\?error=suspended$/);
      await expect(other.getByRole("alert").filter({ hasText: site.en.login.suspended })).toBeVisible();
      await ctx.close();
    } finally {
      await page.goto(`/ar/admin/members?q=${encodeURIComponent(email)}`);
      await page.getByRole("button", { name: T.admin.activate, exact: true }).click();
      await expect(page).toHaveURL(/updated=1/);
    }
    const [p] = await sql<{ status: string }>("select status from profiles where email = $1", [email]);
    expect(p.status).toBe("active");
  });

  test("the admin cannot change their own role or status (decision 16)", async ({ page }) => {
    await page.goto("/ar/admin/members?q=demo-admin%40mashbak.test");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.getByRole("button", { name: T.admin.suspend, exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: T.admin.makeMember, exact: true })).toHaveCount(0);
  });

  test("members export: the filtered list as CSV, written to the audit log; not for a signed-out visitor (site review, 13 Nov 2026)", async ({ page, browser }) => {
    await page.goto("/ar/admin/members?q=demo-admin%40mashbak.test");
    const link = page.getByTestId("members-csv");
    await expect(link).toHaveAttribute("href", "/ar/admin/members/csv?q=demo-admin%40mashbak.test");
    const before = (await sql("select 1 from audit_log where action = 'members.export'")).length;
    const csv = await page.request.get("/ar/admin/members/csv?q=demo-admin%40mashbak.test");
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(csv.headers()["content-disposition"]).toMatch(/^attachment; filename="mashbak-members-\d{4}-\d{2}-\d{2}\.csv"$/);
    const lines = (await csv.text()).replace(/^\uFEFF/, "").trim().split("\r\n");
    expect(lines[0]).toBe("name_ar,name_en,email,phone,status,role,company,headline,sector,sector_2,sector_3,city,years_experience,joined_at"); // sector_2: PLAN D107
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"demo-admin@mashbak.test"');
    expect((await sql("select 1 from audit_log where action = 'members.export'")).length).toBe(before + 1);
    const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const anon = await ctx.request.get("/ar/admin/members/csv", { maxRedirects: 0 });
    expect(anon.status()).not.toBe(200);
    expect(anon.headers()["content-type"] ?? "").not.toContain("text/csv");
    await ctx.close();
  });

  test("email opens and clicks: the image and the button link work signed out, and the overview shows totals (D59)", async ({ page, browser }) => {
    const track = "3f2a6c1e-8b4d-4c2a-9e1f-0a1b2c3d4e5f"; // no such message: the routes answer the same way
    const ctx = await browser.newContext();
    const img = await ctx.request.get(`/api/e/o/${track}`);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/gif");
    expect(img.headers()["set-cookie"]).toBeUndefined();
    const go = await ctx.request.get(`/api/e/c/${track}?p=${encodeURIComponent("/ar/events")}`, { maxRedirects: 0 });
    expect(go.status()).toBe(302);
    expect(go.headers()["location"]).toBe("/ar/events");
    const out = await ctx.request.get(`/api/e/c/${track}?p=${encodeURIComponent("https://example.com/")}`, { maxRedirects: 0 });
    expect(out.headers()["location"]).toBe("/");
    await ctx.close();
    await page.goto("/ar/admin");
    const tile = page.getByTestId("email-signal");
    await expect(tile).toContainText(A.overview.health.emails);
    await expectNoOverflow(page);
  });

  test("the audit log lists the admin actions (D12)", async ({ page }) => {
    await page.goto("/ar/admin/audit");
    const table = page.locator("tbody");
    for (const action of ["faq.save", "settings.save", "template.save", "notify.test", "message.reply"] as const) {
      await expect(table, action).toContainText(A.audit.actions[action]);
    }
    await page.goto("/ar/admin/audit?action=faq.save");
    await expect(page.locator("tbody tr").first()).toContainText("faq.save");
  });

  test("every admin page fits the screen and has no serious axe violations (CL-17)", async ({ page }) => {
    test.setTimeout(180_000);
    const paths = ["", "/members", "/programs", "/reviews", "/faqs", "/dropdowns", "/settings", "/messages", "/notifications",
      "/notifications?tab=templates", "/notifications?tab=log", "/audit"];
    for (const p of paths) {
      await page.goto(`/ar/admin${p}`);
      expect(await noOverflow(page), `/ar/admin${p}`).toBe(true);
      // Not admin files, reported to the lead and excluded here until fixed: the sidebar group headings (NavLinks, mist on white)
      // and the initials of photo-less avatars (Avatar, white on light tones)
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${p}: ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    }
  });
});

test("a member cannot open the admin area", async ({ page }) => {
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="member"]) button').click();
  await expect(page).toHaveURL(/\/ar\/app$/);
  await page.goto("/ar/admin");
  await expect(page).toHaveURL(/\/ar\/app$/);
});
