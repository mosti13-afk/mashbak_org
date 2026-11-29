import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import guidance from "../../src/i18n/messages/guidance.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Member Home (M1 story, docs/plans/M3.md decision 11, task A1.7) and every A1 route: no horizontal overflow and no
// serious axe violations (CL-3, CL-4, CL-17). Data per Playwright project (decision 15).

async function company(slug: string, name: string): Promise<string> {
  const [{ id }] = await sql<{ id: string }>(
    `insert into companies (slug, name, aliases, sync_enabled) values ($1, $2, array[lower($2)], false)
     on conflict (slug) do update set name = excluded.name returning id`, [slug, name]);
  return id;
}
async function job(title: string, companyId: string, companyName: string, postedBy: string, o: { managerial?: boolean } = {}): Promise<string> {
  const [{ id }] = await sql<{ id: string }>(
    `insert into jobs (title, company, company_id, posted_by, description, is_managerial, source)
     values ($1, $2, $3, $4, 'An e2e job description that is long enough.', $5, 'member') returning id`,
    [title, companyName, companyId, postedBy, o.managerial ?? false]);
  return id;
}
const tag = (info: TestInfo) => info.project.name.replace(/[^a-z0-9]/gi, "").toLowerCase();

async function axeClean(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = violations.filter((v) => v.nodes.length && (v.impact === "serious" || v.impact === "critical"));
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

const G = guidance.ar;

test.describe("member Home (M1)", () => {
  test("the profile completion bar says how full the profile is and what is missing; the company step only when a company is named (PLAN D81)", async ({ browser }, info) => {
    const email = e2eEmail("home", info, "fresh");
    const id = await createMember(email, { company_id: null, cv_url: null });
    await sql(`update profiles set company = 'E2E Unlisted Co', headline = 'Community Manager', sector = 'Marketing', bio = 'About me', expertise = '{Community building}', interests = '{Marketing}',
               help_offers = '{Interviews}', city = 'Haifa', years_experience = 5, avatar_url = '/api/media/avatar/x/y.webp', linkedin_url = 'https://www.linkedin.com/in/e2e',
               cv_file = null, cv_url = null where id = $1`, [id]);
    const C = G.next.completion;
    const page = await signInAs(browser, email);
    const bar = page.getByTestId("profile-completion");
    await expect(bar).toBeVisible();
    // each missing item is its own link, so the member picks what to fill in (D104)
    await expect(bar.getByTestId("completion-items").getByRole("link")).toHaveText([`+${C.items.cv}`, `+${C.items.companyLink}`]);
    await expect(bar.getByTestId("completion-percent")).toHaveText("83%"); // 10 of 12 (the areas of expertise count since PLAN D93)
    // a member between jobs has no company to link: the step is not asked (member experience review, 13 Nov 2026)
    await sql("update profiles set company = null where id = $1", [id]);
    await page.reload();
    await expect(bar.getByTestId("completion-items").getByRole("link")).toHaveText([`+${C.items.cv}`]);
    await expect(bar.getByTestId("completion-percent")).toHaveText("91%"); // 10 of 11
    await bar.getByTestId("completion-item-cv").click();
    // An item opens the part where it is filled in (PLAN D92, D104); the list shows the bar too
    await expect(page).toHaveURL(/\/ar\/app\/profile\/edit\/contact$/); // the CV sits with the phone since PLAN D93
    await page.goto("/ar/app/profile");
    await expect(page.getByTestId("profile-completion").getByTestId("completion-percent")).toHaveText("91%");
    await page.context().close();
  });

  test("a followed company's job is an opportunity with the reason \"At a company you follow\"", async ({ browser }, info) => {
    const t = tag(info);
    const email = e2eEmail("home", info, "follower");
    const me = await createMember(email);
    await sql("update profiles set job_search = 'yes' where id = $1", [me]);
    const poster = await createMember(e2eEmail("home", info, "poster"));
    const name = `E2E Home Co ${t}`;
    const cid = await company(`e2e-home-${t}`, name);
    await createMember(e2eEmail("home", info, "insider"), { company: name, company_id: cid, open_to_referrals: true });
    const title = `E2E followed role ${t}`;
    await job(title, cid, name, poster);
    await sql("insert into company_follows (member_id, company_id) values ($1, $2) on conflict do nothing", [me, cid]);

    const page = await signInAs(browser, email, "en");
    const row = page.getByTestId("opportunities").getByRole("link", { name: new RegExp(title) });
    await expect(row).toBeVisible();
    await expect(row).toContainText("At a company you follow");
    await page.context().close();
  });

  test("a pending chat request is the next step: it leads the page and is answered on the card", async ({ browser }, info) => {
    const email = e2eEmail("home", info, "needed");
    const me = await createMember(email);
    const from = await createMember(e2eEmail("home", info, "asker"), { full_name_ar: `سائل ${tag(info)}`, full_name_en: `Asker ${tag(info)}` });
    await sql("delete from connections where requester_id = $1 and recipient_id = $2", [from, me]);
    await sql("insert into connections (requester_id, recipient_id, message) values ($1, $2, 'Hello, can we talk about your team?')", [from, me]);

    const page = await signInAs(browser, email);
    const needs = page.getByTestId("needs-you");
    await expect(needs).toContainText(`سائل ${tag(info)}`);
    await expect(needs).toContainText("طلب تشبيك");
    await expect(needs).toContainText("Hello, can we talk about your team?");
    // the only next step on the page: no first-step or introduction card beside it
    await expect(page.getByTestId("first-request")).toHaveCount(0);
    await expect(page.getByTestId("home-intro")).toHaveCount(0);
    await needs.getByTestId("next-accept").click();
    await expect(page).toHaveURL(/\/ar\/app$/);
    await expect(page.getByTestId("needs-you")).toHaveCount(0);
    expect((await sql<{ status: string }>("select status from connections where requester_id = $1 and recipient_id = $2", [from, me]))[0].status).toBe("accepted");
    await page.context().close();
  });

  test("exactly one Mashbakni entry per viewport (C3) and en and he smoke", async ({ browser }, info) => {
    const email = e2eEmail("home", info, "smoke");
    await createMember(email);
    const page = await signInAs(browser, email);
    await expect(page.getByTestId("mashbakni-entry").filter({ visible: true })).toHaveCount(1);
    for (const [l, dir] of [["en", "ltr"], ["he", "rtl"]] as const) {
      await page.goto(`/${l}/app`);
      await expect(page.locator("html")).toHaveAttribute("lang", l);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByTestId("mashbakni-entry").filter({ visible: true })).toHaveCount(1);
      await expectNoOverflow(page);
    }
    await page.context().close();
  });
});

test("every A1 route fits the screen and has no serious axe violations (CL-17)", async ({ browser }, info) => {
  test.setTimeout(240_000);
  const t = tag(info);
  const email = e2eEmail("routes", info, "viewer");
  await createMember(email, { headline: "Product designer", help_offers: ["Portfolio review"] });
  const other = await createMember(e2eEmail("routes", info, "other"), {
    full_name_en: "A member with a rather long name for wrapping checks", headline: "Senior engineering manager, platform and data infrastructure",
    bio: "Long bio. ".repeat(40), career_goals: ["Management"], interests: ["Data"], help_offers: ["Interviews", "CV review"],
  });
  const name = `E2E Routes Company With A Long Name ${t}`;
  const cid = await company(`e2e-routes-${t}`, name);
  await sql("update profiles set company = $2, company_id = $3, open_to_referrals = true where id = $1", [other, name, cid]);
  const jid = await job(`E2E routes job with a long title for wrapping on small screens ${t}`, cid, name, other, { managerial: true });

  const page = await signInAs(browser, email);
  const paths = ["/app", "/app/profile", "/app/members", `/app/members/${other}`, "/app/companies", `/app/companies/e2e-routes-${t}`,
    "/app/jobs", "/app/jobs/new", `/app/jobs/${jid}`];
  for (const p of paths) {
    await page.goto(`/ar${p}`);
    await expect(page.getByRole("heading", { level: 1 }), p).toBeVisible();
    await expectNoOverflow(page);
    await axeClean(page, p);
  }
  await page.context().close();
});
