import { expect, test, type Page } from "@playwright/test";
import adminJson from "../../src/i18n/messages/admin.json";
import errorJson from "../../src/i18n/messages/error-page.json";
import guidanceJson from "../../src/i18n/messages/guidance.json";
import memberJson from "../../src/i18n/messages/member-area.json";
import publicJson from "../../src/i18n/messages/public-site.json";
import uiJson from "../../src/i18n/messages/ui-client.json";
import { clearRateLimits } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// Audit of 22 Nov 2026, round 1 (docs/reviews/2026-11-22/). Each test names the finding it covers.

test.beforeEach(clearRateLimits);

const message = (page: Page, selector: string) => page.locator(selector).evaluate((el: HTMLInputElement) => el.validationMessage);

test.describe("U1: a missed field is answered in the page's language, whatever the browser's language", () => {
  test.use({ locale: "en-US" });

  test("the Arabic join form and contact form, in an English browser", async ({ page }) => {
    await page.goto("/ar/application");
    await page.locator('input[name="headline"]').waitFor();
    await page.getByRole("button", { name: publicJson.ar.application.next }).click(); // "Next" with nothing filled
    expect(await message(page, 'input[name="headline"]')).toBe(uiJson.ar.fieldRequired);
    await page.locator('input[name="headline"]').fill("Engineer");
    expect(await message(page, 'input[name="headline"]')).toBe(""); // cleared as soon as the member types

    await page.goto("/ar/contact");
    const send = page.locator('main form button[type="submit"], main form button:not([type])').last();
    await send.click();
    expect(await message(page, 'input[name="email"]')).toBe(uiJson.ar.fieldRequired);
    await page.locator('input[name="name"]').fill("Audit");
    await page.locator('input[name="email"]').fill("not-an-email");
    await page.locator('textarea[name="message"]').fill("audit round 1");
    await send.click();
    expect(await message(page, 'input[name="email"]')).toBe(uiJson.ar.fieldEmail);
    await expect(page).toHaveURL(/\/ar\/contact$/);
    // A corrected form is sent: a message this helper set never blocks a valid form
    await page.locator('input[name="email"]').fill("audit-round1@mashbak.test");
    await send.click();
    await expect(page).toHaveURL(/\/ar\/contact\?ok=1$/);
  });

  test("English and Hebrew pages use their own words", async ({ page }) => {
    for (const l of ["en", "he"] as const) {
      await page.goto(`/${l}/contact`);
      await page.locator('main form button[type="submit"], main form button:not([type])').last().click();
      expect(await message(page, 'input[name="name"]'), l).toBe(uiJson[l].fieldRequired);
    }
  });
});

test("U3, B6: an unknown address answers in one language, with its own title and a way on", async ({ page, browser }, info) => {
  for (const l of ["ar", "en", "he"] as const) {
    const res = await page.goto(`/${l}/no-such-page`);
    expect(res?.status(), l).toBe(404);
    await expect(page.locator("h1"), l).toHaveText(errorJson[l].notFound.title);
    await expect(page, l).toHaveTitle(new RegExp(`^${errorJson[l].notFound.title} \\| `));
    await expect(page.getByTestId("not-found-home"), l).toHaveAttribute("href", `/${l}`);
    await expect(page.getByTestId("not-found-ask"), l).toHaveCount(0);
  }
  await expect(page.locator("main")).not.toContainText(errorJson.ar.notFound.title); // the Hebrew page holds no Arabic line
  // Inside the member area the way on is the member home and Mashbakni
  const email = e2eEmail("audit1", info, "nf");
  await createMember(email);
  const member = await signInAs(browser, email);
  await member.goto("/ar/app/no-such-page");
  await expect(member.getByTestId("not-found-home")).toHaveAttribute("href", "/ar/app");
  await expect(member.getByTestId("not-found-ask")).toHaveAttribute("href", "/ar/app/mashbakni");
  await member.context().close();
});

test("B4, B6, A1: jobs search with no match, profile part titles, the header photo link", async ({ browser }, info) => {
  const email = e2eEmail("audit1", info, "m");
  await createMember(email);
  const page = await signInAs(browser, email);
  // B4: a search word that matches nothing says so and offers the way back to every job
  await page.goto("/ar/app/jobs?q=zzzzqqqq&f=mgr");
  await expect(page.locator("main")).toContainText(memberJson.ar.jobs.noMatch);
  await expect(page.getByTestId("jobs-clear-search")).toHaveText(guidanceJson.ar.find.clearSearch);
  await page.getByTestId("jobs-clear-search").click();
  await expect(page).toHaveURL(/\/ar\/app\/jobs\?f=mgr$/); // the search word goes, the chosen filter stays
  await expect(page.locator("main")).not.toContainText(memberJson.ar.jobs.noMatch);
  // B6: each part of the profile names itself in the tab
  const titles = new Set<string>();
  for (const s of ["basics", "about", "help", "looking", "contact"]) {
    await page.goto(`/ar/app/profile/edit/${s}`);
    titles.add(await page.title());
  }
  expect(titles.size).toBe(5);
  // A1: on the public site the round photo link is named, also where its words are hidden (phone width)
  await page.goto("/ar");
  await expect(page.getByTestId("header-area")).toHaveAttribute("aria-label", /\S/);
  await page.context().close();
});

test("AD1: the event form stops a wrong time in the browser and keeps what was typed when the server refuses", async ({ page }) => {
  const A = adminJson.ar;
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
  await page.goto("/ar/admin/events/new");
  const title = `audit round 1 ${Date.now()}`;
  await page.locator('input[name="title"]').fill(title);
  await page.locator('textarea[name="description"]').fill("line one\nline two");
  await page.locator('input[name="capacity"]').fill("42");
  await page.locator('input[name="starts_at"]').fill("2027-03-10T18:00");
  await page.locator('input[name="ends_at"]').fill("2027-03-10T17:00");
  const save = page.locator('main form.card button[type="submit"], main form.card button:not([type])').last();
  await save.click();
  // Not sent: the same sentence the server would answer with, on the end field
  expect(await message(page, 'input[name="ends_at"]')).toBe(A.events.errBeforeStart);
  await expect(page).toHaveURL(/\/ar\/admin\/events\/new$/);
  // A rule only the server checks (an online event needs a link): the page comes back with the error and with the text
  await page.locator('input[name="ends_at"]').fill("2027-03-10T20:00");
  await page.locator('input[name="is_online"]').check();
  await save.click();
  await expect(page).toHaveURL(/\/ar\/admin\/events\/new\?error=online$/);
  await expect(page.locator('input[name="title"]')).toHaveValue(title);
  await expect(page.locator('textarea[name="description"]')).toHaveValue("line one\nline two");
  await expect(page.locator('input[name="capacity"]')).toHaveValue("42");
  await expect(page.locator('input[name="starts_at"]')).toHaveValue("2027-03-10T18:00");
  await expect(page.locator('input[name="is_online"]')).toBeChecked();
  // A form opened afresh is empty again
  await page.goto("/ar/admin/events/new");
  await expect(page.locator('input[name="title"]')).toHaveValue("");
});

test("S4: security.txt is served without a locale redirect", async ({ request }) => {
  const res = await request.get("/.well-known/security.txt", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/plain");
  const body = await res.text();
  expect(body).toContain("Contact: mailto:info@mashbak.org");
  expect(body).toMatch(/Expires: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/);
});

test("M1: a filter chip answers a tap over 44 px, on Asks as on Members", async ({ browser }, info) => {
  test.skip(info.project.name === "desktop", "tap areas are a phone rule");
  const email = e2eEmail("audit1", info, "tap");
  await createMember(email);
  const page = await signInAs(browser, email);
  for (const path of ["/ar/app/asks", "/ar/app/members"]) {
    await page.goto(path);
    const tall = await page.locator("main .chip").first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hits = (dy: number) => { const t = document.elementFromPoint(x, y + dy); return !!t && (t === el || el.contains(t)); };
      let up = 0, down = 0;
      while (up < 30 && hits(-up - 1)) up++;
      while (down < 30 && hits(down + 1)) down++;
      return up + down + 1;
    });
    expect(tall, path).toBeGreaterThanOrEqual(44);
  }
  await page.context().close();
});
