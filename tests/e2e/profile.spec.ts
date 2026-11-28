import { expect, test } from "@playwright/test";
import edit from "../../src/i18n/messages/profile-edit.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// The profile in parts (PLAN D92, 17 Nov 2026; before: one long form, A13, Q22 B, Q26). The profile page is a list in
// two groups; a line opens one part with its own Save. Five parts since PLAN D93 (22 Nov 2026), with the areas of
// expertise and without the contact questions. Uploads are covered by A3's uploads spec.

const SAVE = "حفظ التغييرات";
const E = edit.ar;

test("the profile is a short list of five parts in two groups, and no field carries a 'who sees this' label (PLAN D92, D93)", async ({ browser }, info) => {
  const email = e2eEmail("profile", info, "list");
  await createMember(email, { headline: "Data lead", company: "Acme", career_goals: [], help_offers: [], interests: [] });
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/profile");
  const seen = page.getByTestId("profile-group-public");
  const mine = page.getByTestId("profile-group-private");
  await expect(seen.getByRole("heading")).toHaveText(E.groups.public.t);
  await expect(mine.getByRole("heading")).toHaveText(E.groups.private.t);
  await expect(seen.locator("a.row")).toHaveCount(3);
  await expect(mine.locator("a.row")).toHaveCount(2);
  // A line says what the part holds, or offers to add it
  await expect(page.getByTestId("profile-row-basics")).toContainText("Data lead · Acme");
  await expect(page.getByTestId("profile-row-looking")).toContainText(E.add);
  await expect(page.locator("form#edit")).toHaveCount(0); // nothing to fill in on the list itself
  await expectNoOverflow(page, [360, 390, 1440]);
  // One part: its title, one line on who sees it, its own few fields
  await page.getByTestId("profile-row-basics").click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\/edit\/basics$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(E.sections.basics);
  await expect(page.getByTestId("profile-who")).toHaveText(E.who.public);
  await expect(page.locator('form#edit input[name="headline"]')).toHaveValue("Data lead");
  await expect(page.locator('form#edit [name="bio"], form#edit [name="phone"]')).toHaveCount(0);
  await expectNoOverflow(page, [360, 390, 1440]);
  // A part of D92 that was folded into another opens the part that holds it now
  await page.goto("/ar/app/profile/edit/work");
  await expect(page).toHaveURL(/\/ar\/app\/profile\/edit\/basics$/);
  await page.goto("/ar/app/profile/edit/goals");
  await expect(page).toHaveURL(/\/ar\/app\/profile\/edit\/looking$/);
  await page.goto("/ar/app/profile/edit/nope");
  await expect(page.locator("form#edit")).toHaveCount(0);
  await page.context().close();
});

test("edit the headline, then the Mashbakni switch; each part saves alone, and nobody is asked about sharing the phone or referrals (A13, Q22 B, D93)", async ({ browser }, info) => {
  const email = e2eEmail("profile", info, "editor");
  const id = await createMember(email, { headline: "Before", ai_opt_out: false, show_phone_to_connections: true, open_to_referrals: true });
  await sql("update profiles set bio = 'Stays as it is' where id = $1", [id]);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/profile/edit/basics");
  const form = page.locator("form#edit");
  await form.locator('input[name="headline"]').fill("Data engineer at an e2e company");
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=basics$/);
  await expect(page.getByTestId("profile-row-basics")).toContainText("Data engineer at an e2e company");

  await page.getByTestId("profile-row-contact").click();
  await expect(form.locator('input[name="show_phone_to_connections"]')).toHaveCount(0);
  // The switch is an sr-only checkbox inside its label: tap the label like a member does
  await form.locator('label:has(input[name="ai_opt_out"])').click();
  await expect(form.locator('input[name="ai_opt_out"]')).toBeChecked();
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=contact$/);
  await page.goto("/ar/app/profile/edit/help");
  await expect(form.locator('input[name="open_to_referrals"], input[name="open_to"]')).toHaveCount(0);
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=help$/);

  await page.goto("/ar/app/profile/edit/contact");
  await expect(form.locator('input[name="ai_opt_out"]')).toBeChecked();
  const [row] = await sql<{ ai_opt_out: boolean; show_phone_to_connections: boolean; open_to_referrals: boolean; headline: string; bio: string }>(
    "select ai_opt_out, show_phone_to_connections, open_to_referrals, headline, bio from profiles where id = $1", [id]);
  expect(row).toEqual({ ai_opt_out: true, show_phone_to_connections: true, open_to_referrals: true, headline: "Data engineer at an e2e company", bio: "Stays as it is" });
  await page.context().close();
});

test("areas of expertise: written on the About part, shown on the profile members see; goals and interests are not (PLAN D93)", async ({ browser }, info) => {
  const email = e2eEmail("profile", info, "expert");
  const id = await createMember(email, { headline: "Accountant", career_goals: ["A new job"], interests: ["Tax law e2e"], linkedin_url: "https://www.linkedin.com/in/e2e" });
  await sql("update profiles set bio = 'Certified accountant.' where id = $1", [id]);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/profile/edit/about");
  await page.getByTestId("expertise-input").fill("محاسبة، طاقة متجددة");
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=about$/);
  expect((await sql<{ expertise: string[] }>("select expertise from profiles where id = $1", [id]))[0].expertise).toEqual(["محاسبة", "طاقة متجددة"]);
  // How members see it: the introduction first, then the expertise; LinkedIn is a button with its icon
  await page.getByTestId("profile-view").click();
  const main = page.locator("main");
  await expect(page.getByTestId("member-expertise")).toContainText("طاقة متجددة");
  await expect(page.getByTestId("member-bio")).toHaveText("Certified accountant.");
  await expect(page.getByTestId("member-linkedin").locator("svg")).toHaveCount(1);
  await expect(main).not.toContainText("Tax law e2e");
  await expect(main).not.toContainText("A new job");
  await expect(main).not.toContainText("وظيفة جديدة");
  await expect(main).not.toContainText("عضوية منذ");
  const bioTop = (await page.getByTestId("member-bio").boundingBox())!.y;
  const expertTop = (await page.getByTestId("member-expertise").boundingBox())!.y;
  expect(bioTop).toBeLessThan(expertTop);
  await expectNoOverflow(page, [360, 390, 1440]);
  await page.context().close();
});

test("saving 'What I'm looking for' with its questions closed keeps every answer (PLAN D93: each question opens in place)", async ({ browser }, info) => {
  const email = e2eEmail("profile", info, "folds");
  const id = await createMember(email, { career_goals: ["Own goal e2e"], interests: ["Own interest e2e"] });
  await sql("update profiles set current_interests = '{Own challenge e2e}', job_fields = '{finance}', job_roles = '{Controller}', job_search = 'no' where id = $1", [id]);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/profile/edit/looking");
  // Four lines, each with the answer saved now; nothing is open
  await expect(page.locator("details[data-testid^='fold-']")).toHaveCount(4);
  await expect(page.getByTestId("fold-goals").locator("summary")).toContainText("Own goal e2e");
  await expect(page.getByTestId("fold-interests").locator("summary")).toContainText("Own interest e2e");
  await expect(page.getByTestId("choices-goals")).toBeHidden();
  await expectNoOverflow(page, [360, 390, 1440]);
  // Only the jobs question is opened and changed
  await page.getByTestId("fold-jobs").locator("summary").click();
  await page.getByTestId("job-roles").fill("Controller، FP&A lead");
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=looking$/);
  const [row] = await sql<{ career_goals: string[]; current_interests: string[]; interests: string[]; job_fields: string[]; job_roles: string[]; job_search: string }>(
    "select career_goals, current_interests, interests, job_fields, job_roles, job_search from profiles where id = $1", [id]);
  expect(row).toEqual({ career_goals: ["Own goal e2e"], current_interests: ["Own challenge e2e"], interests: ["Own interest e2e"], job_fields: ["finance"], job_roles: ["Controller", "FP&A lead"], job_search: "no" });
  await page.context().close();
});

test("changing the phone clears its verification; a phone that is not a number comes back to the part with the field named", async ({ browser }, info) => {
  const email = e2eEmail("profile", info, "phone");
  const id = await createMember(email, { phone: "+972501230001" });
  await sql("update profiles set phone_verified_at = now() where id = $1", [id]);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/profile/edit/contact");
  const phone = page.locator('form#edit input[name="phone"]');
  await phone.evaluate((el) => el.removeAttribute("pattern")); // the server check, not the browser's
  await phone.fill("12");
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\/edit\/contact\?error=phone$/);
  await expect(page.locator("form#edit").getByRole("alert")).toBeVisible();
  await page.locator('form#edit input[name="phone"]').fill("050-123-0002");
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=contact$/);
  const [row] = await sql<{ phone: string; phone_verified_at: string | null }>("select phone, phone_verified_at from profiles where id = $1", [id]);
  expect(row).toEqual({ phone: "+972501230002", phone_verified_at: null });
  await page.context().close();
});

test("the CV sits with the phone, has no link field, and saving another part keeps a link stored earlier (12 Nov 2026: the CV is an uploaded PDF)", async ({ browser }, info) => {
  const email = e2eEmail("profile", info, "cvlink");
  const id = await createMember(email, { cv_url: "https://example.com/old-cv.pdf" });
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/profile/edit/cv"); // the old address of the CV part
  await expect(page).toHaveURL(/\/ar\/app\/profile\/edit\/contact$/);
  await expect(page.locator('input[name="cv_url"]')).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("drive.google.com");
  await expect(page.getByTestId("profile-who")).toHaveText(E.who.contact);
  await page.goto("/ar/app/profile/edit/basics");
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=basics$/);
  expect((await sql<{ cv_url: string | null }>("select cv_url from profiles where id = $1", [id]))[0].cv_url).toBe("https://example.com/old-cv.pdf");
  await page.context().close();
});

test("the old welcome page opens the profile (PLAN D92)", async ({ browser }, info) => {
  const email = e2eEmail("profile", info, "welcome");
  await createMember(email);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/welcome");
  await expect(page).toHaveURL(/\/ar\/app\/profile$/);
  await page.context().close();
});
