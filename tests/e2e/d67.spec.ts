import { expect, test } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import onboarding from "../../src/i18n/messages/onboarding.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D67 (Mostafa, 15 Nov 2026): search that answers while the member types, filters for field, region and kind of
// help, a member card without the sentence that stood on every card, jobs close to the profile when none fits, and a
// member home with more on it and one aligned bar on a wide screen.
const F = guidance.ar.find;
const HELP = onboarding.ar.help.options;

test.beforeEach(clearRateLimits);

/** On a phone the Members lists (and the Jobs ones, D101) open under one "Filter" button (review 16 Nov 2026, UX-11); from sm they are shown. */
async function openFilters(page: import("@playwright/test").Page) {
  const fold = page.getByTestId("filters-fold");
  if (await fold.isVisible() && (await fold.getAttribute("aria-expanded")) !== "true") await fold.click();
}

test.describe("members", () => {
  test("the list answers from the third character without Enter, keeps the focus, and the X shows everyone again", async ({ browser }, info) => {
    const tag = `zq${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
    await createMember(e2eEmail("d67", info, `${tag}-a`), { full_name_ar: `${tag} ألف`, full_name_en: `${tag} Alpha` });
    await createMember(e2eEmail("d67", info, `${tag}-b`), { full_name_ar: `${tag} باء`, full_name_en: `${tag} Beta` });
    const me = e2eEmail("d67", info, `${tag}-me`);
    await createMember(me);
    const page = await signInAs(browser, me);
    await page.goto("/ar/app/members");
    const field = page.getByTestId("live-search").locator('input[name="q"]');
    await field.pressSequentially(tag.slice(0, 2), { delay: 40 });
    await page.waitForTimeout(900);
    expect(new URL(page.url()).search).toBe(""); // two characters wait for Enter
    await field.pressSequentially(tag.slice(2), { delay: 40 });
    await expect(page).toHaveURL(new RegExp(`/ar/app/members\\?q=${tag}$`));
    await expect(page.getByTestId("member-list").locator("a.row")).toHaveCount(2);
    await expect(page.getByTestId("result-count")).toBeVisible();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(tag);
    await page.getByRole("button", { name: F.clearSearch }).click();
    await expect(page).toHaveURL(/\/ar\/app\/members$/);
    await expect(field).toHaveValue("");
    // Enter searches at once, with any length
    await field.fill(tag.slice(0, 2));
    await field.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/ar/app/members\\?q=${tag.slice(0, 2)}$`));
    await page.context().close();
  });

  test("a card shows the city and only the offers that tell members apart; region and kind of help filter and combine with the search", async ({ browser }, info) => {
    const tag = `zf${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
    await createMember(e2eEmail("d67", info, `${tag}-a`), { full_name_ar: `${tag} حيفا`, city: "حيفا", help_offers: [HELP[0], HELP[1]] });
    await createMember(e2eEmail("d67", info, `${tag}-b`), { full_name_ar: `${tag} رهط`, city: "رهط", help_offers: [HELP[0], onboarding.en.help.options[2], "FP&A"] });
    const me = e2eEmail("d67", info, `${tag}-me`);
    await createMember(me);
    const page = await signInAs(browser, me);
    await page.goto(`/ar/app/members?q=${tag}`);
    const list = page.getByTestId("member-list");
    const a = list.locator("a.row", { hasText: `${tag} حيفا` });
    const b = list.locator("a.row", { hasText: `${tag} رهط` });
    // The city stands with the company and the field; a member with only the two common offers has no green line
    await expect(a.getByTestId("person-facts")).toContainText("حيفا");
    await expect(a.getByTestId("person-more")).toHaveCount(0);
    await expect(b.getByTestId("person-facts")).toContainText("رهط");
    // Saved in English, shown in the page's language (UX-03)
    await expect(b.getByTestId("person-more")).toContainText(F.helpsWith.replace("{x}", `${onboarding.ar.help.options[2]}، FP&A`));
    await expect(list).not.toContainText(HELP[0]);
    await expect(list).not.toContainText(HELP[1]);

    await openFilters(page);
    await page.getByTestId("filter-region").selectOption("north");
    await expect(page).toHaveURL(new RegExp(`\\?q=${tag}&r=north$`));
    await expect(list.locator("a.row")).toHaveCount(1);
    await expect(a).toBeVisible();
    await expect(page.getByTestId("filter-region")).toHaveValue("north");
    await page.getByTestId("filters-clear").click();
    await expect(page).toHaveURL(new RegExp(`\\?q=${tag}$`));
    await expect(list.locator("a.row")).toHaveCount(2);
    // A CV review, saved in English by one member: found from the Arabic page
    await openFilters(page);
    await page.getByTestId("filter-help").selectOption("2");
    await expect(page).toHaveURL(new RegExp(`\\?q=${tag}&h=2$`));
    await expect(list.locator("a.row")).toHaveCount(1);
    await expect(b).toBeVisible();
    // Older links keep working
    await page.goto(`/ar/app/members?q=${tag}&f=r-south`);
    await expect(page.getByTestId("filter-region")).toHaveValue("south");
    await expect(page.getByTestId("member-list").locator("a.row")).toHaveCount(1);
    await expectNoOverflow(page, [360, 390, 1440]);
    await page.context().close();
  });
});

test.describe("jobs", () => {
  test("field, region and partner companies filter the list; a member no job fits still gets the closest ones first", async ({ browser }, info) => {
    const tag = `zj${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
    const me = e2eEmail("d67", info, `${tag}-me`);
    const id = await createMember(me, { city: "حيفا" });
    const [{ id: amdocs }] = await sql<{ id: string }>("select id from companies where slug = 'amdocs'");
    const [{ id: wix }] = await sql<{ id: string }>("select id from companies where slug = 'wix'");
    const job = (title: string, company: string, cid: string, city: string | null, location: string | null) =>
      sql("insert into jobs (title, company, company_id, city, location, job_type, work_mode, description, posted_by) values ($1, $2, $3, $4, $5, 'full_time', 'hybrid', 'x', $6)",
        [`${title} ${tag}`, company, cid, city, location, id]);
    await job("Senior Accountant", "Amdocs", amdocs, "حيفا", null);
    await job("Backend Developer", "Wix", wix, null, "Tel Aviv, Israel");
    try {
      const page = await signInAs(browser, me);
      // The plain page: nothing fits a profile with only a city, and the city alone no longer makes a job close (PLAN
      // D78): no recommended job, the line to Mashbakni and the link to the profile
      await page.goto("/ar/app/jobs");
      await expect(page.getByTestId("jobs-for-you")).toHaveCount(0);
      await expect(page.getByTestId("jobs-closest")).toHaveCount(0);
      const none = page.getByTestId("jobs-none-close");
      await expect(none).toContainText(guidance.ar.rec.forYou);
      await expect(none.getByTestId("update-interests")).toHaveAttribute("href", "/ar/app/profile/edit/looking");

      await page.goto(`/ar/app/jobs?q=${tag}`);
      const rows = page.getByTestId("job-list").locator("a.row");
      await expect(rows).toHaveCount(2);
      await openFilters(page); // D101: the Jobs lists fold on a phone too
      await page.getByTestId("filter-field").selectOption("finance");
      await expect(page).toHaveURL(new RegExp(`\\?q=${tag}&fld=finance$`));
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Senior Accountant");
      await page.getByTestId("filter-field").selectOption("");
      await expect(rows).toHaveCount(2);
      await openFilters(page);
      await page.getByTestId("filter-region").selectOption("centre");
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Backend Developer");
      await page.getByTestId("filters-clear").click();
      await expect(rows).toHaveCount(2);
      await page.getByTestId("filter-partners").click();
      await expect(page).toHaveURL(new RegExp(`\\?q=${tag}&p=1$`));
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Senior Accountant");
      await expect(page.getByTestId("filter-partners")).toHaveAttribute("aria-current", "page");
      await expectNoOverflow(page, [360, 390, 1440]);
      await page.context().close();
    } finally {
      await sql("delete from jobs where title like $1", [`%${tag}%`]);
    }
  });
});

test.describe("member home", () => {
  test("recommended jobs and four new members are on the page, also for a member who said no to job offers; on a wide screen one bar holds the search and the post buttons, on the edges of the columns", async ({ browser }, info) => {
    const me = e2eEmail("d67", info, `home${Date.now() % 1_000_000}`);
    await createMember(me);
    const page = await signInAs(browser, me);
    await page.goto("/ar/app");
    // One recommended job at most, and always the line to Mashbakni (PLAN D78)
    await expect(page.getByTestId("opportunities").getByTestId("jobs-ask-mashbakni")).toBeVisible();
    expect(await page.getByTestId("opportunities").locator("a.row").count()).toBeLessThanOrEqual(1);
    // New members: one row of four, and the "all members" link
    expect(await page.getByTestId("home-new-members").locator("a[href*='/app/members/']").count()).toBe(4);
    await expect(page.getByTestId("home-partners")).toHaveCount(0);
    await expect(page.getByTestId("home-joined")).toHaveCount(0);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByTestId("home-post-wide")).toBeVisible();
    await expect(page.getByTestId("home-post")).toBeHidden();
    const bar = (await page.getByTestId("home-bar").boundingBox())!;
    const week = (await page.getByTestId("home-week").boundingBox())!;
    const side = (await page.getByTestId("home-new-members").boundingBox())!;
    // Arabic: the main column starts at the right edge, the side column ends at the left edge
    expect(Math.abs(bar.x + bar.width - (week.x + week.width))).toBeLessThanOrEqual(1);
    expect(Math.abs(bar.x - side.x)).toBeLessThanOrEqual(1);
    const post = (await page.getByTestId("home-post-wide").boundingBox())!;
    const field = (await page.getByTestId("home-field").boundingBox())!;
    expect(Math.abs(post.y - field.y)).toBeLessThanOrEqual(1);
    expect(post.height).toBe(field.height);

    // "No" to job offers: the jobs stay, below the new members
    await sql("update profiles set job_search = 'no' where email = $1", [me]);
    await page.reload();
    const jobsBox = (await page.getByTestId("opportunities").boundingBox())!;
    const membersBox = (await page.getByTestId("home-new-members").boundingBox())!;
    expect(jobsBox.y).toBeGreaterThan(membersBox.y);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId("home-post")).toBeVisible();
    await expect(page.getByTestId("home-post-wide")).toBeHidden();
    await expectNoOverflow(page, [360, 390, 1440]);
    await page.context().close();
  });
});
