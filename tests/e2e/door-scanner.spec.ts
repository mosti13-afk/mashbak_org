import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import dict from "../../src/i18n/messages/app-dictionary.json";
import tables from "../../src/i18n/messages/event-tables.json";
import guidance from "../../src/i18n/messages/guidance.json";
import { sql } from "./db";
import { fakeCameraArgs, qrVideo } from "./fake-camera";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D97 (Mostafa, 23 Nov 2026): the door scanner keeps the camera open from one ticket to the next, and the door
// list can be searched by name. The scanner is tested with a real camera stream: Chromium's fake camera plays a
// video of the ticket's QR code (tests/e2e/fake-camera.ts), and the page reads it as it would at the door.
const T = dict.ar.admin;
const D = guidance.ar.next.door;
const state = (page: Page) => page.getByTestId("door-scanner");

test.describe.serial("the door scanner and the search by name", () => {
  let ev: string, helperEmail: string, codeA: string, nameA: string, nameB: string;
  let camera: Browser | undefined, ph: Page | undefined, plain: Page | undefined;

  test.beforeAll(async ({}, info) => {
    const mark = `${info.project.name}-${Date.now()}`;
    helperEmail = e2eEmail("scan", info, "helper");
    nameA = `هدى الماسح ${info.project.name}`;
    nameB = `أحمد الماسح ${info.project.name}`;
    await createMember(helperEmail, { full_name_ar: `مساعد الماسح ${info.project.name}` });
    const a = await createMember(e2eEmail("scan", info, "a"), { full_name_ar: nameA });
    const b = await createMember(e2eEmail("scan", info, "b"), { full_name_ar: nameB, full_name_en: `Ahmad Scanner ${info.project.name}` });
    const helper = (await sql<{ id: string }>("select id from profiles where email = $1", [helperEmail]))[0].id;
    [{ id: ev }] = await sql<{ id: string }>(
      `insert into events (title, location, starts_at, ends_at, status) values ($1::jsonb, '{"ar":"الناصرة"}', now() + interval '1 hour', now() + interval '3 hours', 'published') returning id`,
      [JSON.stringify({ ar: `فعالية الماسح ${mark}` })]);
    await sql("delete from registrations where member_id = any($1::uuid[])", [[a, b]]);
    const regs = await sql<{ member_id: string; checkin_code: string }>(
      "insert into registrations (event_id, member_id, status) select $1, m, 'registered' from unnest($2::uuid[]) m returning member_id, checkin_code", [ev, [a, b]]);
    codeA = regs.find((r) => r.member_id === a)!.checkin_code;
    await sql("insert into event_helpers (event_id, member_id) values ($1, $2)", [ev, helper]);
  });
  test.afterAll(async () => {
    await ph?.context().close();
    await plain?.context().close();
    await camera?.close();
    await sql("delete from events where id = $1", [ev]);
  });

  test("scan, confirm with Enter, and the camera reads again; the same ticket is then reported as already in", async ({}, info) => {
    // The ticket's own QR content: the door link with its code
    const file = qrVideo(`https://mashbak.org/ar/app/events/${ev}/door?code=${codeA}`, `${info.project.name}-${info.workerIndex}`);
    camera = await chromium.launch({ args: fakeCameraArgs(file) });
    ph = await signInAs(camera, helperEmail);
    // From the event page, as a helper gets there: the link is not under the phone's action bar, and it loads the door
    // page as a full page, so the camera is allowed at once (D97)
    await ph.goto(`/ar/app/events/${ev}`);
    await ph.getByTestId("door-link").click();
    await expect(ph).toHaveURL(new RegExp(`/ar/app/events/${ev}/door$`));
    await expect(ph.getByTestId("door-count")).toContainText("0 / 2");
    await ph.getByTestId("door-scan").click();
    // The camera opens inside the page, the code is read and the name is shown; nothing is checked in yet
    await expect(ph.getByTestId("scan-name")).toHaveText(nameA, { timeout: 20_000 });
    expect((await sql("select 1 from registrations where event_id = $1 and status = 'attended'", [ev])).length).toBe(0);
    await expect(ph.getByTestId("scan-confirm")).toBeFocused();
    await ph.keyboard.press("Enter");
    await expect(ph.getByTestId("scan-result")).toContainText(`${T.checkinOk}: ${nameA}`);
    await expect(ph.getByTestId("scan-count")).toContainText("1 / 2");
    expect((await sql("select 1 from registrations where event_id = $1 and status = 'attended' and checked_in_at is not null", [ev])).length).toBe(1);
    // It goes back to reading on its own, with the camera still on
    await expect(state(ph)).toHaveAttribute("data-state", "scanning", { timeout: 5_000 });
    expect(await ph.locator("[data-testid=door-scanner] video").evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream | null)?.getTracks().filter((t) => t.readyState === "live").length ?? 0)).toBe(1);
    // The same ticket is still in front of the camera: after a pause it is read again and reported, not checked in twice
    await expect(ph.getByTestId("scan-result")).toContainText(T.checkinDup, { timeout: 15_000 });
    await expect(ph.getByTestId("scan-result")).toContainText(nameA);
    await expect(ph.getByTestId("scan-count")).toContainText("1 / 2");
    // D127: once the event's tables are shown, someone already in without a table can still be given one here
    await sql("insert into event_tables (event_id, no, seats) values ($1, 7, 2)", [ev]);
    await sql("update events set tables_shown_at = now() where id = $1", [ev]);
    await ph.getByTestId("scan-again").click();
    await expect(ph.getByTestId("scan-table")).toHaveText(tables.ar.door.none, { timeout: 20_000 });
    await ph.getByTestId("scan-give-table").click();
    await expect(ph.getByTestId("scan-result")).toContainText(tables.ar.door.table.replace("{n}", "7"));
    await sql("delete from event_tables where event_id = $1", [ev]); // the tests below run without tables
    await expectNoOverflow(ph, [360, 390]);
    // Closing lets the camera go and the page behind shows the new count
    await ph.getByTestId("scan-close").click();
    await expect(state(ph)).not.toHaveAttribute("open", "");
    expect(await ph.locator("[data-testid=door-scanner] video").evaluate((v: HTMLVideoElement) => v.srcObject)).toBeNull();
    await expect(ph.getByTestId("door-count")).toContainText("1 / 2");
  });

  test("only the two scanner pages may use the camera", async ({ request }) => {
    const policy = async (path: string) => (await request.get(path, { maxRedirects: 0 })).headers()["permissions-policy"];
    expect(await policy("/ar")).toContain("camera=()");
    expect(await policy(`/ar/app/events/${ev}`)).toContain("camera=()");
    expect(await policy(`/ar/app/events/${ev}/door`)).toContain("camera=(self)");
    expect(await policy(`/ar/admin/events/${ev}?tab=checkin`)).toContain("camera=(self)");
    expect(await policy("/ar/admin/events")).toContain("camera=()");
  });

  test("an admin who reached the check-in tab by in-app links gets the scanner open on that tab after one reload", async ({}, info) => {
    test.skip(!camera, "needs the camera browser of the first test");
    const page = await (await camera!.newContext({ baseURL: info.project.use.baseURL, viewport: info.project.use.viewport })).newPage();
    await page.goto("/ar/login");
    await page.locator('form:has(input[name="as"][value="admin"]) button').click();
    await expect(page).toHaveURL(/\/ar\/admin$/);
    await page.goto("/ar/admin/events");
    await page.locator(`a[href$="/admin/events/${ev}"]`).first().click(); // in-app: this document has camera=()
    await page.locator(`a[href$="/admin/events/${ev}?tab=checkin"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`/admin/events/${ev}\\?tab=checkin$`));
    await page.getByTestId("door-scan").click();
    // One reload with ?scan=1, then the address is tidied and the tab kept; the scanner is open and reads
    await expect(page).toHaveURL(new RegExp(`/admin/events/${ev}\\?tab=checkin$`), { timeout: 15_000 });
    await expect(page.getByTestId("door-scanner")).toHaveAttribute("open", "", { timeout: 15_000 });
    await expect(page.getByTestId("scan-result").or(page.getByTestId("scan-name"))).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(new RegExp(`/admin/events/${ev}\\?tab=checkin$`)); // scan=1 tidied away, the tab kept
    await page.context().close();
  });

  test("without a camera the scanner says so and leads to the search by name, which finds a member in either language", async ({ browser }) => {
    plain = await signInAs(browser, helperEmail); // the project's own browser: no camera to give
    await plain.goto(`/ar/app/events/${ev}/door`);
    await plain.getByTestId("door-scan").click();
    await expect(plain.getByTestId("scan-nocamera")).toHaveText(D.scanDenied, { timeout: 15_000 });
    await plain.getByTestId("scan-by-name").click();
    await expect(plain.getByTestId("door-search")).toBeFocused();
    const rows = plain.getByTestId("door-list").locator("li");
    await expect(rows).toHaveCount(2);
    await plain.getByTestId("door-search").fill("احمد"); // typed without the hamza
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(nameB);
    await plain.getByTestId("door-search").fill("ahmad scanner");
    await expect(rows).toHaveCount(1);
    await plain.getByTestId("door-search").fill("zzzz");
    await expect(plain.getByTestId("door-nomatch")).toHaveText(D.noMatch);
    // Found by name and checked in with the row's own button
    await plain.getByTestId("door-search").fill("أحمد");
    await rows.first().locator("button").click();
    await expect(plain.getByTestId("door-count")).toContainText("2 / 2");
    expect((await sql("select 1 from registrations where event_id = $1 and status = 'attended'", [ev])).length).toBe(2);
  });

  // Who may look a ticket up or confirm it is decided in SQL (at_door), covered by the integration tests of 0012
  test("a member who is not a door helper of the event does not get the door page", async ({ browser }, info) => {
    const email = e2eEmail("scan", info, "other");
    await createMember(email);
    const page = await signInAs(browser, email);
    const res = await page.goto(`/ar/app/events/${ev}/door`);
    expect(res?.status()).toBe(404);
    await page.context().close();
  });
});
