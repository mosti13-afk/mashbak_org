import { expect, test } from "@playwright/test";
import nav from "../../src/i18n/messages/app-shell-navigation.json";
import guidance from "../../src/i18n/messages/guidance.json";
import area from "../../src/i18n/messages/member-area.json";
import onboarding from "../../src/i18n/messages/onboarding.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D69 (Mostafa, 15 Nov 2026): "how people view my profile", the job offers question as yes or no on the jobs
// page, help requests only (the name "بدّي / بقدر" and the "I can offer" post are gone), a member card that says who
// the person is, what they do and in which field, and "Other" with a free field in the onboarding questions.
const A = area.ar.asks;
const N = guidance.ar.next;
const stamp = (info: { project: { name: string } }) => `${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;

test.beforeEach(clearRateLimits);

test("a member opens their own profile as other members see it, without the request buttons", async ({ browser }, info) => {
  const email = e2eEmail("d69", info, `me${stamp(info)}`);
  const id = await createMember(email, {
    full_name_ar: "سلمى معاينة", headline: "Product Manager", company: "Wix", city: "حيفا",
    bio: "أعمل في إدارة المنتجات منذ ست سنوات.", help_offers: [onboarding.ar.help.options[1]],
  });
  const page = await signInAs(browser, email);
  // The member's own page without ?preview=1 is still the editor
  await page.goto(`/ar/app/members/${id}`);
  await expect(page).toHaveURL(/\/ar\/app\/profile$/);
  await page.getByTestId("profile-view").click();
  await expect(page).toHaveURL(new RegExp(`/ar/app/members/${id}\\?preview=1$`));
  await expect(page.getByTestId("profile-preview")).toContainText(guidance.ar.profile.preview);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("سلمى معاينة");
  await expect(page.getByTestId("member-bio")).toContainText("إدارة المنتجات");
  // Nothing to request from oneself, and nothing "in common" with oneself
  await expect(page.getByRole("button", { name: area.ar.members.requestChat })).toHaveCount(0);
  await expect(page.getByTestId("member-common")).toHaveCount(0);
  await expectNoOverflow(page, [360, 390, 1440]);
  await page.getByTestId("profile-preview").getByRole("link").click();
  await expect(page).toHaveURL(/\/ar\/app\/profile$/);
  // The same door from the account page
  await page.goto("/ar/app/account");
  await expect(page.getByTestId("account-view")).toHaveText(nav.ar.acc.view);
  await page.getByTestId("account-view").click();
  await expect(page.getByTestId("profile-preview")).toBeVisible();
  await page.context().close();
});

test("the jobs page asks \"open to job offers?\" with yes, only for something exceptional, and no, until it is answered (D69, D104)", async ({ browser }, info) => {
  const yes = e2eEmail("d69", info, `jy${stamp(info)}`);
  const no = e2eEmail("d69", info, `jn${stamp(info)}`);
  const maybe = e2eEmail("d69", info, `jm${stamp(info)}`);
  const [yesId, noId, maybeId] = [await createMember(yes), await createMember(no), await createMember(maybe)];
  await sql("update profiles set job_search = null where id = any($1::uuid[])", [[yesId, noId, maybeId]]);
  for (const [email, id, pick, stored] of [[yes, yesId, 0, "yes"], [maybe, maybeId, 1, "maybe"], [no, noId, 2, "no"]] as const) {
    const page = await signInAs(browser, email);
    await page.goto("/ar/app/jobs");
    const card = page.getByTestId("jobs-question");
    await expect(card).toContainText(N.jobSearch.q);
    await expect(card.getByRole("button")).toHaveText([N.jobSearch.options[0], N.jobSearch.options[1], N.jobSearch.options[2]]);
    await expectNoOverflow(page, [360, 390, 1440]);
    await card.getByRole("button", { name: N.jobSearch.options[pick], exact: true }).click();
    await expect(page).toHaveURL(/\/ar\/app\/jobs$/);
    await expect(page.getByTestId("jobs-question")).toHaveCount(0);
    expect(await sql("select job_search from profiles where id = $1", [id])).toEqual([{ job_search: stored }]);
    // The profile keeps the answer changeable, with the same three choices
    await page.goto("/ar/app/profile/edit/looking");
    await page.getByTestId("fold-jobs").locator("summary").click(); // each question opens in place (PLAN D93)
    const choice = page.getByTestId("job-search").locator('input[name="job_search"]');
    await expect(choice).toHaveCount(3); // yes, only for something exceptional, no
    await expect(page.getByTestId("job-search").locator(`input[value="${stored}"]`)).toBeChecked();
    await page.context().close();
  }
});

test("help requests only: one button, no kind to choose, and an old offer shows only to its author", async ({ browser }, info) => {
  const tag = stamp(info);
  const author = e2eEmail("d69", info, `ho${tag}`);
  const reader = e2eEmail("d69", info, `hr${tag}`);
  const authorId = await createMember(author, { full_name_ar: `كاتب ${tag}` });
  await createMember(reader);
  const offer = `عرض قديم ${tag}`;
  const ask = `طلب مساعدة ${tag}`;
  await sql("insert into asks (member_id, kind, title) values ($1, 'offer', $2), ($1, 'ask', $3)", [authorId, offer, ask]);

  const page = await signInAs(browser, reader);
  await page.goto("/ar/app/asks");
  await expect(page.getByRole("link", { name: A.newAsk, exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: A.newOffer })).toHaveCount(0);
  await expect(page.getByRole("link", { name: A.mine, exact: true })).toBeVisible();
  await expect(page.getByTestId("ask-list")).toContainText(ask);
  await expect(page.getByTestId("ask-list")).not.toContainText(offer);
  await expect(page.locator("body")).not.toContainText("بدّي");
  await expectNoOverflow(page, [360, 390, 1440]);
  // The author's page lists the request, not the offer
  await page.goto(`/ar/app/members/${authorId}`);
  await expect(page.getByTestId("member-asks")).toContainText(ask);
  await expect(page.getByTestId("member-asks")).not.toContainText(offer);
  // The form: a title and details (no tags field, UX-18); the kind is not a choice
  await page.goto("/ar/app/asks/new");
  await expect(page.locator('input[name="tags"]')).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(A.newAsk);
  await expect(page.locator('input[name="kind"]')).toHaveAttribute("type", "hidden");
  await expect(page.locator('input[type="radio"]')).toHaveCount(0);
  await expectNoOverflow(page, [360, 390, 1440]);
  // The home page has one button to post, and it opens the request form
  await page.goto("/ar/app");
  const post = page.locator('[data-testid="home-post"]:visible, [data-testid="home-post-wide"]:visible').getByRole("link");
  await expect(post).toHaveCount(1);
  await expect(post).toHaveAttribute("href", "/ar/app/asks/new");
  await page.context().close();

  const own = await signInAs(browser, author);
  await own.goto("/ar/app/asks?f=mine");
  await expect(own.getByTestId("ask-list")).toContainText(offer);
  await expect(own.getByTestId("ask-list")).toContainText(ask);
  await own.context().close();
});

test("a member card says who the person is, what they do, where and in which field", async ({ browser }, info) => {
  const tag = `zc${stamp(info)}`;
  await createMember(e2eEmail("d69", info, `${tag}-a`), {
    full_name_ar: `${tag} رنا`, headline: "Data Engineering Team Lead", company: "Check Point", sector: `حقل ${tag}`, city: "الناصرة",
  });
  const me = e2eEmail("d69", info, `${tag}-me`);
  await createMember(me);
  const page = await signInAs(browser, me);
  await page.goto(`/ar/app/members?q=${tag}`);
  const row = page.getByTestId("member-list").locator("a.row", { hasText: `${tag} رنا` });
  await expect(row.getByTestId("person-role")).toHaveText("Data Engineering Team Lead");
  const facts = row.getByTestId("person-facts");
  await expect(facts).toContainText("Check Point");
  await expect(facts).toContainText(`حقل ${tag}`);
  await expect(facts).toContainText("الناصرة");
  // Read from the top: the name, then the role, then the facts
  const y = async (testid: string) => (await row.getByTestId(testid).boundingBox())!.y;
  expect(await y("person-role")).toBeLessThan(await y("person-facts"));
  // The three filters fit on a phone without being cut (they open under one "Filter" button there, UX-11)
  await page.goto("/ar/app/members");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("filters-fold").click();
  for (const id of ["filter-field", "filter-region", "filter-help"]) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.x, `${id} starts on the screen`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${id} ends on the screen`).toBeLessThanOrEqual(390);
  }
  await expectNoOverflow(page, [360, 390, 1440]);
  await page.context().close();
});

test("onboarding: \"Other\" opens a field for the member's own goal and challenge, and closing it empties it", async ({ browser }, info) => {
  const C = onboarding.ar;
  const email = e2eEmail("d69", info, `ob${stamp(info)}`);
  const id = await createMember(email, { career_goals: [], help_offers: [] });
  await sql("update profiles set onboarded_at = null, current_interests = '{}', job_search = null where id = $1", [id]);
  const page = await signInAs(browser, email);
  const pop = page.getByTestId("onboarding");
  await expect(pop).toBeVisible();
  const goal = pop.locator('input[name="goal"]');
  await expect(goal).toBeHidden();
  const chip = pop.getByTestId("other-goal");
  await expect(chip).toHaveText(C.otherChip);
  await chip.click();
  await expect(goal).toBeFocused();
  await goal.fill("فتح مكتب استشارات");
  // Closing "Other" empties the field: with no goal left, Next asks for an answer
  await chip.click();
  await expect(goal).toBeHidden();
  // PLAN D92: the first step no longer asks "open to job offers?"
  await expect(pop.getByTestId("onboarding-jobs")).toHaveCount(0);
  await pop.getByTestId("onboarding-next").click();
  await expect(pop.getByTestId("onboarding-need")).toBeVisible();
  await chip.click();
  await expect(goal).toHaveValue("");
  await goal.fill("فتح مكتب استشارات");
  await pop.getByTestId("onboarding-next").click();
  await expect(pop.getByRole("dialog")).toContainText(C.challenges.t);
  await pop.getByTestId("other-challenge_other").click();
  await pop.locator('input[name="challenge_other"]').fill("التوفيق بين العمل والدراسة");
  await pop.getByTestId("onboarding-next").click();
  await expect(pop.getByRole("dialog")).toContainText(C.help.t);
  await pop.getByText(C.help.options[1], { exact: true }).click();
  await pop.getByRole("button", { name: C.wizard.finish }).click();
  await expect(page).toHaveURL(/\/ar\/app\?welcome=1$/);
  const [row] = await sql<{ career_goals: string[]; current_interests: string[]; job_search: string | null }>(
    "select career_goals, current_interests, job_search from profiles where id = $1", [id]);
  expect(row).toEqual({ career_goals: ["فتح مكتب استشارات"], current_interests: ["التوفيق بين العمل والدراسة"], job_search: null });
  await page.context().close();
});
