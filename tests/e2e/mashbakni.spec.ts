import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import assistant from "../../src/i18n/messages/assistant.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Mashbakni chat (e2e flow 10, A1, CL-3, CL-13; docs/plans/M5.md task A1.5) with the fake driver (AI_FAKE=1): greeting and
// four starters, a streamed answer that links the allowed member and leaves the made-up link as text, the character's
// states, one entry per viewport, New chat, the tab-scoped history, Arabic first then en and he smoke, axe and overflow.

const FAKE_UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

test.describe.serial("Mashbakni chat (flow 10, CL-3, CL-13)", () => {
  let page: Page;
  let first: string;

  test.beforeAll(async ({ browser }, info) => {
    const t = info.project.name.replace(/[^a-z0-9]/gi, "").toLowerCase();
    const email = e2eEmail("mashbakni", info, "a");
    first = `مها${t}`;
    const id = await createMember(email, { full_name_ar: `${first} سليم`, full_name_en: `Maha${t} Salim`, locale: "ar" });
    await sql("delete from ai_calls where member_id = $1", [id]); // a rerun starts with today's allowance
    page = await signInAs(browser, email);
  });
  test.afterAll(async () => { await page?.context().close(); });

  test("greeting, seven starters (the seventh asks for an About me, PLAN D95), a streamed answer with the allowed link only, and the character's states", async () => {
    await page.goto("/ar/app/mashbakni");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByText(assistant.ar.chat.hello.replace("{name}", first))).toBeVisible();
    await expect(page.getByTestId("mashbakni-starter")).toHaveCount(7);
    await expect(page.getByText(assistant.ar.chat.disclaimer)).toBeVisible(); // answers are marked as AI-generated
    await expect(page.getByTestId("mashbakni-entry").filter({ visible: true })).toHaveCount(1);

    // Record every state of the header character.
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="mashbakni-chat"] header .mbk')!;
      const w = window as unknown as { __states: string[] };
      w.__states = [el.getAttribute("data-state") ?? ""];
      new MutationObserver(() => w.__states.push(el.getAttribute("data-state") ?? "")).observe(el, { attributes: true, attributeFilter: ["data-state"] });
    });
    await page.getByTestId("mashbakni-starter").first().click();
    const replies = page.getByTestId("mashbakni-replies");
    await expect(replies.getByText("عضو غير موجود")).toBeVisible();
    await expect(replies.locator('a[href^="/ar/app/members/"]')).toHaveCount(1);
    await expect(replies.locator(`a[href*="${FAKE_UNKNOWN_ID}"]`)).toHaveCount(0);
    await expect(replies.locator('[data-role="user"]')).toHaveText(assistant.ar.chat.suggestions[0]);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __states: string[] }).__states)).toEqual(expect.arrayContaining(["thinking", "answered"]));
    const states = await page.evaluate(() => (window as unknown as { __states: string[] }).__states);
    expect(states.indexOf("thinking")).toBeLessThan(states.indexOf("answered"));
    await expect(page.locator('[data-testid="mashbakni-chat"] header .mbk')).toHaveAttribute("data-state", "idle", { timeout: 5000 });
  });

  test("typing shows listening; Enter sends, Shift+Enter does not", async () => {
    const box = page.getByRole("textbox", { name: assistant.ar.chat.placeholder });
    await box.fill("سؤال");
    await expect(page.locator('[data-testid="mashbakni-chat"] header .mbk')).toHaveAttribute("data-state", "listening");
    await box.press("Shift+Enter");
    await expect(page.locator('[data-role="user"]')).toHaveCount(1);
    await box.press("Enter");
    await expect(page.locator('[data-role="user"]')).toHaveCount(2);
    await expect(page.locator('[data-role="assistant"]').nth(1).getByText("عضو غير موجود")).toBeVisible();
  });

  test("reload in the same tab keeps the chat; a new context does not; New chat clears", async ({ browser }) => {
    // The chat is saved once an answer has finished streaming. The draft buttons appear only then, so wait for both
    // answers' buttons before reloading (the fake reply is longer since it carries a draft, 11 Nov 2026).
    await expect(page.getByTestId("draft-actions")).toHaveCount(2);
    await page.reload();
    await expect(page.locator('[data-role="user"]')).toHaveCount(2);
    // Another browser context (another tab session) starts empty: sessionStorage is per tab (decision 15).
    const other = await browser.newContext({ storageState: await page.context().storageState(), viewport: page.viewportSize() ?? undefined });
    const p2 = await other.newPage();
    await p2.goto("/ar/app/mashbakni");
    await expect(p2.getByTestId("mashbakni-starter")).toHaveCount(7);
    await other.close();
    await page.getByRole("button", { name: assistant.ar.chat.reset }).click();
    await expect(page.locator('[data-role="user"]')).toHaveCount(0);
    await expect(page.getByTestId("mashbakni-starter")).toHaveCount(7);
    await page.reload();
    await expect(page.getByTestId("mashbakni-starter")).toHaveCount(7);
  });

  test("the daily limit disables the input with its message", async ({ request }, info) => {
    void request;
    const [{ id }] = await sql<{ id: string }>("select id from users where email = $1", [e2eEmail("mashbakni", info, "a")]);
    await sql(
      `insert into ai_calls (id, member_id, kind, day, month, status, reserved_usd)
       select gen_random_uuid(), $1, 'chat', (now() at time zone 'Asia/Jerusalem')::date,
              date_trunc('month', now() at time zone 'Asia/Jerusalem')::date, 'done', 0.001 from generate_series(1, 30)`, [id],
    );
    await page.getByTestId("mashbakni-starter").nth(1).click();
    await expect(page.getByTestId("mashbakni-limit")).toHaveText(assistant.ar.chat.daily);
    await expect(page.getByRole("textbox", { name: assistant.ar.chat.placeholder })).toBeDisabled();
    await sql("delete from ai_calls where member_id = $1", [id]);
    await page.getByRole("button", { name: assistant.ar.chat.reset }).click();
  });

  test("axe and no horizontal overflow at 360, 390 and 1440", async () => {
    await page.goto("/ar/app/mashbakni");
    await expect(page.getByTestId("mashbakni-chat")).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    await expectNoOverflow(page, [360, 390, 1440]);
  });

  for (const locale of ["en", "he"] as const) {
    test(`${locale} smoke: greeting, starter, answer`, async () => {
      await page.goto(`/${locale}/app/mashbakni`);
      await expect(page.locator("html")).toHaveAttribute("dir", locale === "he" ? "rtl" : "ltr");
      await expect(page.getByTestId("mashbakni-starter")).toHaveCount(7);
      await page.getByTestId("mashbakni-starter").first().click();
      await expect(page.getByTestId("mashbakni-replies").locator(`a[href^="/${locale}/app/members/"]`)).toHaveCount(1);
      await expect(page.getByTestId("mashbakni-replies").locator(`a[href*="${FAKE_UNKNOWN_ID}"]`)).toHaveCount(0);
      await page.getByRole("button", { name: assistant[locale].chat.reset }).click();
    });
  }
});
