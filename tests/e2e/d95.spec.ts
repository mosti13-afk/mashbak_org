import { expect, test } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import edit from "../../src/i18n/messages/profile-edit.json";
import assistant from "../../src/i18n/messages/assistant.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D95 (Mostafa, 22 Nov 2026): Mashbakni saves the work preferences a member states and says so under the answer;
// the profile asks the same four questions; an About me suggested in the chat is saved on the member's own tap.
// Fake driver (AI_FAKE=1): the saving is the server's own reading of the member's message, so it runs as in production.

const G = guidance.ar.mashbakni;
const E = edit.ar;
const SAVE = "حفظ التغييرات";
type Prefs = { job_regions: string[]; job_modes: string[]; job_types: string[]; job_manage: string | null };
const prefs = async (id: string) => (await sql<Prefs>("select job_regions, job_modes, job_types, job_manage from profiles where id = $1", [id]))[0];

test("a preference said to Mashbakni is saved, the note says what, and the profile shows it", async ({ browser }, info) => {
  const email = e2eEmail("d95", info, "a");
  const id = await createMember(email, { headline: "محللة بيانات", locale: "ar" });
  await sql("delete from ai_calls where member_id = $1", [id]);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/mashbakni");
  const box = page.getByRole("textbox", { name: assistant.ar.chat.placeholder });

  // one message at a time: the next is sent only when the answer to the last one has finished
  const answers = page.getByTestId("mashbakni-replies").locator('[data-role="assistant"]');
  const say = async (text: string) => {
    const n = await answers.count();
    await box.fill(text);
    await box.press("Enter");
    await expect(answers).toHaveCount(n + 1);
    await expect(page.getByRole("button", { name: assistant.ar.chat.send, exact: true })).toBeVisible();
  };

  // a question saves nothing and shows no note
  await say("هل توجد وظائف هجينة في الشمال؟");
  await expect(page.getByTestId("mashbakni-replies").getByText("عضو غير موجود")).toBeVisible();
  await expect(page.getByTestId("mashbakni-saved")).toHaveCount(0);
  expect(await prefs(id)).toEqual({ job_regions: [], job_modes: [], job_types: [], job_manage: null });

  // his example, in Arabic
  const EXAMPLE = "لا، بدي شغل بالشمال هايبرد دوام كامل";
  await say(EXAMPLE);
  const note = page.getByTestId("mashbakni-saved");
  await expect(note.getByTestId("mashbakni-saved-text")).toHaveText(G.saved.replace("{what}", "الشمال، هجين، دوام كامل").replace("{was}", ""));
  expect(await prefs(id)).toEqual({ job_regions: ["north"], job_modes: ["hybrid"], job_types: ["full_time"], job_manage: null });
  await expectNoOverflow(page, [360, 390, 1440]);

  // "Undo" puts the profile back, and the note says so
  await note.getByRole("button", { name: G.undo }).click();
  await expect(page.getByTestId("mashbakni-undone")).toHaveText(G.undone);
  await expect(page.getByTestId("mashbakni-saved")).toHaveCount(0);
  expect(await prefs(id)).toEqual({ job_regions: [], job_modes: [], job_types: [], job_manage: null });

  // said again, then one kind changed: the note says what it replaced, and only the newest save can be undone
  await say(EXAMPLE);
  await expect(page.getByTestId("mashbakni-saved")).toHaveCount(1);
  await say("بدي شغل عن بعد");
  await expect(page.getByTestId("mashbakni-saved")).toHaveCount(2);
  await expect(page.getByTestId("mashbakni-saved-text").last()).toHaveText(G.saved.replace("{what}", "عن بُعد").replace("{was}", ` (${G.savedWas.replace("{was}", "هجين")})`));
  await expect(page.getByTestId("mashbakni-undo")).toHaveCount(1);
  expect(await prefs(id)).toEqual({ job_regions: ["north"], job_modes: ["remote"], job_types: ["full_time"], job_manage: null });
  // something the member turns down is not saved as wanted
  await say("الشمال ما بناسبني");
  await expect(answers).toHaveCount(5);
  await expect(page.getByTestId("mashbakni-saved")).toHaveCount(2);
  expect((await prefs(id)).job_regions).toEqual(["north"]);

  // the notes stay with their answers after a reload (the history of this tab)
  await page.reload();
  await expect(page.getByTestId("mashbakni-saved")).toHaveCount(2);
  await expect(page.getByTestId("mashbakni-undone")).toHaveCount(1);

  // "change" opens the part of the profile that holds them, with exactly these ticked
  await page.getByTestId("mashbakni-saved").last().getByRole("link", { name: G.savedEdit }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\/edit\/looking$/);
  const fold = page.getByTestId("fold-jobs");
  await expect(fold.locator("summary")).toContainText("الشمال");
  await fold.locator("summary").click();
  await expect(page.getByTestId("choices-job-regions").locator("input:checked")).toHaveCount(1);
  await expect(page.getByTestId("choices-job-regions").locator('input[value="north"]')).toBeChecked();
  await expect(page.getByTestId("choices-job-modes").locator('input[value="remote"]')).toBeChecked();
  await expect(page.getByTestId("choices-job-types").locator('input[value="full_time"]')).toBeChecked();
  await expect(page.getByTestId("job-manage").locator('input[value="any"]')).toBeChecked();
  // a tick box is drawn as ticked only when its answer is (found 22 Nov: one ticked answer drew them all as ticked)
  const drawn = await fold.evaluate((el) => [...el.querySelectorAll("label")].filter((l) => l.querySelector('input[type="checkbox"], input[type="radio"]'))
    .map((l) => ({ on: l.querySelector("input")!.checked, navy: getComputedStyle(l.querySelector("span[aria-hidden]")!).backgroundColor !== "rgb(255, 255, 255)" })));
  expect(drawn.length).toBeGreaterThan(20);
  expect(drawn.filter((d) => d.on !== d.navy)).toEqual([]);
  await expectNoOverflow(page, [360, 390, 1440]);

  // changed on the profile: another region, no work mode, not a role that manages people
  await page.getByTestId("choices-job-regions").getByText("المركز", { exact: true }).click();
  await page.getByTestId("choices-job-modes").getByText("عن بُعد", { exact: true }).click();
  await page.getByTestId("job-manage").getByText(E.jobManageOptions[1], { exact: true }).click();
  await page.getByRole("button", { name: SAVE }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\?saved=looking$/);
  expect(await prefs(id)).toEqual({ job_regions: ["north", "centre"], job_modes: [], job_types: ["full_time"], job_manage: "no" });
  await page.context().close();
});

test("an About me suggested in the chat is saved to the profile on the member's tap, and only then", async ({ browser }, info) => {
  const email = e2eEmail("d95", info, "b");
  const id = await createMember(email, { headline: "محلل بيانات", bio: "نبذة قديمة", locale: "ar" });
  await sql("delete from ai_calls where member_id = $1", [id]);
  const page = await signInAs(browser, email);
  await page.goto("/ar/app/mashbakni");
  // the starter question that asks for one
  await page.getByTestId("mashbakni-starter").filter({ hasText: assistant.ar.chat.suggestions[3] }).click();
  const save = page.getByTestId("about-save");
  await expect(save).toHaveText(G.aboutSave);
  await expect(page.getByTestId("about-hint")).toHaveText(G.aboutHint);
  // it is for the member's own profile: never offered as a message to send
  await expect(page.getByTestId("draft-send")).toHaveCount(0);
  await expect(page.getByTestId("draft-copy")).toHaveText(G.aboutCopy);
  expect((await sql<{ bio: string }>("select bio from profiles where id = $1", [id]))[0].bio).toBe("نبذة قديمة");
  await expectNoOverflow(page, [360, 390, 1440]);

  await save.click();
  await expect(page.getByTestId("about-saved")).toHaveText(G.aboutSaved);
  await expect(page.getByTestId("about-save")).toHaveCount(0);
  expect((await sql<{ bio: string }>("select bio from profiles where id = $1", [id]))[0].bio).toMatch(/^أعمل في تحليل البيانات/);
  // the conversation is still there, and the link opens the About part with the saved text
  await expect(page.locator('[data-role="user"]')).toHaveCount(1);
  await page.getByRole("link", { name: G.aboutEdit }).click();
  await expect(page).toHaveURL(/\/ar\/app\/profile\/edit\/about$/);
  await expect(page.locator('textarea[name="bio"]')).toHaveValue(/^أعمل في تحليل البيانات/);
  await page.context().close();
});

test("a question the app filled in is sent marked, and saves nothing even when it reads like a wish", async ({ browser }, info) => {
  const email = e2eEmail("d95", info, "c");
  const id = await createMember(email, { headline: "محاسبة", locale: "ar" });
  await sql("delete from ai_calls where member_id = $1", [id]);
  const page = await signInAs(browser, email);
  // as a job page or the home page opens it: the question waits in the box (it may hold a job's title or a member's name)
  await page.goto(`/ar/app/mashbakni?q=${encodeURIComponent("بدي شغل بالجنوب دوام جزئي")}`);
  const box = page.getByRole("textbox", { name: assistant.ar.chat.placeholder });
  await expect(box).toHaveValue("بدي شغل بالجنوب دوام جزئي");
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/mashbakni") && r.method() === "POST");
  await box.press("Enter");
  expect((await sent).postDataJSON()).toMatchObject({ prefilled: true });
  await expect(page.getByTestId("mashbakni-replies").getByText("عضو غير موجود")).toBeVisible();
  await expect(page.getByRole("button", { name: assistant.ar.chat.send, exact: true })).toBeVisible(); // the answer has finished
  await expect(page.getByTestId("mashbakni-saved")).toHaveCount(0);
  expect(await prefs(id)).toEqual({ job_regions: [], job_modes: [], job_types: [], job_manage: null });
  // the member's own next message is read as usual
  await box.fill("بدي شغل بالجنوب دوام جزئي");
  const next = page.waitForRequest((r) => r.url().endsWith("/api/mashbakni") && r.method() === "POST");
  await box.press("Enter");
  expect((await next).postDataJSON().prefilled).toBeUndefined();
  await expect(page.getByTestId("mashbakni-saved")).toHaveCount(1);
  expect(await prefs(id)).toEqual({ job_regions: ["south"], job_modes: [], job_types: ["part_time"], job_manage: null });
  await page.context().close();
});
