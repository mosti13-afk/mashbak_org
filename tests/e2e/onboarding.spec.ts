import { expect, test } from "@playwright/test";
import copy from "../../src/i18n/messages/onboarding.json";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// Onboarding: a pop-up over the member area that cannot be closed, one question per step, finished only when every
// question has an answer. Three questions since the member experience review of 13 Nov 2026: the goal, the challenge,
// and how the member can help. PLAN D92 (17 Nov 2026): answers are a list, one per line; the challenge question shows
// only the answers that fit the chosen goal; "are you open to job offers?" left the first step (the goal "A new job"
// answers it); the answers are changed later in the profile's parts (the welcome page opens the profile).

const C = copy.en;

test("a new member answers the three questions in a pop-up that cannot be closed", async ({ browser }, info) => {
  const email = e2eEmail("onb", info, "new");
  const id = await createMember(email, { bio: "I lead a data team and enjoy helping engineers move into management.", career_goals: [], help_offers: [] });
  await sql("update profiles set onboarded_at = null, current_interests = '{}', job_search = null where id = $1", [id]);
  const other = e2eEmail("onb", info, "reader");
  await createMember(other);

  const page = await signInAs(browser, email);
  const pop = page.getByTestId("onboarding");
  await expect(pop).toBeVisible();
  await page.goto("/en/app");
  await expect(pop).toBeVisible();
  await expect(pop.getByRole("dialog")).toContainText(C.goals.t);
  await expect(pop.getByTestId("onboarding-step")).toHaveText("Question 1 of 3");
  // It cannot be closed: no close button, Escape does nothing, and it is there on every page of the member area
  await expect(pop.getByRole("button", { name: /close|later|skip/i })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(pop).toBeVisible();
  await page.goto("/en/app/jobs");
  await expect(pop).toBeVisible();
  await expect(page.locator("[inert]").first()).toBeAttached();

  // Next needs an answer: a goal (the first step no longer asks about job offers, PLAN D92)
  await pop.getByTestId("onboarding-next").click();
  await expect(pop.getByTestId("onboarding-need")).toHaveText(C.wizard.needChoice);
  await expect(pop.getByTestId("onboarding-jobs")).toHaveCount(0);
  // One answer per line: every goal is a full-width row under the one before
  const goalRows = pop.getByTestId("rows-goals").locator("label:visible");
  await expect(goalRows).toHaveCount(C.goals.options.length);
  const boxes = await goalRows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: Math.round(r.x), w: Math.round(r.width) })));
  expect(new Set(boxes.map((b) => `${b.x}:${b.w}`)).size).toBe(1);
  await pop.getByText(C.goals.options[0], { exact: true }).click();
  await pop.getByTestId("onboarding-next").click();
  await expect(pop.getByRole("dialog")).toContainText(C.challenges.t);
  // Only the challenges that fit "A new job" (four), then "Nothing specific right now"; "Other" is the last line
  await expect(pop.getByTestId("rows-challenges").locator("label:visible")).toHaveText(
    [C.challenges.options[0], C.challenges.options[1], C.challenges.options[5], C.challenges.options[2], C.challenges.options[8]]);
  await expect(pop.getByText(C.challenges.options[7], { exact: true })).toHaveCount(0);
  await expect(pop.getByTestId("other-challenge_other")).toBeVisible();
  await pop.getByText(C.challenges.options[0], { exact: true }).click();
  await pop.getByTestId("onboarding-next").click();
  await expect(pop.getByRole("dialog")).toContainText(C.help.t);
  await expect(pop.getByTestId("onboarding-step")).toHaveText("Question 3 of 3");
  // Back keeps the answers
  await pop.getByRole("button", { name: C.wizard.back }).click();
  await expect(pop.getByLabel(C.challenges.options[0])).toBeChecked();
  await pop.getByTestId("onboarding-next").click();
  await pop.getByRole("button", { name: C.wizard.finish }).click();
  await expect(pop.getByTestId("onboarding-need")).toHaveText(C.wizard.needChoice);
  await pop.getByText(C.help.options[1], { exact: true }).click();
  await pop.getByRole("button", { name: C.wizard.finish }).click();

  await expect(page).toHaveURL(/\/en\/app\?welcome=1$/);
  await expect(page.getByTestId("onboarding")).toHaveCount(0);
  const [row] = await sql<{ bio: string; onboarded: boolean; career_goals: string[]; help_offers: string[]; current_interests: string[]; job_search: string }>(
    "select bio, onboarded_at is not null as onboarded, career_goals, help_offers, current_interests, job_search from profiles where id = $1", [id]);
  expect(row).toEqual({
    bio: "I lead a data team and enjoy helping engineers move into management.", onboarded: true, job_search: "yes",
    career_goals: [C.goals.options[0]], help_offers: [C.help.options[1]], current_interests: [C.challenges.options[0]],
  });

  // No tour: the home page is there at once, and a section says what it is for the first time it opens
  await expect(page.getByTestId("app-tour")).toHaveCount(0);
  await expect(page.getByTestId("home-week")).toBeVisible();
  await page.goto("/en/app/members");
  const hint = page.getByTestId("hint-members");
  await expect(hint).toBeVisible();
  await hint.getByRole("button").click();
  await expect(hint).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("member-list")).toBeVisible();
  await expect(page.getByTestId("hint-members")).toHaveCount(0);
  await expect(page.getByTestId("onboarding")).toHaveCount(0);

  // The answers are changed later in the profile's parts: the goal is ticked there (PLAN D92)
  await page.goto("/en/app/welcome");
  await expect(page).toHaveURL(/\/en\/app\/profile$/);
  await page.getByTestId("profile-row-looking").click(); // goals sit in "What I'm looking for" since PLAN D93
  await page.getByTestId("fold-goals").locator("summary").click();
  await expect(page.getByTestId("choices-goals").getByLabel(C.goals.options[0])).toBeChecked();
  await page.context().close();

  const reader = await signInAs(browser, other);
  await expect(reader.getByTestId("onboarding")).toHaveCount(0);
  await reader.goto(`/en/app/members/${id}`);
  await expect(reader.getByTestId("member-bio")).toHaveText(row.bio);
  await reader.context().close();
});

test("a ticked challenge stays when the goal changes, and a failed save says so (PLAN D92)", async ({ browser }, info) => {
  const email = e2eEmail("onb", info, "fit");
  const id = await createMember(email, { career_goals: [], help_offers: [] });
  await sql("update profiles set onboarded_at = null, current_interests = '{}', job_search = null where id = $1", [id]);
  const page = await signInAs(browser, email, "en");
  const pop = page.getByTestId("onboarding");
  const list = pop.getByTestId("rows-challenges");
  await pop.getByText(C.goals.options[0], { exact: true }).click(); // a new job
  await pop.getByTestId("onboarding-next").click();
  await list.getByText(C.challenges.options[5], { exact: true }).click(); // writing a strong CV
  // Back to the goal: management instead of a new job. The list changes, the tick stays in it.
  await pop.getByRole("button", { name: C.wizard.back }).click();
  await pop.getByText(C.goals.options[0], { exact: true }).click();
  await pop.getByText(C.goals.options[1], { exact: true }).click();
  await pop.getByTestId("onboarding-next").click();
  await expect(list.locator("label:visible")).toHaveText(
    [C.challenges.options[3], C.challenges.options[7], C.challenges.options[2], C.challenges.options[4], C.challenges.options[5], C.challenges.options[8]]);
  await expect(list.getByLabel(C.challenges.options[5])).toBeChecked();
  // The pop-up says why it is back after a save that did not go through
  await page.goto("/en/app?onboarding=failed");
  await expect(page.getByTestId("onboarding-failed")).toHaveText(C.error);
  await page.goto("/en/app?onboarding=incomplete");
  await expect(page.getByTestId("onboarding-failed")).toHaveText(C.wizard.incomplete);
  await page.context().close();
});
