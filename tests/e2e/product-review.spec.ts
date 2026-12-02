import { expect, test } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import site from "../../src/i18n/messages/public-site.json";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// Product review of 11 Nov 2026 (docs/COPY-CHANGES.md "Product review fixes"): the shorter, reordered home page, the
// member home search and first-request card, the companies list without empty companies, invite a colleague, and
// "Send to <name>" under a Mashbakni draft.
const G = guidance.ar;

test.describe("home page after the review", () => {
  test("sections run hero, what Mashbak is, events, stories, programs, how, call; a long story opens with Read more", async ({ page }, info) => {
    await page.goto("/ar");
    const order = await page.locator("[data-landing-section]").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.landingSection));
    // site review, 13 Nov 2026: the community video and the platform block moved to the About page
    expect(order).toEqual(["hero", "what", "events", "reviews", "programs", "how", "cta"]);
    // "Mashbak in a minute" (12 Nov 2026): three plain answers for a first-time visitor, right under the hero
    // (the cost card left on 13 Nov 2026)
    const what = page.locator('[data-landing-section="what"]');
    await expect(what.locator("li")).toHaveCount(3);
    await expect(what).not.toContainText("لا توجد رسوم عضوية");
    await expect(what).toContainText("كو-إمباكت");
    // phones: the hero keeps one button so the photo reaches the first screen, and "Member login" is in the bar
    // itself (12 Nov 2026: members should not open the menu to sign in)
    const login = page.getByTestId("hero-login");
    if (info.project.name === "desktop") await expect(login).toBeVisible(); else await expect(login).toBeHidden();
    const bar = page.getByTestId("header-login");
    await expect(bar).toBeVisible();
    // from 375 px; below it the short "دخول" (A11Y-03), so read the visible text
    await expect(bar).toHaveText("دخول الأعضاء", { useInnerText: true });
    await expect(bar).toHaveAttribute("href", "/ar/login");
    expect((await bar.boundingBox())!.height).toBeGreaterThanOrEqual(44); // a full tap target (site review, 13 Nov 2026)
    // the numbers show once, in the hero
    await expect(page.locator("main").getByText("+500", { exact: true })).toHaveCount(1);
    await expect(page.getByTestId("programs-strip").locator("a")).toHaveCount(3);
    // each program says what it is in a sentence or more (13 Nov 2026)
    await expect(page.getByTestId("program-summary")).toHaveCount(3);
    // each seeded story leads with a headline in the member's own words (migration 0008)
    await expect(page.getByTestId("review-headline").first()).toHaveText("نجاح كل شخص يصير دعم ودَفعة لغيره");
    // all six seeded stories are in the rail (15 Nov 2026: with a limit of three, Mahmoud's and Manar's were nowhere)
    await expect(page.getByTestId("review-headline")).toHaveCount(6);
    const rail = page.getByTestId("reviews-rail");
    for (const name of ["محمود عرابي", "منار سرحان", "سحر فارس"]) await expect(rail.getByText(name, { exact: true })).toHaveCount(1);
    // the last story is out of view at first, and the "next" arrow brings it in
    const last = rail.locator("figure").last();
    await last.scrollIntoViewIfNeeded();
    await rail.evaluate((el) => el.scrollTo({ left: 0 }));
    await expect(last).not.toBeInViewport();
    const next = page.locator('[data-landing-section="reviews"]').getByRole("button", { name: site.ar.reviews.next });
    for (let i = 0; i < 6 && !(await last.evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; })); i++) {
      await next.click();
      await page.waitForTimeout(700);
    }
    await expect(last).toBeInViewport({ ratio: 0.9 });
    const more = page.locator('[data-landing-section="reviews"]').getByRole("button", { name: site.ar.reviews.more }).first();
    await more.scrollIntoViewIfNeeded();
    await more.click();
    await expect(page.locator('[data-landing-section="reviews"]').getByRole("button", { name: site.ar.reviews.less })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // the two blocks that left the home page are on the About page, with the community video
    await page.goto("/ar/about");
    // 14 Nov 2026: the video plays in the first card of the About page; the community block shows the photo
    await expect(page.locator("main video")).toHaveCount(1);
    await expect(page.locator('[data-landing-section="community"] video')).toHaveCount(0);
    await expect(page.locator('[data-landing-section="community"] picture img')).toHaveCount(1);
    await expect(page.locator('[data-landing-section="platform"]')).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
  });

  test("the past tab of the public events page has its own empty line", async ({ page }) => {
    // Only when the e2e data has no past event; otherwise the list shows and there is nothing to check
    await page.goto("/ar/events?when=past");
    const list = page.getByTestId("event-list");
    if (await list.count()) return;
    await expect(page.getByText(G.empty.noPastEvents)).toBeVisible();
  });
});

test.describe("member area after the review", () => {
  test("a new member sees one next step and can search for a company from Home", async ({ browser }, info) => {
    const email = e2eEmail("review", info, "new");
    await createMember(email, { company_id: null, help_offers: [], cv_url: null });
    const page = await signInAs(browser, email);
    // at most one dark "next step" card, then "This week for you" (member experience review, 13 Nov 2026)
    await expect(page.locator('[data-testid="first-request"], [data-testid="home-intro"], [data-testid="home-helpees"], [data-testid="needs-you"], [data-testid="home-survey"], [data-testid="home-next-event"]')).toHaveCount(1);
    await expect(page.getByTestId("home-week")).toContainText(G.hub.week);
    await expect(page.getByTestId("profile-completion")).toBeVisible();
    await expect(page.getByTestId("job-search-card")).toHaveCount(0);
    await page.getByRole("search").getByPlaceholder(G.hub.field).fill("zz-no-such-company");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/ar\/app\/members\?q=zz-no-such-company$/);
    // the empty search leads somewhere
    await expect(page.getByText(G.empty.members)).toBeVisible();
    // and offers a ready post (UX review 13 Nov 2026); Mashbakni opens with the search waiting in the box
    await expect(page.getByTestId("members-starter")).toBeVisible();
    await page.getByRole("link", { name: G.empty.askMashbakni }).click();
    await expect(page).toHaveURL(/\/ar\/app\/mashbakni\?q=zz-no-such-company$/);
    // the same field sends the words to Mashbakni as a question
    await page.goto("/ar/app");
    // PLAN D111: on a phone Mashbakni is the centre tab, and this button shows from the wide layout up
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("search").getByPlaceholder(G.hub.field).fill("zz-question");
    await page.getByTestId("home-ask").click();
    await expect(page).toHaveURL(/\/ar\/app\/mashbakni\?q=zz-question$/);
    await page.context().close();
  });

  test("the companies list hides companies with nothing in them until asked; counts read correctly", async ({ browser }, info) => {
    const email = e2eEmail("review", info, "co");
    await createMember(email);
    const slug = `empty-co-${info.project.name.replace(/[^a-z0-9]/gi, "").toLowerCase()}`;
    await sql(`insert into companies (slug, name, aliases, sync_enabled) values ($1, $2, array[lower($2)], false) on conflict (slug) do nothing`, [slug, `Empty Co ${info.project.name}`]);
    const page = await signInAs(browser, email);
    await page.goto("/ar/app/companies");
    await expect(page.locator(`[data-company="${slug}"]`)).toHaveCount(0);
    await page.getByTestId("companies-toggle").click();
    await expect(page).toHaveURL(/\/ar\/app\/companies\?all=1$/);
    const row = page.locator(`[data-company="${slug}"]`);
    await expect(row).toContainText("لا أعضاء بعد");
    await expect(row).toContainText("لا وظائف مفتوحة");
    // a search always looks through every company
    await page.goto(`/ar/app/companies?q=${encodeURIComponent("Empty Co")}`);
    await expect(page.locator(`[data-company="${slug}"]`)).toHaveCount(1);
    // its page offers a next step instead of a dead end
    await page.goto(`/ar/app/companies/${slug}`);
    await expect(page.getByText(G.empty.companyMembers)).toBeVisible();
    await expect(page.getByRole("link", { name: G.empty.askCommunity })).toHaveAttribute("href", "/ar/app/asks/new");
    await page.context().close();
  });

  // D101 (28 Nov 2026): the row is gone. Mashbak does not ask members to bring people in.
  test("the account page does not ask the member to invite anyone", async ({ browser }, info) => {
    const email = e2eEmail("review", info, "invite");
    await createMember(email);
    const page = await signInAs(browser, email);
    await page.goto("/ar/app/account");
    await expect(page.getByTestId("account-view")).toBeVisible();
    await expect(page.getByTestId("invite")).toHaveCount(0);
    await page.context().close();
  });

  test("a message Mashbakni drafted is sent from the member's page, already filled in", async ({ browser }, info) => {
    const email = e2eEmail("review", info, "draft");
    await createMember(email);
    const page = await signInAs(browser, email);
    await page.goto("/ar/app/mashbakni");
    await page.getByTestId("mashbakni-starter").first().click();
    const send = page.getByTestId("draft-send");
    await expect(send).toBeVisible();
    await expect(page.getByTestId("draft-copy")).toHaveText(G.mashbakni.copy);
    await send.click();
    await expect(page).toHaveURL(/\/ar\/app\/members\/[0-9a-f-]{36}\?draft=1$/);
    // a new member has no connection with anyone, so the chat request opens with the draft; nothing is sent yet
    const box = page.locator('dialog[open] textarea[name="message"]');
    await expect(box).toHaveValue(/20/);
    await expect(page.getByTestId("draft-note")).toHaveText(G.mashbakni.drafted);
    expect(await page.evaluate(() => sessionStorage.getItem("mashbak:draft"))).toBeNull();
    expect(await sql("select 1 from connections c join profiles p on p.id = c.requester_id where lower(p.email) = $1", [email])).toHaveLength(0);
    await page.context().close();
  });
});
