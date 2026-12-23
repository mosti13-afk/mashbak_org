import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import tables from "../../src/i18n/messages/event-tables.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Table numbers at an event (PLAN D127): the admin sees the result, assigns, moves one person by hand and shows the
// numbers; the member's ticket and the door then carry them, and a late guest gets a free place at the door.
const L = tables.ar.admin;
const D = tables.ar.door;

async function axe(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test("assign, move, show; the ticket and the door show the number", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const mail = (k: string) => e2eEmail("tables", info, k);
  const ids: string[] = [];
  for (const k of ["a", "b", "c", "d", "e"]) ids.push(await createMember(mail(k), { full_name_ar: `ضيف ${k} ${info.project.name}` }));
  await createMember(mail("helper"), { full_name_ar: `مساعدة ${info.project.name}` });
  const [{ id: ev }] = await sql<{ id: string }>(
    `insert into events (title, location, starts_at, ends_at, status) values ('{"ar":"فعالية الطاولات"}', '{"ar":"الناصرة"}', now() + interval '1 hour', now() + interval '3 hours', 'published') returning id`);
  try {
    await sql("insert into registrations (event_id, member_id, status) select $1, m, 'registered' from unnest($2::uuid[]) m", [ev, ids.slice(0, 4)]);
    await sql("insert into event_helpers (event_id, member_id) select $1, id from profiles where email = $2", [ev, mail("helper")]);

    await clearRateLimits();
    await page.goto("/ar/login");
    await page.locator('form:has(input[name="as"][value="admin"]) button').click();
    await expect(page).toHaveURL(/\/ar\/admin$/);
    await page.goto(`/ar/admin/events/${ev}?tab=tables`);
    await page.getByTestId("tables-form").locator('input[name="seats"]').fill("3");
    await page.getByTestId("tables-form").getByRole("button").click();
    await expect(page.getByTestId("tables-plan")).toContainText(L.planLine.replace("{people}", "2").replace("{tables}", "2"));
    await page.getByTestId("tables-plan").getByRole("button").click();
    await expect(page.getByTestId("table-1").getByTestId("table-guest")).toHaveCount(2);
    await expect(page.getByTestId("tables-state")).toHaveText(L.hidden);

    // One person by hand, from table 1 to table 2
    await page.getByTestId("table-1").getByTestId("table-guest").first().click();
    await page.getByTestId("guest-dialog").locator("select").selectOption("2");
    await page.getByTestId("guest-dialog").getByRole("button", { name: L.move, exact: true }).click();
    await expect(page.getByTestId("table-2").getByTestId("table-count")).toHaveText("3 / 3");
    // Assigning again closes its question, and the person moved by hand stays
    await page.getByRole("button", { name: L.again, exact: true }).first().click();
    await page.locator("dialog[open]").getByRole("button", { name: L.again, exact: true }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    expect((await sql("select 1 from event_seats where event_id = $1 and locked and table_no = 2", [ev])).length).toBe(1);
    await axe(page, "tables tab");
    await expectNoOverflow(page, [360, 390, 1440]);

    // The member sees nothing until the admin shows the numbers
    const [{ email, no }] = await sql<{ email: string; no: number }>(
      "select p.email, s.table_no as no from event_seats s join registrations r on r.id = s.registration_id join profiles p on p.id = r.member_id where s.event_id = $1 and s.locked", [ev]);
    expect(no).toBe(2);
    const member = await signInAs(browser, email);
    await member.goto(`/ar/app/events/${ev}`);
    await expect(member.getByTestId("ticket")).toBeVisible();
    await expect(member.getByTestId("ticket-table")).toHaveCount(0);
    await page.getByRole("button", { name: L.show, exact: true }).first().click();
    await page.locator("dialog[open]").getByRole("button", { name: L.show, exact: true }).click();
    await expect(page.getByTestId("tables-state")).toHaveText(L.shown);
    await member.reload();
    await expect(member.getByTestId("ticket-table")).toContainText("2");
    await member.context().close();

    // The door: numbers on the list, and a free place for someone who registered late
    await sql("insert into registrations (event_id, member_id, status) values ($1, $2, 'registered')", [ev, ids[4]]);
    const door = await signInAs(browser, mail("helper"));
    await door.goto(`/ar/app/events/${ev}/door`);
    await expect(door.getByTestId("door-table")).toHaveCount(4);
    await door.getByTestId("door-give-table").click();
    await expect(door.getByTestId("door-list").locator("li", { hasText: "ضيف e" }).getByTestId("door-table")).toHaveText(D.table.replace("{n}", "1"));
    await axe(door, "door page with tables");
    await expectNoOverflow(door, [360, 390, 1440]);
    await door.context().close();
  } finally {
    await sql("delete from events where id = $1", [ev]);
  }
});
