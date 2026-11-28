import { expect, test } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D78 (Mostafa, 15 Nov 2026): "I see recommended jobs for my position, it feels far off" and "give one recommended
// job and say if you want more, go to Mashbakni". The position (the member's own title), the field, the company and the
// bio decide the job; the city, the partner badge or colleagues alone never make a job "close". One job, then a line
// that opens Mashbakni with the question written. Replaces the D70 test (two jobs, closest by region).
const G = guidance.ar;

test.beforeEach(clearRateLimits);

test("the member's own title finds one job, and a line opens Mashbakni with the question written", async ({ browser }, info) => {
  const tag = `zr${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
  const me = e2eEmail("d78", info, tag);
  await createMember(me, { headline: `قائد مجتمع | أفكار تسويقية ${tag}`, sector: `حقل ${tag}`, city: "عكا", interests: [], career_goals: [] });
  await sql("insert into jobs (title, company, location, job_type, work_mode, description, source) values ($1, $2, 'Tel Aviv', 'full_time', 'hybrid', 'x', 'member'), ($3, $4, 'Israel, Yokneam', 'full_time', 'hybrid', 'x', 'member')",
    [`Marketing Manager ${tag}`, `Brand Co ${tag}`, `Senior Mechanical Engineer ${tag}`, `North Co ${tag}`]);
  try {
    const page = await signInAs(browser, me);
    await page.goto("/ar/app");
    const block = page.getByTestId("opportunities");
    await expect(block.getByRole("heading")).toHaveText(G.hub.jobs);
    const rows = block.locator("a.row");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(`Marketing Manager ${tag}`);
    await expect(rows.first()).toContainText(G.rec.why.role);
    const ask = block.getByTestId("jobs-ask-mashbakni");
    await expect(ask).toContainText(G.rec.jobsMore);
    await ask.getByRole("link").click();
    await expect(page).toHaveURL(/\/ar\/app\/mashbakni\?q=/);
    await expect(page.getByRole("textbox").first()).toHaveValue(G.rec.jobsAsk);

    await page.goto("/ar/app/jobs");
    const lead = page.getByTestId("jobs-for-you");
    await expect(lead.locator("a.row")).toHaveCount(1);
    await expect(lead.locator("a.row").first()).toContainText(`Marketing Manager ${tag}`);
    await expect(lead.getByTestId("jobs-ask-mashbakni")).toBeVisible();
    await expectNoOverflow(page, [360, 390, 1440]);
    await page.context().close();
  } finally {
    await sql("delete from jobs where title in ($1, $2)", [`Marketing Manager ${tag}`, `Senior Mechanical Engineer ${tag}`]);
  }
});

test("nothing close to the member's work: no job is shown as recommended, only the Mashbakni line", async ({ browser }, info) => {
  const tag = `zn${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
  const me = e2eEmail("d78", info, tag);
  await createMember(me, { headline: `Zqx ${tag}`, sector: `حقل ${tag}`, city: "عكا", interests: [], career_goals: [] });
  try {
    const page = await signInAs(browser, me);
    await page.goto("/ar/app");
    const block = page.getByTestId("opportunities");
    await expect(block.locator("a.row")).toHaveCount(0);
    await expect(block).not.toContainText(G.next.newest);
    await expect(block.getByTestId("jobs-ask-mashbakni")).toContainText(G.rec.jobsNone);

    await page.goto("/ar/app/jobs");
    await expect(page.getByTestId("jobs-for-you")).toHaveCount(0);
    await expect(page.getByTestId("jobs-closest")).toHaveCount(0);
    const none = page.getByTestId("jobs-none-close");
    await expect(none.getByTestId("jobs-ask-mashbakni")).toContainText(G.rec.jobsNone);
    await expect(page.getByTestId("job-list")).toBeVisible(); // the full list stays below
    await expectNoOverflow(page, [390, 1440]);
    await page.context().close();
  } finally { /* the member is removed with the e2e database */ }
});

// PLAN D81: an uploaded CV is read, and a field it keeps coming back to finds a job even when the title does not.
test("an uploaded CV finds a job its field names, with the reason 'close to the experience in your CV'", async ({ browser }, info) => {
  const tag = `zc${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
  const me = e2eEmail("d81", info, tag);
  const id = await createMember(me, { headline: "Zqx Qwv", sector: `حقل ${tag}`, city: "عكا", interests: [], career_goals: [], cv_url: null });
  await sql("update profiles set bio = null where id = $1", [id]); // only the CV names the work
  await sql("insert into jobs (title, company, location, job_type, work_mode, description, source) values ($1, $2, 'Tel Aviv', 'full_time', 'hybrid', 'x', 'member')",
    [`Marketing Manager ${tag}`, `Brand Co ${tag}`]);
  try {
    const page = await signInAs(browser, me);
    await page.goto("/ar/app/profile/edit/contact");
    const done = page.waitForResponse((r) => r.url().endsWith("/api/upload/cv") && r.request().method() === "POST");
    await page.getByTestId("cv-input").setInputFiles("tests/fixtures/uploads/cv-text.pdf");
    expect((await done).status()).toBe(200);
    const [row] = await sql<{ body: string }>("select body from profile_cv_text where member_id = $1", [id]);
    expect(row.body).toContain("Marketing Manager at Example Ltd");
    await page.goto("/ar/app");
    const rows = page.getByTestId("opportunities").locator("a.row");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(`Marketing Manager ${tag}`);
    await expect(rows.first()).toContainText(G.rec.why.cv);
    await page.context().close();
  } finally {
    await sql("delete from jobs where title = $1", [`Marketing Manager ${tag}`]);
  }
});
