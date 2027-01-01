import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import dict from "../../src/i18n/messages/app-dictionary.json";
import pages from "../../src/i18n/messages/site-pages.json";
import site from "../../src/i18n/messages/public-site.json";
import { clearRateLimits, sql } from "./db";

// Workstream A1 (docs/plans/M2.md task A1.6): public site P1 to P6, P9 to P11; V1, V2, CL-2, CL-4, CL-17, Q23, Q24, Q29, Q30.

const WIDTHS = [360, 390, 768, 1024, 1440];
const ROUTES = ["", "/about", "/our_programs", "/our_programs/career-boost", "/events", "/faq", "/contact", "/policy", "/terms", "/accessibility", "/how-many-clicks", "/attending"];

async function eventId(membersOnly: boolean): Promise<string> {
  const rows = await sql<{ id: string }>(
    "select id from events where status = 'published' and members_only = $1 and starts_at > now() order by starts_at limit 1",
    [membersOnly],
  );
  expect(rows.length, `a seeded upcoming ${membersOnly ? "members-only" : "open"} event`).toBe(1);
  return rows[0].id;
}

async function noOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

test.describe("landing (P1, V1, CL-2)", () => {
  test("has exactly 7 sections and the hero facts from HERO_FACTS (Q23)", async ({ page }) => {
    await page.goto("/ar");
    // 7 since the site review of 13 Nov 2026 (9 before): the community video and the platform block are on the About page
    await expect(page.locator("[data-landing-section]")).toHaveCount(7);
    const hero = page.locator('[data-landing-section="hero"]');
    for (const fact of ["+500", "+300"]) await expect(hero.getByText(fact, { exact: true })).toBeVisible();
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(2); // Organization and WebSite (site review, 13 Nov 2026)
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("the app demo shows its final frame (on the About page since 13 Nov 2026)", async ({ page }) => {
      await page.goto("/en/about");
      await expect(page.locator("[data-hero-state]")).toHaveAttribute("data-hero-state", "accepted");
      await expect(page.locator("[data-hero-toast]")).toHaveCSS("opacity", "1");
    });
  });

  test("the app demo animation runs while visible (on the About page since 13 Nov 2026)", async ({ page }) => {
    await page.goto("/ar/about");
    const demo = page.locator("[data-hero-state]");
    await demo.scrollIntoViewIfNeeded();
    await expect(demo).toHaveAttribute("data-hero-state", "answer", { timeout: 6000 });
  });
});

test.describe("programs, events, FAQ (P3 to P5, V2)", () => {
  test("programs list shows 10 programs and Career Boost shows its sessions (Q28)", async ({ page }) => {
    await page.goto("/ar/our_programs");
    await expect(page.getByTestId("program")).toHaveCount(10);
    await page.goto("/ar/our_programs/career-boost");
    await expect(page.getByTestId("program-length")).toContainText(`6 ${site.ar.programs.sessions}`);
    await page.goto("/ar/our_programs/no-such-program");
    await expect(page.locator("h1, p").filter({ hasText: "404" })).toBeVisible();
  });

  test("events list shows the seeded upcoming events, members-only ones included (decision 14)", async ({ page }) => {
    const open = await eventId(false);
    const membersOnly = await eventId(true);
    await page.goto("/en/events");
    const list = page.getByTestId("event-list");
    await expect(list.locator(`a[href="/en/events/${open}"]`)).toBeVisible();
    await expect(list.locator(`a[href="/en/events/${membersOnly}"]`)).toBeVisible();
    // D101: the annual conference shows as "coming soon": a card with no link, so nobody can register yet
    const coming = page.getByTestId("coming-event");
    await expect(coming).toContainText("Mashbak annual conference");
    await expect(coming.locator("a, button")).toHaveCount(0);
  });

  test("a members-only event shows Sign in to register and no online link to visitors (Q24)", async ({ page }) => {
    const [online] = await sql<{ id: string; online_url: string }>(
      "select id, online_url from events where status = 'published' and members_only and is_online and online_url is not null and starts_at > now() limit 1",
    );
    const id = online?.id ?? (await eventId(true));
    await page.goto(`/en/events/${id}`);
    await expect(page.getByTestId("members-only")).toHaveText(dict.en.events.membersOnly);
    await expect(page.getByRole("link", { name: dict.en.events.loginToRegister }).locator("visible=true"))
      .toHaveAttribute("href", `/en/login?next=${encodeURIComponent(`/en/app/events/${id}`)}`);
    await expect(page.getByRole("link", { name: site.en.apply }).locator("visible=true").first()).toHaveAttribute("href", "/en/application");
    if (online) expect(await page.content()).not.toContain(online.online_url);
  });

  test("FAQ: How do I apply? mentions the two steps of the join form (PLAN D72)", async ({ page }) => {
    await page.goto("/en/faq");
    const q = page.getByRole("button", { name: "How do I apply?" });
    await q.click();
    await expect(q).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(/two steps/)).toBeVisible();
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
  });
});

test.describe("contact (P6)", () => {
  test.beforeEach(async () => clearRateLimits());

  test("a message shows the success notice and stores one row with its locale", async ({ page }, info) => {
    const email = `contact-${info.project.name}-${Date.now()}@mashbak.test`;
    await page.goto("/he/contact");
    await page.locator('input[name="name"]').fill("Lina Haddad");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="phone"]').fill("050-441-1004");
    await page.locator('textarea[name="message"]').fill("I would like to hear about the programs.");
    await page.getByRole("button", { name: site.he.contact.send }).click();
    await expect(page).toHaveURL(/\/he\/contact\?ok=1$/);
    await expect(page.getByRole("status")).toHaveText(site.he.contact.sent);
    const rows = await sql<{ locale: string; phone: string }>("select locale, phone from contact_messages where email = $1", [email]);
    expect(rows).toEqual([{ locale: "he", phone: "+972504411004" }]);
  });

  test("a filled honeypot stores nothing", async ({ page }, info) => {
    const email = `bot-${info.project.name}-${Date.now()}@mashbak.test`;
    await page.goto("/en/contact");
    await page.locator('input[name="name"]').fill("Bot");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('textarea[name="message"]').fill("Buy now");
    await page.locator('input[name="website"]').evaluate((el: HTMLInputElement) => { el.value = "https://spam.example"; });
    await page.getByRole("button", { name: site.en.contact.send }).click();
    await expect(page).toHaveURL(/\/en\/contact\?ok=1$/);
    expect(await sql("select 1 from contact_messages where email = $1", [email])).toEqual([]);
  });
});

test.describe("policy and accessibility (P9, P10, Q30)", () => {
  test("both pages render; the accessibility page names the coordinator's email", async ({ page }) => {
    await page.goto("/ar/policy");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(site.ar.policy.title);
    await expect(page.getByText("info@mashbak.org").first()).toBeVisible();
    // version 2.2 (1 Jan 2027, D130): the version line and the controller's company number
    await expect(page.getByTestId("legal-note")).toHaveText(pages.ar.policy.version);
    await expect(page.locator("main")).toContainText("515909224");
    // the policy's text is set smaller (14 px, Mostafa 7 Dec 2026)
    expect(await page.locator("[data-small] article p").first().evaluate((el) => getComputedStyle(el).fontSize)).toBe("14px");
    await page.goto("/ar/accessibility");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("a11y-contact")).toContainText("m.bakri@co-impact.org.il");
    await expect(page.locator("footer").locator('a[href="/ar/accessibility"]')).toBeVisible();
  });

  test("old reference names redirect permanently", async ({ request }) => {
    for (const [from, to] of [["/ar/programs", "/ar/our_programs"], ["/en/apply", "/en/application"], ["/he/privacy", "/he/policy"]]) {
      const r = await request.get(from, { maxRedirects: 0 });
      expect(r.status(), from).toBe(308);
      expect(r.headers().location, from).toBe(to);
    }
  });
});

// One host for the site (docs/specs/01-architecture.md): www keeps the path and query and moves to mashbak.org, where
// sign-in cookies and every email link live. HTTP only, so the desktop project is enough.
test("www.mashbak.org redirects permanently to mashbak.org, keeping the path and query", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "HTTP only");
  for (const [from, to] of [
    ["/ar/our_programs?ref=1", "https://mashbak.org/ar/our_programs?ref=1"],
    ["/robots.txt", "https://mashbak.org/robots.txt"],
  ]) {
    const r = await request.get(from, { headers: { host: "www.mashbak.org" }, maxRedirects: 0 });
    expect(r.status(), from).toBe(308);
    expect(r.headers().location, from).toBe(to);
  }
  // Any other host is served as it is
  expect((await request.get("/ar/our_programs", { maxRedirects: 0 })).status()).toBe(200);
});

test.describe("language and header (e2e 12, CL-4)", () => {
  test("switching language from /ar/about lands on /en/about", async ({ page }) => {
    await page.goto("/ar/about");
    // The footer switch is gone (11 Nov 2026): the header letter opens the other languages
    await expect(page.locator("footer [data-testid='language-switcher']")).toHaveCount(0);
    await page.locator("header [data-testid='language-mini']").getByRole("button", { name: "العربية" }).click();
    await page.locator("header [data-testid='language-mini']").getByRole("button", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en\/about$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  });

  test("the one-letter language switch is in the header on every public page (replaces CL-4, 10 Nov 2026)", async ({ page }) => {
    for (const r of ROUTES) {
      await page.goto(`/ar${r}`);
      await expect(page.locator("header [data-testid='language-mini']"), r).toBeVisible();
      await expect(page.locator("header [data-testid='language-mini'] button"), r).toHaveCount(1); // closed: the current letter only
    }
  });

  test("the mobile menu closes on a link to the page that is already open", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/ar/about");
    const menu = page.getByRole("dialog");
    // by its name: the header may hold other buttons that expand something (a language switch, for one)
    const trigger = page.locator("header").getByRole("button", { name: site.ar.nav.menu, exact: true });
    // the menu button answers only once the header has hydrated, so press it until the sheet shows
    await expect(async () => {
      if (!(await menu.isVisible())) await trigger.click({ timeout: 2000 });
      await expect(menu).toBeVisible({ timeout: 2000 });
    }).toPass();
    // no pathname changes here, so the menu has to close on the click itself
    await menu.locator('a[href="/ar/about"]').click();
    await expect(menu).toBeHidden();
    await expect(page).toHaveURL(/\/ar\/about$/);
    expect(await page.evaluate(() => document.body.style.overflow), "the page behind scrolls again").toBe("");
  });
});

test.describe("layout and accessibility on every public page", () => {
  test("no horizontal overflow at 360, 390, 768, 1024 and 1440 (CL-17)", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "sets its own widths; one project is enough");
    test.setTimeout(180_000);
    const ev = await eventId(true);
    for (const locale of ["ar", "en", "he"]) {
      for (const r of [...ROUTES, `/events/${ev}`]) {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`/${locale}${r}`);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          expect(await noOverflow(page), `/${locale}${r} at ${width}px`).toBe(true);
        }
      }
    }
  });

  test("axe finds no serious or critical violations", async ({ page }) => {
    test.setTimeout(120_000);
    const ev = await eventId(true);
    const found: string[] = [];
    for (const r of [...ROUTES, `/events/${ev}`]) {
      await page.goto(`/ar${r}`);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      found.push(...bad.map((v) => `${r || "/"}: ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`));
    }
    expect(found).toEqual([]);
  });
});
