import { expect, test } from "@playwright/test";
import pages from "../../src/i18n/messages/site-pages.json";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// /snake (Mustafa 21 Dec 2026): Snake on the old phone, for members registered for the event that has the game.
// Anyone can play (22 Dec 2026): a visitor's round is a tryout, then the page shows the way in; a registered member
// plays a ranked round.

// Member Home shows the card only while the contest runs (SNAKE_CLOSES_AT in src/server/snake.ts, which tests can't import)
const contestOpen = () => Date.now() < Date.parse("2027-01-14T23:59:59+02:00");

test.describe("snake on the old phone", () => {
  test("a visitor plays a tryout round and then sees how to compete", async ({ page }) => {
    await page.goto("/ar/snake");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(pages.ar.snake.title);
    await expect(page.getByTestId("snake-access")).toContainText(pages.ar.snake.lockedTitle);
    await expect(page.getByTestId("snake-login")).toHaveAttribute("href", "/ar/login?next=%2Far%2Fapp%2Fsnake");
    await page.getByTestId("snake-start").click(); // the snake runs straight into the edge
    await expect(page.getByTestId("snake-result")).toContainText(pages.ar.snake.tryout, { timeout: 20_000 });
    await expect(page.getByTestId("snake-access")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test("a member registered for the event plays a ranked round from the event page", async ({ browser }, info) => {
    const email = e2eEmail("snake", info, "player");
    const id = await createMember(email);
    const [ev] = await sql<{ id: string }>(
      `insert into events (title, location, starts_at, ends_at, status, snake_game) values ('{"ar":"المؤتمر","en":"Conference"}', '{"ar":"الناصرة"}', now() + interval '20 days', now() + interval '20 days 6 hours', 'published', true) returning id`);
    await sql("insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [ev.id, id]);
    try {
      const page = await signInAs(browser, email);
      // Member Home has the card too (29 Dec 2026), with the way to the game
      await page.goto("/ar/app");
      if (contestOpen()) await expect(page.getByTestId("home-snake").getByTestId("snake-card-play")).toHaveText(pages.ar.snake.cardButton);
      else await expect(page.getByTestId("home-snake")).toHaveCount(0);
      await page.goto(`/ar/app/events/${ev.id}`);
      await expect(page.getByTestId("snake-card")).toBeVisible();
      await page.getByTestId("snake-card-play").click();
      await expect(page).toHaveURL(/\/ar\/snake$/);
      await expect(page.getByTestId("snake-tries")).toContainText("25");
      await page.getByTestId("snake-start").click();
      // Nobody turns: after the countdown the snake runs into the edge within a few seconds; on a phone the game
      // fills the screen and steps back once it ends.
      await expect(page.getByTestId("snake-result")).toContainText(/\d/, { timeout: 20_000 });
      await expect(page.getByTestId("snake-start")).toHaveText(pages.ar.snake.again, { timeout: 5_000 });
      const [run] = await sql<{ n: number }>("select count(*)::int as n from snake_runs where member_id = $1 and finished_at is not null", [id]);
      expect(run.n).toBe(1);
    } finally {
      await sql("delete from events where id = $1", [ev.id]);
    }
  });

  test("a member not registered sees the card on Home with the way to the event", async ({ browser }, info) => {
    const email = e2eEmail("snake", info, "home");
    await createMember(email);
    const [ev] = await sql<{ id: string }>(
      `insert into events (title, location, starts_at, ends_at, status, snake_game) values ('{"ar":"المؤتمر","en":"Conference"}', '{"ar":"الناصرة"}', now() + interval '20 days', now() + interval '20 days 6 hours', 'published', true) returning id`);
    try {
      const page = await signInAs(browser, email);
      await page.goto("/ar/app");
      const card = page.getByTestId("home-snake");
      if (!contestOpen()) return await expect(card).toHaveCount(0);
      await expect(card).toContainText(pages.ar.snake.cardTitle);
      await expect(card.getByTestId("snake-card-play")).toHaveCount(0);
      await expect(card.getByTestId("snake-card-register")).toHaveText(pages.ar.snake.toEvent);
      await expect(card.getByTestId("snake-card-register")).toHaveAttribute("href", /^\/ar\/app\/events\/[0-9a-f-]+$/);
    } finally {
      await sql("delete from events where id = $1", [ev.id]);
    }
  });
});
