import { expect, test, type Browser, type Page } from "@playwright/test";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// e2e flow 6, CL-11, M7, Q24 A (docs/specs/09-testing-qa.md; docs/plans/M3.md task A2.5): capacity, waitlist and promotion,
// the cancellation deadline, the QR ticket and the admin check-in it links to, and the online link only after registering.
// Two members per project (decision 15); events are created per project so the three projects never collide.

const HOUR = 3_600_000;
const t = { register: "حجز مقعدي", waitlist: "قائمة الانتظار", cancel: "إلغاء التسجيل", registered: "مقعدك محجوز", waitlisted: "أنت في قائمة الانتظار", checkin: "تسجيل الحضور" };

async function createEvent(title: string, o: { startsInHours: number; capacity: number; online?: boolean }): Promise<string> {
  const starts = new Date(Date.now() + o.startsInHours * HOUR);
  const [{ id }] = await sql<{ id: string }>(
    `insert into events (title, description, location, is_online, online_url, starts_at, ends_at, capacity, status, members_only, waitlist_enabled, cancellation_deadline_hours)
     values ($1, $2, $3, $4, $5, $6, $7, $8, 'published', true, true, 12) returning id`,
    [
      { ar: title, en: title, he: title }, { ar: "فعالية اختبار", en: "Test event", he: "אירוע בדיקה" }, { ar: "حيفا", en: "Haifa", he: "חיפה" },
      !!o.online, o.online ? "https://meet.example.org/e2e-room" : null, starts.toISOString(), new Date(starts.getTime() + 2 * HOUR).toISOString(), o.capacity,
    ],
  );
  return id;
}

/** The action bar renders twice (inline from lg, fixed bar below lg): act on the visible one. */
const visible = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`).first();
const button = (page: Page, name: string) => page.locator("button:visible", { hasText: name }).first();

async function signInAdmin(browser: Browser): Promise<Page> {
  const use = test.info().project.use;
  const ctx = await browser.newContext({ baseURL: use.baseURL, viewport: use.viewport, userAgent: use.userAgent, deviceScaleFactor: use.deviceScaleFactor, isMobile: use.isMobile, hasTouch: use.hasTouch });
  const page = await ctx.newPage();
  await page.goto("/ar/login");
  await page.locator('form:has(input[name="as"][value="admin"]) button').click();
  await page.waitForURL(/\/ar\/admin(?:[/?#]|$)/);
  return page;
}

test.describe.serial("events: capacity, waitlist, deadline, ticket and check-in (e2e 6, CL-11, M7)", () => {
  let a: string, b: string, aEmail: string, bEmail: string, soon: string, later: string;
  let pa: Page, pb: Page;

  test.beforeAll(async ({}, info) => {
    aEmail = e2eEmail("events", info, "a");
    bEmail = e2eEmail("events", info, "b");
    a = await createMember(aEmail, { full_name_ar: `عضو أ ${info.project.name}` });
    b = await createMember(bEmail, { full_name_ar: `عضو ب ${info.project.name}` });
    later = await createEvent(`E2E لقاء بعد 3 أيام ${info.project.name}`, { startsInHours: 72, capacity: 1, online: true });
    soon = await createEvent(`E2E لقاء بعد 6 ساعات ${info.project.name}`, { startsInHours: 6, capacity: 10 });
  });

  test.afterAll(async () => {
    await pa?.context().close();
    await pb?.context().close();
  });

  test("A registers and gets a QR ticket; B joins the waitlist; A cancels and B is promoted", async ({ browser }) => {
    pa = await signInAs(browser, aEmail);
    pb = await signInAs(browser, bEmail);

    await pa.goto(`/ar/app/events/${later}`);
    await expect(pa.getByTestId("online-link")).toHaveCount(0);
    await expect(pa.getByTestId("photo-note")).toHaveCount(0); // online: nothing to photograph (D130)
    await button(pa, t.register).click();
    await expect(pa).toHaveURL(new RegExp(`/ar/app/events/${later}\\?reg=registered$`));
    await expect(pa.getByTestId("reg-notice")).toBeVisible();
    await expect(pa.getByTestId("ticket-qr")).toBeVisible();
    expect(await pa.getByTestId("ticket-qr").getAttribute("src")).toMatch(/^data:image\/png;base64,/);
    const code = (await sql<{ checkin_code: string }>("select checkin_code from registrations where event_id = $1 and member_id = $2", [later, a]))[0].checkin_code;
    await expect(pa.getByTestId("ticket-code")).toHaveText(code.match(/.{4}/g)!.join(" "));
    await expect(pa.getByTestId("ticket-code")).toHaveAttribute("dir", "ltr");
    // decision 5: the online link only for registered (or attended) members
    await expect(pa.getByTestId("online-link")).toHaveAttribute("href", "https://meet.example.org/e2e-room");

    await pb.goto(`/ar/app/events/${later}`);
    await expect(pb.getByTestId("online-link")).toHaveCount(0);
    await button(pb, t.waitlist).click();
    await expect(pb).toHaveURL(/\?reg=waitlist$/);
    await expect(visible(pb, "reg-status")).toHaveText(t.waitlisted);
    await expect(pb.getByTestId("ticket")).toHaveCount(0);
    await expect(pb.getByTestId("online-link")).toHaveCount(0);

    await pa.goto(`/ar/app/events/${later}`);
    await button(pa, t.cancel).click();
    // A held seat asks first (review 16 Nov 2026, CON-05)
    await pa.locator("dialog[open]").getByRole("button", { name: t.cancel }).click();
    await expect(pa).toHaveURL(/\?reg=cancelled$/);
    await expect(pa.getByTestId("ticket")).toHaveCount(0);

    await pb.goto(`/ar/app/events/${later}`);
    await expect(visible(pb, "reg-status")).toHaveText(t.registered);
    await expect(pb.getByTestId("ticket-qr")).toBeVisible();
    await expect.poll(async () => (await sql("select 1 from notifications where member_id = $1 and kind = 'event_promoted'", [b])).length).toBeGreaterThan(0);
    await expect.poll(async () => (await sql("select 1 from message_log where member_id = $1 and template = 'event_promoted' and channel = 'email'", [b])).length).toBeGreaterThan(0);
  });

  test("inside the cancellation deadline the button is disabled and a forced cancel is refused", async () => {
    await pa.goto(`/ar/app/events/${soon}`);
    // D130: an in-person event says before the tap that photos may be used, with the way to the policy's section
    await expect(visible(pa, "photo-note").locator('a[href="/ar/policy#photos"]')).toBeVisible();
    await button(pa, t.register).click();
    await expect(pa).toHaveURL(/\?reg=registered$/);
    await expect(visible(pa, "photo-note")).toBeVisible();
    const cancel = pa.locator("button:visible", { hasText: t.cancel }).first();
    await expect(cancel).toBeDisabled();
    await expect(visible(pa, "reg-hint")).toContainText("12");
    // Forced POST: re-enable the button in the page and submit the real form; the database function refuses it.
    await cancel.evaluate((el) => el.removeAttribute("disabled"));
    await cancel.click();
    await expect(pa).toHaveURL(/\?reg=deadline$/);
    await expect(pa.getByTestId("reg-notice")).toBeVisible();
    const [{ status }] = await sql<{ status: string }>("select status from registrations where event_id = $1 and member_id = $2", [soon, a]);
    expect(status).toBe("registered");
  });

  test("the QR link opens the admin check-in with the member's name; a second check-in says already (decision 6)", async ({ browser }) => {
    const [{ checkin_code: code }] = await sql<{ checkin_code: string }>("select checkin_code from registrations where event_id = $1 and member_id = $2", [later, b]);
    const admin = await signInAdmin(browser);
    const link = `/ar/admin/events/${later}?tab=checkin&code=${code}`;
    await admin.goto(link);
    const preview = admin.getByTestId("checkin-preview");
    await expect(preview).toContainText(`عضو ب ${test.info().project.name}`);
    await preview.getByRole("button", { name: t.checkin }).click();
    await expect(admin).toHaveURL(/result=ok/);
    await admin.goto(link);
    await admin.getByTestId("checkin-preview").getByRole("button", { name: t.checkin }).click();
    await expect(admin).toHaveURL(/result=dup/);
    await expect(admin.getByText("الحضور مسجَّل مسبقًا")).toBeVisible(); // no gender assumed (site review, 13 Nov 2026)
    await admin.context().close();

    // The member's ticket now says attended, and the past-style mark replaces the cancel button.
    await pb.goto(`/ar/app/events/${later}`);
    await expect(visible(pb, "reg-status")).toHaveText("حضرت");
  });
});
