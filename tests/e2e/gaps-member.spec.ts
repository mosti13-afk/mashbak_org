import { expect, test } from "@playwright/test";
import assistant from "../../src/i18n/messages/assistant.json";
import counts from "../../src/i18n/messages/counts.json";
import area from "../../src/i18n/messages/member-area.json";
import guidance from "../../src/i18n/messages/guidance.json";
import opp from "../../src/i18n/messages/member-opportunities.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Design and docs gaps, member area (English pages; each test makes its own members per Playwright project):
// M1 the large Mashbakni character in the empty state from `sm` up (spec line 781, CL-3), M3 members who turned
// referrals off are listed last with no signal (spec 7.4, CL-8), M6 a member removes their profile photo, M7 an empty
// company search offers "Add a company" with the name prefilled, M8 the pending chat request pill (spec line 686),
// M9 "Show more" on the jobs list.

const M = area.en;
const O = opp.en;
const key = (name: string) => name.replace(/[^a-z0-9]/gi, "").toLowerCase();

test("M1: the Mashbakni empty state shows the large character on desktop and hides it on a phone", async ({ browser }, info) => {
  const email = e2eEmail("gapm-hero", info, "a");
  await createMember(email, { locale: "en" });
  const page = await signInAs(browser, email, "en");
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en/app/mashbakni");
    await expect(page.getByTestId("mashbakni-starter")).toHaveCount(7); // an empty conversation (six starters since PLAN D77, seven since D95)
    const hero = page.getByTestId("mashbakni-hero");
    await expect(hero).toBeVisible();
    await expect(hero.locator(".mbk")).toHaveAttribute("data-state", "idle");
    expect(Math.round((await hero.locator(".mbk").boundingBox())!.width)).toBe(84);
    // It follows the header character: listening while the member types.
    await page.getByRole("textbox", { name: assistant.en.chat.placeholder }).fill("A question");
    await expect(hero.locator(".mbk")).toHaveAttribute("data-state", "listening");
    await expect(page.getByTestId("mashbakni-entry").filter({ visible: true })).toHaveCount(1); // still one entry (CL-3)

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(hero).toBeHidden();
    await expect(page.getByTestId("mashbakni-starter").first()).toBeVisible();
    await expect(page.locator('[data-testid="mashbakni-chat"] header .mbk')).toBeVisible(); // the header character stays
  } finally {
    await page.context().close();
  }
});

test("M3: a member who turned referrals off is listed last on the company page, with no signal", async ({ browser }, info) => {
  const t = key(info.project.name);
  const name = `Gap Rotation Co ${t}`;
  const [{ id: company }] = await sql<{ id: string }>(
    `insert into companies (slug, name, aliases, sync_enabled) values ($1, $2, array[lower($2)], false)
     on conflict (slug) do update set name = excluded.name returning id`, [`e2e-gapm-rot-${t}`, name]);
  const viewer = e2eEmail("gapm-rot", info, "viewer");
  await createMember(viewer);
  const open: string[] = [];
  for (const n of [1, 2, 3]) open.push(await createMember(e2eEmail("gapm-rot", info, `open${n}`), { company: name, company_id: company, open_to_referrals: true }));
  const closed = await createMember(e2eEmail("gapm-rot", info, "closed"), { company: name, company_id: company, open_to_referrals: false });

  const page = await signInAs(browser, viewer, "en");
  try {
    await page.goto(`/en/app/companies/e2e-gapm-rot-${t}`);
    const rows = page.getByTestId("insiders").locator("[data-insider-id]");
    await expect(rows).toHaveCount(4);
    const order = await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-insider-id")));
    expect(order[3]).toBe(closed);
    expect(order.slice(0, 3).sort()).toEqual([...open].sort());
    for (const n of [0, 1, 2]) await expect(rows.nth(n).getByTestId("signal")).toHaveText(/\S/);
    await expect(rows.nth(3).getByTestId("signal")).toHaveCount(0);
    await expect(rows.nth(3)).not.toContainText(M.job.signals.new);
  } finally {
    await page.context().close();
  }
});

// Needs the `remove` label passed to AvatarUpload in src/components/app/ProfileForm.tsx (labels: remove: G.photoRemove).
test("M6: a member removes their profile photo and the default picture for their gender comes back", async ({ browser }, info) => {
  const email = e2eEmail("gapm-photo", info, "a");
  const id = await createMember(email, { avatar_url: null, full_name_en: "Photo Remover", locale: "en", gender: "female" });
  const avatarUrl = async () => (await sql<{ avatar_url: string | null }>("select avatar_url from profiles where id = $1", [id]))[0].avatar_url;
  const page = await signInAs(browser, email, "en");
  try {
    await page.goto("/en/app/profile/edit/basics");
    const control = page.getByTestId("avatar-upload");
    await expect(control.locator("img")).toHaveCount(0);
    await expect(control.locator('svg[data-avatar="female"]')).toHaveCount(1); // the default picture, as on every other avatar
    await expect(page.getByTestId("avatar-remove")).toHaveCount(0); // nothing to remove yet

    const uploaded = page.waitForResponse((r) => r.url().endsWith("/api/upload/avatar") && r.request().method() === "POST");
    await page.getByTestId("avatar-input").setInputFiles("tests/fixtures/uploads/photo.jpg");
    // The member positions the photo in a round frame first (12 Nov 2026); what the frame shows is what is uploaded
    const crop = page.getByTestId("photo-cropper");
    await expect(crop.getByRole("dialog")).toBeVisible();
    await crop.getByTestId("crop-zoom").fill("1.6");
    await crop.getByTestId("crop-save").click();
    expect((await uploaded).status()).toBe(200);
    await expect(page.getByTestId("photo-cropper")).toHaveCount(0);
    const url = await avatarUrl();
    expect(url).toMatch(new RegExp(`^/api/media/avatar/${id}/[0-9a-f-]{36}\\.webp$`));
    await expect(control.locator(`img[src="${url}"]`)).toBeVisible();
    const remove = control.getByRole("button", { name: O.profile.photoRemove, exact: true });
    await expect(remove).toBeVisible();
    expect((await remove.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expectNoOverflow(page, [360, 390, 1440]);

    const removed = page.waitForResponse((r) => r.url().endsWith("/api/upload/avatar") && r.request().method() === "DELETE");
    await remove.click();
    expect((await removed).status()).toBe(200);
    await expect(control.locator("img")).toHaveCount(0);
    await expect(control.locator('svg[data-avatar="female"]')).toHaveCount(1); // the default picture comes back (no initials since 11 Nov 2026)
    await expect(page.getByTestId("avatar-remove")).toHaveCount(0);
    await expect(page.locator(`img[src="${url}"]`)).toHaveCount(0); // gone from the rest of the page too
    expect(await avatarUrl()).toBeNull();

    await page.reload();
    await expect(page.getByTestId("avatar-upload").locator("img")).toHaveCount(0);
    await expect(page.getByTestId("avatar-remove")).toHaveCount(0);
  } finally {
    await page.context().close();
  }
});

test("M7: a company search with no result offers Add a company, with the search text as the name", async ({ browser }, info) => {
  const email = e2eEmail("gapm-co", info, "a");
  await createMember(email, { locale: "en" });
  const page = await signInAs(browser, email, "en");
  try {
    const name = `Nowhere Labs ${key(info.project.name)} ${Date.now().toString(36)}`;
    await page.goto(`/en/app/companies?q=${encodeURIComponent(name)}`);
    await expect(page.locator("main")).toContainText(M.companies.empty);
    await expect(page.getByTestId("company-list")).toHaveCount(0);
    const add = page.getByTestId("empty-add").getByRole("button", { name: M.companies.add, exact: true });
    await expect(add).toBeVisible();
    await expect(add).toContainText(M.companies.add); // the label shows on phones too, not only the plus
    expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expectNoOverflow(page, [360, 390, 1440]);

    await add.click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toHaveCount(1);
    await expect(dialog.getByRole("heading", { name: M.companies.add })).toBeVisible();
    await expect(dialog.locator('input[name="name"]')).toHaveValue(name);
    await expect(dialog.locator('input[name="careers_url"]')).toBeVisible();

    // With results there is no empty state, so only the page title carries the action.
    await page.goto("/en/app/companies");
    await expect(page.getByTestId("company-list")).toBeVisible();
    await expect(page.getByTestId("empty-add")).toHaveCount(0);
  } finally {
    await page.context().close();
  }
});

test("M8: after a chat request the member profile shows the pending pill and the sent date", async ({ browser }, info) => {
  const [aEmail, bEmail] = [e2eEmail("gapm-chat", info, "a"), e2eEmail("gapm-chat", info, "b")];
  const a = await createMember(aEmail, { open_to_chats: true, locale: "en" });
  const b = await createMember(bEmail, { open_to_chats: true, full_name_en: `Pill Target ${key(info.project.name)}` });
  await sql("delete from connections where requester_id = $1 and recipient_id = $2", [a, b]); // a rerun starts without a request
  const page = await signInAs(browser, aEmail, "en");
  try {
    await page.goto(`/en/app/members/${b}`);
    await expect(page.getByTestId("chat-pending-pill")).toHaveCount(0);
    await page.locator("button:visible", { hasText: M.members.requestChat }).first().click();
    const dialog = page.locator("dialog[open]");
    await dialog.locator('textarea[name="message"]').fill("Hello, I would like to hear how you moved into management.");
    await dialog.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(new RegExp(`/en/app/members/${b}\\?sent=1$`));

    const pill = page.getByTestId("chat-pending-pill");
    await expect(pill).toBeVisible();
    await expect(pill).toHaveText(M.members.pendingChat);
    await expect(pill).toHaveCSS("pointer-events", "none"); // a state, not a control
    expect(await pill.evaluate((el) => el.tagName)).toBe("SPAN");
    await expect(page.locator("button:visible", { hasText: M.members.requestChat })).toHaveCount(0);
    const [before, after] = O.chat.pendingOn.split("{date}");
    const sent = page.getByTestId("chat-pending");
    await expect(sent).toBeVisible();
    await expect(sent).toContainText(before.trim());
    await expect(sent).toContainText(after.trim());
    await expect(sent).toContainText(String(new Date().getFullYear()));
    // The pill comes before the date line, in the primary action's place.
    expect((await pill.boundingBox())!.y).toBeLessThan((await sent.boundingBox())!.y);
    await expectNoOverflow(page, [360, 390, 1440]);
  } finally {
    await page.context().close();
  }
});

test("jobs: a field chosen in Arabic brings jobs of that field under 'Recommended for you'; the other jobs come mixed under their own title (14 Nov 2026)", async ({ browser }, info) => {
  const k = `gapmfield${key(info.project.name)}`;
  const tag = `${k}${Date.now().toString(36)}`;
  await sql("delete from jobs where title like $1", [`Financial Controller ${k}%`]); // leftovers of earlier runs
  const email = e2eEmail("gapm-field", info, "a");
  await createMember(email, { locale: "en", sector: "تحليل مالي", headline: "Community Leader" });
  await sql("insert into jobs (title, company, description, source) values ($1, $2, 'Month end close.', 'member')", [`Financial Controller ${tag}`, `Field Co ${tag}`]);
  const page = await signInAs(browser, email, "en");
  try {
    await page.goto("/en/app/jobs");
    // Two recommended jobs lead the page (PLAN D70; before: up to six), each with its reason; which finance jobs
    // they are changes from day to day
    const rows = page.getByTestId("jobs-for-you").locator("a.row");
    await expect(rows.first()).toContainText(guidance.en.rec.why.field);
    expect(await rows.count()).toBeLessThanOrEqual(2);
    await expect(page.getByTestId("jobs-mix-head")).toContainText(M.jobs.mixTitle);
    await expect(page.getByTestId("job-list").locator("a.row")).not.toHaveCount(0);
    await expectNoOverflow(page, [390, 1440]);
    // a search is newest first, without the two titles
    await page.goto(`/en/app/jobs?q=${tag}`);
    await expect(page.getByTestId("jobs-mix-head")).toHaveCount(0);
    await expect(page.getByTestId("jobs-for-you")).toHaveCount(0);
    await expect(page.getByTestId("job-list")).toContainText(`Financial Controller ${tag}`);
  } finally {
    await sql("delete from jobs where title = $1", [`Financial Controller ${tag}`]);
    await page.context().close();
  }
});

test("bottom bar: the ring of the Mashbakni button turns once, then rests (D90), stands still with reduced motion, and the label is navy and bold (14 Nov 2026)", async ({ browser }, info) => {
  const email = e2eEmail("gapm-ring", info, "a");
  await createMember(email, { locale: "ar" });
  const page = await signInAs(browser, email, "ar");
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/ar/app");
    const btn = page.locator('nav [data-testid="mashbakni-entry"] .mbk');
    await expect(btn).toBeVisible();
    const ring = () => btn.evaluate((el) => {
      const s = getComputedStyle(el, "::before");
      return { name: s.animationName, dur: s.animationDuration, display: s.display, shadow: getComputedStyle(el).boxShadow };
    });
    const on = await ring();
    expect(on.name).toBe("mbk-ring-turn");
    expect(on.dur).toBe("4s");
    expect(await btn.evaluate((el) => getComputedStyle(el, "::before").animationIterationCount)).toBe("1");
    const label = page.locator('nav [data-testid="mashbakni-entry"] > span');
    await expect(label).toHaveCSS("font-weight", "700");
    await expect(label).toHaveCSS("color", "rgb(10, 71, 109)");
    // "reduce motion" on the device: the still 3 px mint ring, no turning band
    await page.emulateMedia({ reducedMotion: "reduce" });
    const off = await ring();
    expect(off.display).toBe("none");
    expect(off.shadow).toContain("0px 0px 0px 3px");
    await expectNoOverflow(page, [390, 360]);
  } finally {
    await page.context().close();
  }
});

test("M9: the jobs list shows 20 rows, and Show more adds the next 20 and keeps the search", async ({ browser }, info) => {
  const tag = `gapm9${key(info.project.name)}${Date.now().toString(36)}`;
  const email = e2eEmail("gapm-more", info, "a");
  await createMember(email, { locale: "en" });
  await sql(
    `insert into jobs (title, company, description, source, created_at)
     select $1::text || ' role ' || n::text, 'Show More Co', 'A role for the show more e2e.', 'member', now() - make_interval(secs => n)
       from generate_series(1, 41) n`, [tag]);
  const page = await signInAs(browser, email, "en");
  try {
    await page.goto(`/en/app/jobs?q=${tag}`);
    const rows = page.getByTestId("job-list").locator("a.row");
    await expect(rows).toHaveCount(20); // 300 until 13 Nov 2026: 47 phone screens
    await expect(rows.first()).toContainText(`${tag} role 1`);
    const more = page.getByTestId("show-more");
    await expect(more).toHaveText(M.jobs.more);
    expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    await more.click();
    await expect(page).toHaveURL(new RegExp(`/en/app/jobs\\?q=${tag}&more=1$`));
    await expect(rows).toHaveCount(40);
    await expect(rows.first()).toContainText(`${tag} role 1`); // rows already shown keep their place
    await page.getByTestId("show-more").click();
    await expect(page).toHaveURL(new RegExp(`/en/app/jobs\\?q=${tag}&more=2$`));
    await expect(rows).toHaveCount(41);
    await expect(rows.last()).toContainText(`${tag} role 41`);
    await expect(page.getByTestId("show-more")).toHaveCount(0);

    // A filter chip starts again from the first 20.
    await page.goto(`/en/app/jobs?q=${tag}&f=members`);
    await expect(rows).toHaveCount(20);
    await expect(page.getByTestId("show-more")).toHaveAttribute("href", `/en/app/jobs?q=${tag}&f=members&more=1`);
  } finally {
    await sql("delete from jobs where title like $1", [`${tag} role %`]);
    await page.context().close();
  }
});

// The directory loads the helped counts for every row it shows, also after "Show more" (code review, 11 Nov 2026;
// 30 rows a step since 13 Nov 2026).
test("M10: a member on the second step of the directory still shows how many members they helped", async ({ browser }, info) => {
  const tag = `gapm10${key(info.project.name)}${Date.now().toString(36)}`;
  const email = e2eEmail("gapm-helped", info, "a");
  await createMember(email, { locale: "en" });
  // 31 members found by the search, newest first: the oldest is row 31, and only it has helped someone (an accepted chat)
  await sql(`insert into users (email) select $1::text || '-' || n::text || '@mashbak.test' from generate_series(1, 31) n`, [tag]);
  await sql(
    `update profiles p set full_name_en = 'Helper ' || u.n, full_name_ar = 'Helper ' || u.n, headline = $1::text || ' analyst',
       status = 'active', onboarded_at = now(), tour_done_at = now(), created_at = now() - make_interval(secs => u.n)
     from (select id, split_part(split_part(email, '@', 1), '-', 2)::int as n from users where email like $1::text || '-%') u
     where p.id = u.id`, [tag]);
  await sql(
    `insert into connections (requester_id, recipient_id, message, status, responded_at)
     select a.id, b.id, 'e2e', 'accepted', now() from users a, users b
      where a.email = $1::text || '-1@mashbak.test' and b.email = $1::text || '-31@mashbak.test'`, [tag]);
  const page = await signInAs(browser, email, "en");
  try {
    await page.goto(`/en/app/members?q=${tag}`);
    const rows = page.getByTestId("member-list").locator("a.row");
    await expect(rows).toHaveCount(30);
    await page.getByTestId("show-more").click();
    await expect(rows).toHaveCount(31);
    await expect(rows.last()).toContainText("Helper 31");
    await expect(rows.last()).toContainText(counts.en.helped.one);
  } finally {
    await sql("delete from users where email like $1", [`${tag}-%`]);
    await page.context().close();
  }
});
