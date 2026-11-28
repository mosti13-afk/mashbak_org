import { expect, test, type TestInfo } from "@playwright/test";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// Members directory, member page and companies (A6, M2 story, CL-8; docs/plans/M3.md task A1.7). Data per project.

const tag = (info: TestInfo) => info.project.name.replace(/[^a-z0-9]/gi, "").toLowerCase();

async function setup(info: TestInfo) {
  const t = tag(info);
  const name = `E2E Directory Co ${t}`;
  const slug = `e2e-dir-${t}`;
  const [{ id: cid }] = await sql<{ id: string }>(
    `insert into companies (slug, name, aliases, sync_enabled) values ($1, $2, array[lower($2)], false)
     on conflict (slug) do update set name = excluded.name returning id`, [slug, name]);
  const viewer = e2eEmail("dir", info, "viewer");
  await createMember(viewer);
  const otherEmail = e2eEmail("dir", info, "insider1");
  const other = await createMember(otherEmail, { company: name, company_id: cid, open_to_referrals: true, phone: "+972501119901", full_name_ar: `عضو الدليل ${t}`, full_name_en: `Directory member ${t}` });
  const insiders = [other];
  for (const n of [2, 3, 4]) {
    insiders.push(await createMember(e2eEmail("dir", info, `insider${n}`), { company: name, company_id: cid, open_to_referrals: true, phone: `+97250111990${n}` }));
  }
  const poster = insiders[3];
  await sql("delete from jobs where company_id = $1", [cid]);
  await sql(
    `insert into jobs (title, company, company_id, posted_by, description, source) values ($1, $2, $3, $4, 'An e2e job description that is long enough.', 'member')`,
    [`E2E directory role ${t}`, name, cid, poster]);
  return { t, name, slug, cid, viewer, other, otherEmail };
}

test("search finds a member by company; cards and the member page never show another member's email or phone (A6)", async ({ browser }, info) => {
  const d = await setup(info);
  const page = await signInAs(browser, d.viewer);
  await page.goto(`/ar/app/members?q=${encodeURIComponent(d.name)}`);
  const list = page.getByTestId("member-list");
  await expect(list).toContainText(`عضو الدليل ${d.t}`);
  await expect(list.getByRole("link")).toHaveCount(4);
  const html = await page.content();
  expect(html).not.toContain(d.otherEmail);
  expect(html).not.toMatch(/\+97250111990\d/);

  await list.getByRole("link", { name: new RegExp(`عضو الدليل ${d.t}`) }).click();
  await expect(page).toHaveURL(new RegExp(`/ar/app/members/${d.other}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`عضو الدليل ${d.t}`);
  const member = await page.content();
  expect(member).not.toContain(d.otherEmail);
  expect(member).not.toMatch(/\+97250111990\d/);
  // Any other @mashbak.test address would be a leak too (the viewer's own email never appears on these pages)
  expect(member.match(/[\w.+-]+@mashbak\.test/g) ?? []).toEqual([]);
  await page.context().close();
});

test("the member page shows more than the name: the field, what the two share, the company's open jobs, and a line when there is no introduction", async ({ browser }, info) => {
  const d = await setup(info);
  await sql("update profiles set bio = null, sector = 'E2E Sector', city = 'E2E City', interests = array['E2E Interest'], open_to_mentoring = true where id = $1", [d.other]);
  await sql("update profiles set sector = 'e2e sector', city = 'Elsewhere', interests = array['e2e interest', 'Other'] where email = $1", [d.viewer]);
  const page = await signInAs(browser, d.viewer);
  await page.goto(`/en/app/members/${d.other}`);
  await expect(page.getByTestId("member-meta")).toContainText("E2E Sector");
  await expect(page.getByTestId("member-meta")).not.toContainText("Member since"); // gone since PLAN D93
  // No "can be requested" chips (review 16 Nov 2026, UX-04): they looked like buttons and did nothing
  await expect(page.getByTestId("member-open-to")).toHaveCount(0);
  // In common: the field matches whatever the letter case; the city differs and is not listed
  const common = page.getByTestId("member-common");
  await expect(common).toContainText("The same field: E2E Sector");
  await expect(common).not.toContainText("E2E Interest"); // interests are private since PLAN D93
  await expect(page.locator("main")).not.toContainText("E2E Interest");
  await expect(common).not.toContainText("city");
  await expect(page.getByTestId("member-no-bio")).toContainText(`Directory member ${d.t}`);
  const jobs = page.getByTestId("member-company-jobs");
  await expect(jobs).toContainText(`E2E directory role ${d.t}`);
  await expect(jobs.getByRole("link", { name: `All jobs at ${d.name}` })).toHaveAttribute("href", `/en/app/companies/${d.slug}`);
  await expect(page.getByTestId("member-asks")).toHaveCount(0);

  await sql("update profiles set bio = 'I lead an e2e team and enjoy helping new managers.' where id = $1", [d.other]);
  await page.reload();
  await expect(page.getByTestId("member-bio")).toContainText("I lead an e2e team");
  await expect(page.getByTestId("member-no-bio")).toHaveCount(0);
  await page.context().close();
});

test("follow a company: it shows as followed and its jobs appear under \"Companies I follow\" (M2)", async ({ browser }, info) => {
  const d = await setup(info);
  const viewerId = (await sql<{ id: string }>("select id from users where email = $1", [d.viewer]))[0].id;
  await sql("delete from company_follows where member_id = $1 and company_id = $2", [viewerId, d.cid]);
  const page = await signInAs(browser, d.viewer);
  // Following is on the company's own page since the site review (13 Nov 2026); the list row is one thing to tap
  // and shows a badge once the company is followed.
  await page.goto(`/ar/app/companies?q=${encodeURIComponent(d.name)}`);
  const row = page.locator(`[data-company="${d.slug}"]`);
  await expect(row.getByRole("button")).toHaveCount(0);
  await expect(row.getByTestId("following-badge")).toHaveCount(0);
  await row.getByRole("link").click();
  await page.getByRole("button", { name: "متابعة", exact: true }).click();
  await expect(page.getByRole("button", { name: "أتابعها", exact: true })).toBeVisible();
  await page.goto(`/ar/app/companies?q=${encodeURIComponent(d.name)}`);
  await expect(row.getByTestId("following-badge")).toHaveText("أتابعها");
  await page.goto("/ar/app/jobs?f=following");
  await expect(page.getByTestId("job-list")).toContainText(`E2E directory role ${d.t}`);
  await page.context().close();
});

test("the company page lists its members in a stable daily rotation with a signal (CL-8)", async ({ browser }, info) => {
  const d = await setup(info);
  const page = await signInAs(browser, d.viewer);
  await page.goto(`/ar/app/companies/${d.slug}`);
  const rows = page.getByTestId("insiders").locator("[data-insider-id]");
  await expect(rows).toHaveCount(4);
  const order = await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-insider-id")));
  await expect(rows.first().getByTestId("signal")).toHaveText(/\S/);
  await page.reload();
  expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-insider-id")))).toEqual(order);
  await page.context().close();
});

test("the Members tab opens the directory, and its tabs run Members and Community questions (no Groups tab, D91); Events has its own tab (13 Nov 2026)", async ({ browser }, info) => {
  const email = e2eEmail("dir", info, "tabs");
  await createMember(email);
  const page = await signInAs(browser, email);
  await page.goto("/en/app");
  // The Members entry of the navigation (side bar on desktop, bottom bar on phones) leads to the directory
  const entry = page.locator('a[href="/en/app/members"]:visible').filter({ hasText: "Members" }).first();
  await entry.click();
  await expect(page).toHaveURL(/\/en\/app\/members$/);
  const tabs = page.locator("nav.seg").first().locator("a");
  expect(await tabs.evaluateAll((as) => as.map((a) => a.getAttribute("href")))).toEqual(["/en/app/members", "/en/app/asks"]);
  await expect(tabs.first()).toHaveAttribute("aria-current", "page");
  await page.locator('a[href="/en/app/events"]:visible').filter({ hasText: "Events" }).first().click();
  await expect(page).toHaveURL(/\/en\/app\/events$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Events");
  await expect(page.locator("nav.seg")).toHaveCount(0);
  await page.context().close();
});
