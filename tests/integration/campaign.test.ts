import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closePools } from "@/server/db";
import { sendBulk } from "@/server/notify/bulk";
import { handleMetaWebhook } from "@/server/notify/webhook";
import { enqueueCampaign, listCampaigns, sendCampaignTest } from "@/server/notify/campaign";
import { campaignBatch } from "@/server/notify/campaign-rules";
import { __setDriversForTest } from "@/server/notify/providers/select";
import type { SendOutcome, WhatsAppMessage } from "@/server/notify/providers/types";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// PLAN D79: phone-list WhatsApp campaigns. Rows without a member go out on the bulk WhatsApp lane with the image
// header and the first name, a double submit queues once, the test send goes inline, and listCampaigns counts them.
// Fake driver only.
const CREDS = { WHATSAPP_TOKEN: "fake-token", WHATSAPP_PHONE_NUMBER_ID: "100" };
const wa = vi.fn<(m: WhatsAppMessage) => Promise<SendOutcome>>(async () => ({ status: "sent", providerMessageId: `wamid.${randomUUID()}` }));
const NOON = new Date("2026-11-10T10:00:00Z");
const IMAGE = `https://mashbak.org/api/media/campaign/${randomUUID()}.jpg`;
const INPUT = { template: "boost_up_registration", lang: "ar", image: IMAGE, params: [{ kind: "name" as const }] };
const PHONES = ["+972531110001", "+972531110002", "+972531110003"];

let admin: string;
let started: Date;
beforeAll(async () => {
  started = await dbNow();
  admin = await makeMember({});
});
beforeEach(async () => {
  Object.assign(process.env, CREDS, { SEND_ALLOWLIST: PHONES.join(";") });
  wa.mockClear();
  __setDriversForTest({ whatsapp: { name: "meta", send: wa } });
  vi.spyOn(console, "log").mockImplementation(() => {});
  await service("update message_log set status = 'skipped' where status = 'pending'");
  await service("update message_log set sent_at = now() - interval '5 minutes' where provider = 'meta' and sent_at > now() - interval '60 seconds'");
  await service("delete from cron_leases where name = 'outbox-bulk-whatsapp'");
});
afterEach(() => {
  for (const k of [...Object.keys(CREDS), "SEND_ALLOWLIST"]) delete process.env[k];
  __setDriversForTest();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await service("delete from message_log where template = 'wa_campaign' and created_at >= $1", [started]);
  await cleanupSince(started);
  await closePools();
});

describe("enqueueCampaign", () => {
  it("queues non-member rows that the bulk lane sends with the image header and the first name", async () => {
    const id = randomUUID();
    const rows = [{ phone: PHONES[0], name: "حنين" }, { phone: PHONES[1], name: "علاء" }];
    expect(await enqueueCampaign(id, INPUT, rows, admin)).toEqual({ queued: 2, simulated: 0, duplicate: false });
    const out = await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 20_000, now: NOON });
    expect(out.sent).toBe(2);
    expect(wa).toHaveBeenCalledTimes(2);
    // Rows of one campaign share created_at, so the order between them is not fixed.
    expect(wa.mock.calls.map(([m]) => [m.to, m.name, m.lang, m.params, m.image]).sort()).toEqual([
      [PHONES[0], "boost_up_registration", "ar", ["حنين"], IMAGE],
      [PHONES[1], "boost_up_registration", "ar", ["علاء"], IMAGE],
    ]);
    const audit = await service<{ detail: { recipients: number; template: string } }>(
      "select detail from audit_log where action = 'campaign.send' and detail->>'batch' = $1", [campaignBatch(id)]);
    expect(audit.rows[0].detail).toMatchObject({ recipients: 2, template: "boost_up_registration" });
    const [summary] = (await listCampaigns(5)).filter((c) => c.batch === campaignBatch(id));
    expect(summary).toMatchObject({ template: "boost_up_registration", total: 2, sent: 2, pending: 0, failed: 0 });
  });

  it("a second submit of the same form queues nothing", async () => {
    const id = randomUUID();
    await enqueueCampaign(id, INPUT, [{ phone: PHONES[2], name: "بهاء" }], admin);
    expect(await enqueueCampaign(id, INPUT, [{ phone: PHONES[2], name: "بهاء" }], admin)).toEqual({ queued: 0, simulated: 0, duplicate: true });
    const n = (await service<{ n: number }>("select count(*)::int as n from message_log where batch = $1", [campaignBatch(id)])).rows[0].n;
    expect(n).toBe(1);
  });

  it("sends member rows through the outbox by the member's choice for the audience's category (PLAN D86)", async () => {
    const phones = ["+972531110011", "+972531110012", "+972531110013"];
    process.env.SEND_ALLOWLIST = phones.join(";");
    const newsOn = await makeMember({ phone: phones[0] });
    await service(`update profiles set notify_prefs = jsonb_build_object('news', jsonb_build_object('email', true, 'whatsapp', true, 'sms', false)) where id = $1`, [newsOn]);
    const defaults = await makeMember({ phone: phones[1] }); // news on WhatsApp is off by default; events is on
    const waOff = await makeMember({ phone: phones[2] });
    await service("update profiles set notify_whatsapp = false where id = $1", [waOff]);
    const rows = [{ phone: phones[0], name: "رنا", memberId: newsOn }, { phone: phones[1], name: "عمر", memberId: defaults }, { phone: phones[2], name: "سلمى", memberId: waOff }];

    // All members, a group or picked members go by "news": only the member who chose it gets the message
    await enqueueCampaign(randomUUID(), INPUT, rows, admin, "members", "news");
    expect((await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 20_000, now: NOON })).sent).toBe(1);
    expect(wa.mock.calls.map(([m]) => m.to)).toEqual([phones[0]]);
    const skipped = await service<{ recipient: string; error: string }>(
      "select recipient, error from message_log where template = 'wa_campaign' and member_id = any($1::uuid[]) and status = 'skipped' order by recipient", [[defaults, waOff]]);
    expect(skipped.rows.map((r) => r.error)).toEqual(["category off", "whatsapp off"]);

    // An event's people go by "events", on by default
    wa.mockClear();
    await service("update message_log set sent_at = now() - interval '5 minutes' where provider = 'meta' and sent_at > now() - interval '60 seconds'");
    await enqueueCampaign(randomUUID(), INPUT, rows, admin, "event:x:seats", "events");
    expect((await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 20_000, now: NOON })).sent).toBe(2);
    expect(wa.mock.calls.map(([m]) => m.to).sort()).toEqual([phones[0], phones[1]]);
  });

  it("skips pasted numbers that replied stop, and numbers of members who turned WhatsApp off (PLAN D87)", async () => {
    const phones = ["+972531110021", "+972531110022", "+972531110023"];
    process.env.SEND_ALLOWLIST = phones.join(";");
    await service("delete from wa_optouts where phone = any($1)", [phones]);
    const off = await makeMember({ phone: phones[1] });
    await service("update profiles set notify_whatsapp = false where id = $1", [off]);
    // A non-member writes «إيقاف»: the number is kept
    const wamid = `wamid.${randomUUID()}`;
    await handleMetaWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: {
      messages: [{ id: wamid, from: phones[0].slice(1), type: "text", text: { body: "إيقاف" }, timestamp: "1" }] } }] }] });
    expect((await service("select 1 from wa_optouts where phone = $1", [phones[0]])).rowCount).toBe(1);

    await enqueueCampaign(randomUUID(), INPUT, phones.map((phone) => ({ phone, name: "x" })), admin);
    expect((await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 20_000, now: NOON })).sent).toBe(1);
    expect(wa.mock.calls.map(([m]) => m.to)).toEqual([phones[2]]);
    await service("delete from wa_optouts where phone = any($1)", [phones]);
    await service("delete from wa_messages where wamid = $1", [wamid]);
  });

  it("without WhatsApp credentials rows are recorded as simulated and nothing is sent", async () => {
    delete process.env.WHATSAPP_TOKEN;
    const id = randomUUID();
    expect(await enqueueCampaign(id, INPUT, [{ phone: PHONES[0], name: "حنين" }], admin)).toEqual({ queued: 0, simulated: 1, duplicate: false });
    await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 5_000, now: NOON });
    expect(wa).not.toHaveBeenCalled();
  });
});

describe("sendCampaignTest", () => {
  it("sends one message now, once per nonce", async () => {
    const nonce = randomUUID();
    expect(await sendCampaignTest(nonce, INPUT, { phone: PHONES[0], name: "مصطفى" }, admin)).toBe("sent");
    expect(wa).toHaveBeenCalledTimes(1);
    expect(wa.mock.calls[0][0]).toMatchObject({ to: PHONES[0], params: ["مصطفى"], image: IMAGE });
    expect(await sendCampaignTest(nonce, INPUT, { phone: PHONES[0], name: "مصطفى" }, admin)).toBe("duplicate");
    expect(wa).toHaveBeenCalledTimes(1);
  });
});
