import { expect, test, type Page } from "@playwright/test";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// e2e flow 5, CL-10 chat part, M5, Q26 A (docs/plans/M3.md task A2.5): a chat request, acceptance in Activity, the WhatsApp
// button only while the other member shares the phone, then the 7-day cooldown after a decline (decision 3).

const t = { requestChat: "طلب تشبيك 20 دقيقة", sendChat: "إرسال", accept: "موافقة", decline: "اعتذار" };
const B_PHONE = "+972501112233";

async function sendChatRequest(page: Page, to: string, message: string) {
  await page.goto(`/ar/app/members/${to}`);
  await page.locator("button:visible", { hasText: t.requestChat }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.locator('textarea[name="message"]').fill(message);
  await dialog.locator('button[type="submit"]').click();
}

test.describe.serial("connections: chat request, WhatsApp after acceptance, cooldown (e2e 5, CL-10, M5)", () => {
  let a: string, b: string, c: string, aEmail: string, bEmail: string, cEmail: string;
  let pa: Page, pb: Page, pc: Page;

  test.beforeAll(async ({}, info) => {
    aEmail = e2eEmail("chats", info, "a");
    bEmail = e2eEmail("chats", info, "b");
    cEmail = e2eEmail("chats", info, "c");
    a = await createMember(aEmail, { full_name_ar: `طالب ${info.project.name}`, open_to_chats: true });
    b = await createMember(bEmail, { full_name_ar: `مستجيب ${info.project.name}`, open_to_chats: true, phone: B_PHONE, show_phone_to_connections: true });
    c = await createMember(cEmail, { full_name_ar: `معتذر ${info.project.name}`, open_to_chats: true, phone: "+972501114455" });
  });

  test.afterAll(async () => {
    for (const p of [pa, pb, pc]) await p?.context().close();
  });

  test("A asks B for a chat, B accepts in Activity, A gets WhatsApp with B's number", async ({ browser }) => {
    pa = await signInAs(browser, aEmail);
    pb = await signInAs(browser, bEmail);

    await sendChatRequest(pa, b, "مرحبا، أود الحديث عن تجربتك في الفريق.");
    await expect(pa).toHaveURL(new RegExp(`/ar/app/members/${b}\\?sent=1$`));

    await pb.goto("/ar/app/activity");
    const row = pb.getByTestId("activity-chat").filter({ hasText: "أود الحديث عن تجربتك" });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: t.accept }).click();
    // D101 lands on /activity?accepted=<id>. The old /activity$ only passed while the address still showed the page
    // before the redirect (a race the D116 loading outline exposed), so it checked a moment, not the result.
    await expect(pb).toHaveURL(/\/ar\/app\/activity\?accepted=[0-9a-f-]+$/);
    // D101: the yes is followed by what comes next (the box with the WhatsApp message), not by an unchanged list
    await expect(pb.getByTestId("accepted-next")).toBeVisible();
    await expect.poll(async () => (await sql("select 1 from notifications where member_id = $1 and kind = 'connection_accepted'", [a])).length).toBeGreaterThan(0);

    for (const path of ["/ar/app/connections", "/ar/app/activity?tab=sent"]) {
      await pa.goto(path);
      const wa = pa.getByTestId("wa-link").first();
      await expect(wa).toBeVisible();
      expect(await wa.getAttribute("href")).toMatch(new RegExp(`^https://wa\\.me/${B_PHONE.replace("+", "")}\\?text=`));
      // The message says who is writing and thanks for the acceptance (PLAN D76): A asked, B accepted
      const text = decodeURIComponent((await wa.getAttribute("href"))!.split("?text=")[1]);
      expect(text).toContain("تواصلنا عبر مشبك، وشكرًا على قبول طلب التشبيك. متى يناسبك أن نتحدث؟");
      expect(text).toMatch(/^مرحبًا \S+، معك /);
    }
  });

  test("B stops sharing the phone and A's WhatsApp button disappears (Q26)", async () => {
    await sql("update profiles set show_phone_to_connections = false where id = $1", [b]);
    await pa.goto("/ar/app/connections");
    await expect(pa.getByTestId("network-accepted")).toBeVisible();
    await expect(pa.getByTestId("wa-link")).toHaveCount(0);
    await pa.goto("/ar/app/activity?tab=sent");
    await expect(pa.getByTestId("wa-link")).toHaveCount(0);
  });

  test("a declined request shows the cooldown date and a second request returns ?error=cooldown", async ({ browser }) => {
    pc = await signInAs(browser, cEmail);
    await sendChatRequest(pa, c, "مرحبا، هل لديك وقت لدردشة قصيرة؟");
    await expect(pa).toHaveURL(/\?sent=1$/);

    await pc.goto("/ar/app/activity");
    await pc.getByTestId("activity-chat").filter({ hasText: "هل لديك وقت" }).getByRole("button", { name: t.decline }).click();
    await expect(pc).toHaveURL(/\/ar\/app\/activity$/);
    // The URL was already /activity before the click: wait for the decline itself before A looks.
    await expect.poll(async () => (await sql("select 1 from connections where requester_id = $1 and recipient_id = $2 and status = 'declined'", [a, c])).length).toBe(1);

    await pa.goto("/ar/app/activity?tab=sent");
    const declined = pa.getByTestId("activity-chat").filter({ hasText: "هل لديك وقت" });
    await expect(declined.getByTestId("cooldown")).toBeVisible();

    // Forced POST: C's page hides the form during the cooldown, so open a fresh member's form and re-point its hidden `to`
    // field at C. The database function decides.
    const d = await createMember(e2eEmail("chats", test.info(), "d"), { open_to_chats: true });
    await pa.goto(`/ar/app/members/${d}`);
    await pa.locator("button:visible", { hasText: t.requestChat }).first().click();
    const dialog = pa.locator("dialog[open]");
    await dialog.locator('input[name="to"]').evaluate((el, id) => ((el as HTMLInputElement).value = id), c);
    await dialog.locator('textarea[name="message"]').fill("محاولة ثانية خلال فترة الانتظار");
    await dialog.locator('button[type="submit"]').click();
    await expect(pa).toHaveURL(new RegExp(`/ar/app/members/${c}\\?error=cooldown$`));
    const open = await sql("select 1 from connections where requester_id = $1 and recipient_id = $2 and status = 'pending'", [a, c]);
    expect(open).toHaveLength(0);
  });
});
