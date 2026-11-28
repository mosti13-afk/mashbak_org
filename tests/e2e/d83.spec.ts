import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import admin from "../../src/i18n/messages/admin.json";
import { clearRateLimits, sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// PLAN D83: the WhatsApp inbox in Admin > Notifications. Replies and reactions kept from the webhook appear as one
// conversation per number; the admin answers with free text within 24 hours (simulated in tests: saved, not sent);
// after 24 hours the box is closed with a note.
const I = admin.ar.notifications.inbox;

test.beforeEach(clearRateLimits);

test("an admin reads a conversation, answers it, and sees the 24-hour rule on an old one", async ({ browser }, info) => {
  const tag = `${Date.now() % 1_000_000}${info.project.name.slice(0, 1)}`;
  const me = e2eEmail("d83", info, tag);
  await createMember(me, { role: "admin" });
  const fresh = `+9725${String(Date.now()).slice(-8)}`;
  const old = `+9724${String(Date.now()).slice(-8)}`;
  await sql(`insert into wa_messages (wamid, phone, direction, kind, body, contact_name, created_at) values
             ($1, $2, 'in', 'text', $3, $4, now() - interval '1 minute'), ($5, $2, 'in', 'reaction', '👍', $4, now())`,
    [`wamid.${randomUUID()}`, fresh, `مرحبًا، أريد التسجيل ${tag}`, `Rana ${tag}`, `wamid.${randomUUID()}`]);
  await sql("insert into wa_messages (wamid, phone, direction, kind, body, contact_name, created_at) values ($1, $2, 'in', 'text', 'old', $3, now() - interval '2 days')",
    [`wamid.${randomUUID()}`, old, `Old ${tag}`]);
  try {
    const page = await signInAs(browser, me);
    await page.goto("/ar/admin/notifications?tab=inbox");
    const threads = page.getByTestId("inbox-threads");
    const row = threads.getByTestId("inbox-thread").filter({ hasText: `Rana ${tag}` });
    await expect(row).toContainText(I.reacted.replace("{emoji}", "👍")); // the latest message is the reaction
    await row.click();
    const conv = page.getByTestId("inbox-conversation");
    await expect(conv.getByTestId("inbox-in").first()).toContainText(`مرحبًا، أريد التسجيل ${tag}`);
    await expect(conv).toContainText(fresh);
    await conv.getByTestId("inbox-text").fill(`أهلًا، سجّلناك ${tag}`);
    await conv.getByTestId("inbox-send").click();
    await expect(conv.getByRole("alert").or(conv.getByText(I.simulated))).toBeVisible();
    await expect(conv.getByTestId("inbox-out").last()).toContainText(`أهلًا، سجّلناك ${tag}`);
    const [saved] = await sql<{ status: string }>("select status from wa_messages where phone = $1 and direction = 'out'", [fresh]);
    expect(saved.status).toBe("simulated");
    await expectNoOverflow(page, [390, 1440]);

    await page.goto(`/ar/admin/notifications?tab=inbox&phone=${encodeURIComponent(old)}`);
    await expect(page.getByTestId("inbox-window")).toHaveText(I.window);
    await expect(page.getByTestId("inbox-reply")).toHaveCount(0);
    await page.context().close();
  } finally {
    await sql("delete from wa_messages where phone in ($1, $2)", [fresh, old]);
  }
});
