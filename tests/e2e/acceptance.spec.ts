import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { clearRateLimits, sql } from "./db";

// M6 acceptance sweep (docs/specs/09-testing-qa.md "Layout, accessibility, performance"; CL-1, CL-17): every route of
// the public site, member app and admin, in ar, en and he. Overflow at 360, 390, 768, 1024, 1440; axe (no serious or
// critical WCAG 2.1 AA violations) at the handoff sizes 390 and 1440. Findings are collected and asserted once per
// locale and area, so one run lists all of them. Viewports are set per page, so it runs in the desktop project only.

const LOCALES = ["ar", "en", "he"] as const;
const WIDTHS = [360, 390, 768, 1024, 1440];
const AXE_WIDTHS = new Set([390, 1440]);
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function one(q: string): Promise<string> {
  const rows = await sql<{ v: string }>(q);
  expect(rows.length, q).toBe(1);
  return rows[0].v;
}

async function ids() {
  return {
    event: await one("select id::text v from events where status = 'published' and members_only = false and starts_at > now() order by starts_at limit 1"),
    program: await one("select slug v from programs where is_active order by slug limit 1"),
    ask: await one("select id::text v from asks where status = 'open' order by created_at limit 1"),
    company: await one("select slug v from companies order by slug limit 1"),
    job: await one("select id::text v from jobs order by created_at limit 1"),
    member: await one("select p.id::text v from profiles p join users u on u.id = p.id where p.status = 'active' and p.role = 'member' and u.email <> 'demo-member@mashbak.test' order by p.created_at limit 1"),
  };
}

type Ids = Awaited<ReturnType<typeof ids>>;

const PUBLIC = (i: Ids) => ["", "/about", "/our_programs", `/our_programs/${i.program}`, "/events", `/events/${i.event}`, "/faq", "/contact", "/policy", "/terms", "/accessibility", "/how-many-clicks", "/attending", "/application", "/login"];
const MEMBER = (i: Ids) => [
  "/app", "/app/profile", "/app/account", "/app/account/notifications", "/app/activity", "/app/asks", `/app/asks/${i.ask}`, "/app/asks/new",
  "/app/companies", `/app/companies/${i.company}`, "/app/connections", "/app/events", `/app/events/${i.event}`, "/app/jobs", `/app/jobs/${i.job}`,
  "/app/jobs/new", "/app/mashbakni", "/app/members", `/app/members/${i.member}`,
];
const ADMIN = (i: Ids) => [
  "/admin", "/admin/applications", "/admin/members", "/admin/programs", "/admin/reviews", "/admin/faqs", "/admin/dropdowns", "/admin/settings",
  "/admin/messages", "/admin/notifications", "/admin/audit", "/admin/companies", "/admin/jobs", "/admin/events", `/admin/events/${i.event}`, "/admin/events/new",
];

async function demoSignIn(page: Page, locale: string, as: "member" | "admin") {
  await page.goto(`/${locale}/login`);
  await page.locator(`form:has(input[name="as"][value="${as}"]) button`).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/${as === "admin" ? "admin" : "app"}$`));
}

async function sweep(page: Page, locale: string, routes: string[]): Promise<string[]> {
  const found: string[] = [];
  // CSP violations (M6 hardening) show as console errors; collected per page and reported with the path.
  let csp: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy|Refused to (load|execute|apply|frame|connect)/i.test(m.text())) csp.push(m.text().slice(0, 160));
  });
  for (const r of routes) {
    const path = `/${locale}${r}`;
    for (const width of WIDTHS) {
      csp = [];
      await page.setViewportSize({ width, height: 900 });
      const res = await page.goto(path);
      if (!res || res.status() >= 400) {
        found.push(`${path}: HTTP ${res?.status()}`);
        break;
      }
      if (!page.url().endsWith(path)) {
        found.push(`${path}: redirected to ${new URL(page.url()).pathname}`);
        break;
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) {
        const culprit = await page.evaluate(() => {
          const w = window.innerWidth;
          const el = [...document.querySelectorAll("body *")].find((e) => {
            const b = e.getBoundingClientRect();
            return b.width > 0 && (b.right > w + 1 || b.left < -1);
          });
          return el ? `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}.${[...el.classList].slice(0, 3).join(".")}` : "?";
        });
        found.push(`${path} @${width}: overflow ${overflow}px (${culprit})`);
      }
      if (AXE_WIDTHS.has(width)) {
        const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        for (const v of violations.filter((v) => v.impact === "serious" || v.impact === "critical")) {
          found.push(`${path} @${width}: axe ${v.id} [${v.impact}] x${v.nodes.length}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
        }
      }
      for (const c of new Set(csp)) found.push(`${path} @${width}: CSP ${c}`);
    }
  }
  return found;
}

test.describe("acceptance sweep (M6, CL-1, CL-17)", () => {
  test.describe.configure({ timeout: 600_000 });
  let i: Ids;
  test.beforeAll(async ({}, info) => {
    if (info.project.name === "desktop") i = await ids();
  });
  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop", "sets its own viewports");
    await clearRateLimits();
  });

  for (const locale of LOCALES) {
    test(`public site, ${locale}`, async ({ page }) => {
      expect(await sweep(page, locale, PUBLIC(i))).toEqual([]);
    });
    test(`member app, ${locale}`, async ({ page }) => {
      await demoSignIn(page, locale, "member");
      expect(await sweep(page, locale, MEMBER(i))).toEqual([]);
    });
    test(`admin, ${locale}`, async ({ page }) => {
      await demoSignIn(page, locale, "admin");
      expect(await sweep(page, locale, ADMIN(i))).toEqual([]);
    });
  }
});
