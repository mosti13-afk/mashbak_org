import { expect, test } from "@playwright/test";
import tour from "../../src/i18n/messages/tour.json";
import shell from "../../src/i18n/messages/app-shell-navigation.json";
import edit from "../../src/i18n/messages/profile-edit.json";
import onboarding from "../../src/i18n/messages/onboarding.json";
import community from "../../src/i18n/messages/member-community.json";
import guidance from "../../src/i18n/messages/guidance.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D91 (17 Nov 2026): the app tour after the onboarding (once by itself, again from the account page), the
// profile's blocks and "Other" with who sees each field, what the member is looking for, the notification settings
// without a WhatsApp off switch, and the member area's lighter navigation (no Groups tab, two event filters).
const T = tour.ar;
const S = shell.ar;

test.beforeEach(clearRateLimits);

test("the app tour opens once, points at each place on screen, and can be replayed from the account page", async ({ browser }, info) => {
  const email = e2eEmail("d91t", info, `${Date.now() % 1_000_000}`);
  const id = await createMember(email);
  await sql("update profiles set tour_done_at = null where id = $1", [id]);
  const page = await signInAs(browser, email);
  // D116: the tour shows on Home once (it is recorded as seen when it opens), so a second load of Home would not show it
  if (!/\/ar\/app$/.test(new URL(page.url()).pathname)) await page.goto("/ar/app");
  const t = page.getByTestId("app-tour");
  await expect(t).toHaveAttribute("data-step", "welcome");
  await expect(t.getByRole("dialog")).toContainText(T.steps.welcome.t);
  await expectNoOverflow(page, [390, 1440]);
  await t.getByTestId("tour-next").click();
  await expect(t).toHaveAttribute("data-step", "home");
  await expect(t.getByRole("dialog")).toContainText(S.home);
  // Escape ends it, and it does not come back by itself
  await page.keyboard.press("Escape");
  await expect(t).toHaveCount(0);
  await expect.poll(async () => (await sql<{ done: boolean }>("select tour_done_at is not null as done from profiles where id = $1", [id]))[0].done).toBe(true);
  await page.reload();
  await expect(page.getByTestId("app-tour")).toHaveCount(0);

  // Again from the account page, all the way to the end
  await page.goto("/ar/app/account");
  await page.getByRole("link", { name: T.replay }).click();
  await expect(t).toHaveAttribute("data-step", "welcome");
  for (let k = 0; k < 8; k++) {
    if ((await t.getAttribute("data-step")) === "done") break;
    await t.getByTestId("tour-next").click();
  }
  await expect(t).toHaveAttribute("data-step", "done");
  await t.getByTestId("tour-finish").click();
  await expect(t).toHaveCount(0);
  await page.context().close();
});

test("the profile: answers to choose with Other, and what the member is looking for, in one private part (D91, D92, D93)", async ({ browser }, info) => {
  const email = e2eEmail("d91p", info, `${Date.now() % 1_000_000}`);
  const id = await createMember(email, { headline: "Senior Financial Analyst", career_goals: [], help_offers: [], interests: [] });
  const page = await signInAs(browser, email);
  const save = async (part: string) => {
    await expectNoOverflow(page, [390, 1440]);
    await page.locator("form#edit").getByRole("button", { name: /حفظ/ }).last().click();
    await expect(page).toHaveURL(new RegExp(`saved=${part}$`));
  };
  // Goals, the work wanted and interests are one private part since PLAN D93
  await page.goto("/ar/app/profile/edit/looking");
  await expect(page.getByTestId("profile-legend")).toHaveCount(0); // no legend and no label per field (PLAN D92)
  await expect(page.getByTestId("profile-who")).toHaveText(edit.ar.who.private);
  await expect(page.locator("main")).toContainText(edit.ar.lookingSub);
  // Each question is one line that opens in place; an empty one offers to add
  const open = (id: string) => page.getByTestId(`fold-${id}`).locator("summary").click();
  await expect(page.getByTestId("fold-goals").locator("summary")).toContainText(edit.ar.add);
  await expect(page.getByTestId("choices-goals")).toBeHidden();
  await open("goals");
  await page.getByTestId("choices-goals").getByText(onboarding.ar.goals.options[2], { exact: true }).click();
  await page.getByTestId("choices-goals").locator('input[name="goals_other"]').fill("بناء فريق");
  await open("jobs");
  await page.getByTestId("choices-job-fields").getByText(guidance.ar.find.jobFields.community, { exact: true }).click();
  await page.getByTestId("job-roles").fill("مدير مجتمع، شراكات");
  await open("interests");
  await page.getByTestId("choices-interests").getByText(edit.ar.interestOptions[0], { exact: true }).click();
  await save("looking");
  const [row] = await sql<{ career_goals: string[]; job_fields: string[]; job_roles: string[]; interests: string[] }>(
    "select career_goals, job_fields, job_roles, interests from profiles where id = $1", [id]);
  expect(row).toEqual({ career_goals: [onboarding.ar.goals.options[2], "بناء فريق"], job_fields: ["community"], job_roles: ["مدير مجتمع", "شراكات"], interests: [edit.ar.interestOptions[0]] });
  // Read back: the list says it, the answer is ticked and the own words are in Other
  await expect(page.getByTestId("profile-row-looking")).toContainText(`${onboarding.ar.goals.options[2]}، بناء فريق`);
  await page.getByTestId("profile-row-looking").click();
  await expect(page.getByTestId("fold-goals").locator("summary")).toContainText(`${onboarding.ar.goals.options[2]}، بناء فريق`);
  await open("goals");
  await expect(page.getByTestId("choices-goals").getByLabel(onboarding.ar.goals.options[2])).toBeChecked();
  await expect(page.getByTestId("choices-goals").locator('input[name="goals_other"]')).toHaveValue("بناء فريق");
  await page.context().close();
});

test("notifications: WhatsApp has no off switch, and after a STOP reply it can be turned back on", async ({ browser }, info) => {
  const email = e2eEmail("d91n", info, `${Date.now() % 1_000_000}`);
  // One number per project (desktop and mobile run side by side; a phone belongs to one member)
  const id = await createMember(email, { phone: info.project.name === "mobile" ? "+972501190192" : "+972501190191" });
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/account/notifications");
  await expect(page.locator('input[name="notify_whatsapp"]')).toHaveCount(0);
  await expect(page.getByTestId("wa-always")).toBeVisible();
  await expect(page.locator('input[name="notify_email"]')).toHaveCount(1);
  await sql("update profiles set notify_whatsapp = false where id = $1", [id]);
  await page.reload();
  await expect(page.getByText(community.ar.prefs.waStopped)).toBeVisible();
  await page.getByTestId("wa-on").click();
  await expect(page).toHaveURL(/saved=1/);
  expect((await sql<{ on: boolean }>("select notify_whatsapp as on from profiles where id = $1", [id]))[0].on).toBe(true);
  await page.context().close();
});

test("lighter navigation: no Groups tab, no 'open to تشبيك' filter, and two event filters", async ({ browser }, info) => {
  const email = e2eEmail("d91m", info, `${Date.now() % 1_000_000}`);
  await createMember(email);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/members");
  await expect(page.getByRole("link", { name: guidance.ar.next.groups.tab, exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: S.asks, exact: true })).toBeVisible();
  await page.goto("/ar/app/events");
  const filters = page.getByRole("navigation", { name: S.events }).filter({ has: page.locator("a.chip") });
  await expect(filters.locator("a")).toHaveCount(2);
  await page.context().close();
});
