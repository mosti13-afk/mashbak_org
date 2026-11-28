import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { closePools } from "@/server/db";
import { listThreads, markRead, sendReply, threadItems, unreadCount } from "@/server/notify/inbox";
import { __setDriversForTest } from "@/server/notify/providers/select";
import { handleMetaWebhook } from "@/server/notify/webhook";
import { as, expectDenied, makeMember, service } from "./helpers";

// PLAN D83: the webhook keeps every incoming WhatsApp message and reaction; the admin sees one conversation per number
// (with the template messages the site sent), replies with free text within 24 hours, and the reply's delivery status
// follows. Only admins read wa_messages; the app role writes nothing.
afterAll(closePools);
afterEach(() => __setDriversForTest());
const num = () => `9725${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
const envelope = (value: Record<string, unknown>) =>
  ({ object: "whatsapp_business_account", entry: [{ id: "WABA", changes: [{ field: "messages", value: { messaging_product: "whatsapp", ...value } }] }] });
const now = () => String(Math.floor(Date.now() / 1000));

describe("WhatsApp inbox", () => {
  it("keeps messages and reactions once, with the sender's name and the member it belongs to", async () => {
    const from = num();
    const member = await makeMember({ phone: `+${from}`, name: "Rana Haddad" });
    const id = `wamid.in-${randomUUID()}`;
    const payload = envelope({
      contacts: [{ wa_id: from, profile: { name: "Rana" } }],
      messages: [
        { from, id, timestamp: now(), type: "text", text: { body: "مرحبًا، أريد التسجيل" } },
        { from, id: `wamid.re-${randomUUID()}`, timestamp: now(), type: "reaction", reaction: { emoji: "👍", message_id: "wamid.out" } },
      ],
    });
    expect((await handleMetaWebhook(payload)).inbox).toBe(2);
    expect((await handleMetaWebhook(payload)).inbox).toBe(0); // a replay keeps nothing twice
    const rows = (await service<{ kind: string; body: string; contact_name: string; member_id: string }>(
      "select kind, body, contact_name, member_id from wa_messages where phone = $1 order by kind desc", [`+${from}`])).rows;
    expect(rows).toEqual([
      { kind: "text", body: "مرحبًا، أريد التسجيل", contact_name: "Rana", member_id: member },
      { kind: "reaction", body: "👍", contact_name: "Rana", member_id: member },
    ]);
    const thread = (await listThreads()).find((t) => t.phone === `+${from}`)!;
    expect(thread).toMatchObject({ name: "Rana", memberId: member, unread: 1 }); // reactions are not counted as unread
    expect(await unreadCount()).toBeGreaterThanOrEqual(1);
    await markRead(`+${from}`);
    expect((await listThreads()).find((t) => t.phone === `+${from}`)!.unread).toBe(0);
  });

  it("shows the template messages the site sent, and sends a reply within 24 hours with its delivery status", async () => {
    const from = num();
    const phone = `+${from}`;
    const admin = await makeMember({ role: "admin" });
    await service("insert into message_log (channel, provider, template, recipient, status, body) values ('whatsapp', 'meta', 'wa_campaign', $1, 'sent', 'x')", [phone]);
    await service("update message_log set created_at = now() - interval '1 hour' where recipient = $1", [phone]); // sent before the reply came
    await handleMetaWebhook(envelope({ messages: [{ from, id: `wamid.in-${randomUUID()}`, timestamp: now(), type: "text", text: { body: "Hi" } }] }));
    const sendText = vi.fn(async () => ({ status: "sent" as const, providerMessageId: "wamid.reply-1" + randomUUID() }));
    __setDriversForTest({ whatsapp: { name: "meta", send: vi.fn(), sendText } });
    expect(await sendReply(admin, phone, "أهلًا، سجّلناك")).toBe("sent");
    expect(sendText).toHaveBeenCalledWith({ to: phone, text: "أهلًا، سجّلناك", timeoutMs: 10_000 });
    const items = await threadItems(phone);
    expect(items.map((i) => [i.direction, i.kind])).toEqual([["out", "template"], ["in", "text"], ["out", "text"]]);
    const wamid = (await service<{ wamid: string }>("select wamid from wa_messages where phone = $1 and direction = 'out'", [phone])).rows[0].wamid;
    await handleMetaWebhook(envelope({ statuses: [{ id: wamid, status: "read", timestamp: now(), recipient_id: from }] }));
    await handleMetaWebhook(envelope({ statuses: [{ id: wamid, status: "delivered", timestamp: now(), recipient_id: from }] }));
    expect((await threadItems(phone)).at(-1)?.status).toBe("read"); // never backwards
    expect((await service("select 1 from audit_log where action = 'whatsapp.reply' and actor = $1", [admin])).rowCount).toBe(1);
  });

  it("refuses free text after 24 hours, and saves without sending when WhatsApp is simulated", async () => {
    const admin = await makeMember({ role: "admin" });
    const old = `+${num()}`;
    await service("insert into wa_messages (wamid, phone, direction, kind, body, created_at) values ($1, $2, 'in', 'text', 'x', now() - interval '25 hours')", [`wamid.${randomUUID()}`, old]);
    const sendText = vi.fn();
    __setDriversForTest({ whatsapp: { name: "meta", send: vi.fn(), sendText } });
    expect(await sendReply(admin, old, "late")).toBe("window");
    expect(sendText).not.toHaveBeenCalled();
    __setDriversForTest();
    const fresh = `+${num()}`;
    await service("insert into wa_messages (wamid, phone, direction, kind, body) values ($1, $2, 'in', 'text', 'x')", [`wamid.${randomUUID()}`, fresh]);
    expect(await sendReply(admin, fresh, "hello")).toBe("simulated");
    expect((await service<{ status: string }>("select status from wa_messages where phone = $1 and direction = 'out'", [fresh])).rows[0].status).toBe("simulated");
  });

  it("only admins read the conversations; the app role writes nothing", async () => {
    const [admin, member] = [await makeMember({ role: "admin" }), await makeMember()];
    const phone = `+${num()}`;
    await service("insert into wa_messages (wamid, phone, direction, kind, body) values ($1, $2, 'in', 'text', 'private')", [`wamid.${randomUUID()}`, phone]);
    expect((await as(admin, "select body from wa_messages where phone = $1", [phone])).rows).toEqual([{ body: "private" }]);
    expect((await as(member, "select body from wa_messages where phone = $1", [phone])).rowCount).toBe(0);
    await expectDenied(as(admin, "insert into wa_messages (phone, direction, kind) values ($1, 'out', 'text')", [phone]));
    await expectDenied(as(admin, "update wa_messages set body = 'x' where phone = $1", [phone]));
  });
});
