import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// Referral flow (e2e flow 4, CL-9, M3, M4; docs/plans/M3.md decision 4, task A1.7): two members on their own browser
// contexts. Per project: an insider B (and a second insider C) at a fresh company, a poster P and three jobs there.

const tag = (info: TestInfo) => info.project.name.replace(/[^a-z0-9]/gi, "").toLowerCase();

interface Fx { a: string; aEmail: string; b: string; bEmail: string; c: string; jobs: { id: string; title: string }[] }

async function setup(info: TestInfo): Promise<Fx> {
  const t = tag(info);
  const name = `E2E Referral Co ${t}`;
  const [{ id: cid }] = await sql<{ id: string }>(
    `insert into companies (slug, name, aliases, sync_enabled) values ($1, $2, array[lower($2)], false)
     on conflict (slug) do update set name = excluded.name returning id`, [`e2e-ref-${t}`, name]);
  const aEmail = e2eEmail("referral", info, "a");
  const bEmail = e2eEmail("referral", info, "b");
  const a = await createMember(aEmail, { full_name_ar: `طالب ${t}`, full_name_en: `Requester ${t}` });
  const b = await createMember(bEmail, { full_name_ar: `بديع ${t}`, full_name_en: `Badee ${t}`, company: name, company_id: cid, open_to_referrals: true });
  const c = await createMember(e2eEmail("referral", info, "c"), { full_name_ar: `كريم ${t}`, full_name_en: `Karim ${t}`, company: name, company_id: cid, open_to_referrals: true });
  const p = await createMember(e2eEmail("referral", info, "p"), { full_name_ar: `ناشر ${t}`, full_name_en: `Poster ${t}` });
  await sql("delete from jobs where company_id = $1", [cid]); // cascades to referral requests from an earlier run
  const jobs: { id: string; title: string }[] = [];
  for (const n of [1, 2, 3]) {
    const title = `E2E referral role ${n} ${t}`;
    const [{ id }] = await sql<{ id: string }>(
      `insert into jobs (title, company, company_id, posted_by, description, source) values ($1, $2, $3, $4, 'An e2e job description that is long enough.', 'member') returning id`,
      [title, name, cid, p]);
    jobs.push({ id, title });
  }
  return { a, aEmail, b, bEmail, c, jobs };
}

async function ask(page: Page, jobId: string, insider: string, o: { cvFile?: boolean } = {}) {
  await page.goto(`/ar/app/jobs/${jobId}`);
  const box = page.getByTestId("referral-box");
  await box.locator(`[data-insider-id="${insider}"] input[type="radio"]`).check();
  await box.locator('textarea[name="message"]').fill("Hello, I would like a referral for this role. I have 6 years in data.");
  // The CV is the PDF uploaded in the profile, or none (12 Nov 2026: the link field is gone)
  await expect(box.locator('input[name="cv_url"]')).toHaveCount(0);
  await expect(box.getByText("رابط", { exact: true })).toHaveCount(0);
  if (o.cvFile) await box.getByText("ملف PDF الذي رفعته", { exact: true }).click();
  else await box.getByText("بدون سيرة ذاتية", { exact: true }).click();
  await box.getByRole("button", { name: "طلب توصية" }).click();
  await expect(page).toHaveURL(new RegExp(`/ar/app/jobs/${jobId}\\?asked=1$`));
}

async function respond(page: Page, jobTitle: string, accept: boolean, note?: string) {
  await page.goto("/ar/app/activity");
  const item = page.getByTestId("activity-needs").getByTestId("activity-referral").filter({ hasText: jobTitle });
  await expect(item).toBeVisible();
  if (note) await item.locator('textarea[name="note"]').fill(note);
  await item.getByRole("button", { name: accept ? "موافقة" : "اعتذار" }).click();
  await expect(page.getByTestId("activity-needs").getByTestId("activity-referral").filter({ hasText: jobTitle })).toHaveCount(0);
}

test("request with the uploaded CV, the insider accepts with a note, the requester reports an interview (CL-9, M3, M4)", async ({ browser }, info) => {
  test.setTimeout(120_000);
  const f = await setup(info);
  const [job] = f.jobs;
  const A = await signInAs(browser, f.aEmail);
  // Without an uploaded CV the box says where to upload one; with one, it is the first choice
  await sql("update profiles set cv_file = null where id = $1", [f.a]);
  await A.goto(`/ar/app/jobs/${job.id}`);
  await expect(A.getByTestId("referral-box").getByTestId("cv-upload-first")).toBeVisible();
  await expect(A.getByTestId("referral-box").getByTestId("cv-upload-first").getByRole("link")).toHaveAttribute("href", "/ar/app/profile/edit/contact");
  await sql("update profiles set cv_file = $2 where id = $1", [f.a, `cvs/${f.a}/cv-a.pdf`]);
  await ask(A, job.id, f.b, { cvFile: true });
  const mine = A.getByTestId("my-request");
  await expect(mine).toHaveAttribute("data-status", "pending");
  // One open request per member per job: the form is replaced by the status card
  await expect(A.getByTestId("referral-box")).toHaveCount(0);

  const B = await signInAs(browser, f.bEmail);
  await B.goto("/ar/app/activity");
  const item = B.getByTestId("activity-needs").getByTestId("activity-referral").filter({ hasText: job.title });
  await expect(item.getByTestId("referral-cv")).toHaveAttribute("href", /\/api\/cv\/referral\/[0-9a-f-]{36}$/);
  await respond(B, job.title, true, "Send me your CV by email, I will pass it on.");

  await A.reload();
  await expect(mine).toHaveAttribute("data-status", "accepted");
  await expect(A.getByTestId("insider-note")).toContainText("Send me your CV by email");
  await mine.locator('select[name="outcome"]').selectOption("interview");
  await mine.getByRole("button", { name: "حفظ" }).click();
  await expect.poll(async () => (await sql<{ outcome: string | null }>(
    "select outcome from referral_requests where job_id = $1 and requester_id = $2", [job.id, f.a]))[0]?.outcome).toBe("interview");
  await A.reload();
  await expect(mine.locator('select[name="outcome"]')).toHaveValue("interview");
  const [r] = await sql<{ status: string; outcome: string; cv_url: string | null; cv_file: string | null; insider_id: string }>(
    "select status, outcome, cv_url, cv_file, insider_id from referral_requests where job_id = $1 and requester_id = $2", [job.id, f.a]);
  expect(r).toEqual({ status: "accepted", outcome: "interview", cv_url: null, cv_file: `cvs/${f.a}/cv-a.pdf`, insider_id: f.b });

  // Notifications (decision 8): one in-app row each, and an email row for each recipient
  const kinds = async (id: string) => (await sql<{ kind: string }>("select kind from notifications where member_id = $1", [id])).map((x) => x.kind);
  expect(await kinds(f.b)).toContain("job_application");
  expect(await kinds(f.a)).toContain("job_application_update");
  const mails = async (id: string, template: string) =>
    (await sql<{ n: number }>("select count(*)::int as n from message_log where member_id = $1 and template = $2 and channel = 'email'", [id, template]))[0].n;
  expect(await mails(f.b, "job_application")).toBeGreaterThanOrEqual(1);
  expect(await mails(f.a, "job_application_update")).toBeGreaterThanOrEqual(1);
  await A.context().close();
  await B.context().close();
});

test("the requester withdraws a pending request and may ask again", async ({ browser }, info) => {
  const f = await setup(info);
  const job = f.jobs[1];
  const A = await signInAs(browser, f.aEmail);
  await ask(A, job.id, f.b);
  await A.getByTestId("my-request").getByRole("button", { name: "سحب الطلب" }).click();
  // Withdrawing asks first (review 16 Nov 2026, CON-05)
  await A.locator("dialog[open]").getByRole("button", { name: "سحب الطلب" }).click();
  await expect(A.getByTestId("my-request")).toHaveAttribute("data-status", "withdrawn");
  await expect(A.getByTestId("referral-box")).toBeVisible();
  await A.context().close();
});

test("after a decline the requester can ask another insider (decision 4)", async ({ browser }, info) => {
  test.setTimeout(120_000);
  const f = await setup(info);
  const job = f.jobs[2];
  const A = await signInAs(browser, f.aEmail);
  await ask(A, job.id, f.b);
  const B = await signInAs(browser, f.bEmail);
  await respond(B, job.title, false);
  await B.context().close();

  await A.reload();
  await expect(A.getByTestId("my-request")).toHaveAttribute("data-status", "declined");
  await ask(A, job.id, f.c);
  await expect(A.getByTestId("my-request")).toHaveAttribute("data-status", "pending");
  await expect(A.getByTestId("my-request")).toContainText(`كريم ${tag(info)}`);
  const rows = await sql<{ insider_id: string; status: string }>(
    "select insider_id, status from referral_requests where job_id = $1 and requester_id = $2 order by created_at", [job.id, f.a]);
  expect(rows).toEqual([{ insider_id: f.b, status: "declined" }, { insider_id: f.c, status: "pending" }]);
  await A.context().close();
});
