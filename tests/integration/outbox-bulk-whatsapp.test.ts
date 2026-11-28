import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closePools } from "@/server/db";
import { cleanupM5, inWhatsAppNight, sendBulk } from "@/server/notify/bulk";
import { retryDue } from "@/server/notify/outbox";
import { __setDriversForTest } from "@/server/notify/providers/select";
import type { SendOutcome, WhatsAppMessage } from "@/server/notify/providers/types";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// WhatsApp bulk lane (docs/plans/M5.md decision 7): at most perMinute real Meta sends a minute minus the Meta sends of
// the last 60 s, held between 22:00 and 08:00 Asia/Jerusalem (transactional rows still go), one lane at a time
// (lease outbox-bulk-whatsapp with a holder token). Fake driver only.
const CREDS = { WHATSAPP_TOKEN: "fake-token", WHATSAPP_PHONE_NUMBER_ID: "100" };
const wa = vi.fn<(m: WhatsAppMessage) => Promise<SendOutcome>>(async () => ({ status: "sent", providerMessageId: `wamid.${randomUUID()}` }));
const NOON = new Date("2026-11-10T10:00:00Z"); // 12:00 in Jerusalem (UTC+2 in November)
const NIGHT = new Date("2026-11-10T21:00:00Z"); // 23:00 in Jerusalem
const PAYLOAD = JSON.stringify({ name: "mashbak_broadcast", lang: "ar", params: ["a", "b"] });

let member: string;
let phone: string;

async function bulkRows(count: number, batchStatus: "pending" | "sent" = "pending", sentAgoSec = 0) {
  const batch = `broadcast:${randomUUID()}`;
  for (let i = 0; i < count; i++) {
    await service(
      `insert into message_log (channel, provider, template, recipient, member_id, status, body, locale, batch, payload, created_at, sent_at,
                                provider_message_id)
       values ('whatsapp', 'meta', 'broadcast', $1, $2, $3, 'Mashbak: x', 'ar', $4, $5::jsonb, now() - make_interval(secs => $6),
               case when $3 = 'sent' then now() - make_interval(secs => $7) end, case when $3 = 'sent' then $8 end)`,
      [phone, member, batchStatus, batch, PAYLOAD, 600 - i, sentAgoSec, `wamid.seed-${randomUUID()}`],
    );
  }
  return batch;
}
const countOf = async (batch: string, status: string) =>
  (await service<{ n: number }>("select count(*)::int as n from message_log where batch = $1 and status = $2", [batch, status])).rows[0].n;

let started: Date;
beforeAll(async () => {
  started = await dbNow();
  phone = "+972530000" + String(Date.now() % 1000).padStart(3, "0");
  member = await makeMember({ phone });
  await service(`update profiles set notify_prefs = '{"news":{"whatsapp":true}}'::jsonb where id = $1`, [member]);
});
beforeEach(async () => {
  Object.assign(process.env, CREDS, { SEND_ALLOWLIST: phone });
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
  await service("delete from message_log where member_id = $1", [member]);
  await cleanupSince(started);
  await closePools();
});

describe("sendBulk({ channel: 'whatsapp' })", () => {
  it("80 broadcast rows with perMinute 60: 60 sent, oldest first, the rest wait", async () => {
    const batch = await bulkRows(80);
    expect(await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 30_000, now: NOON })).toEqual({ sent: 60, failed: 0, throttled: false, held: false });
    expect(await countOf(batch, "sent")).toBe(60);
    expect(await countOf(batch, "pending")).toBe(20);
    expect(wa).toHaveBeenCalledTimes(60);
  });

  it("with 20 Meta sends in the last minute only 40 go out", async () => {
    await bulkRows(20, "sent", 10);
    const batch = await bulkRows(80);
    expect((await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 30_000, now: NOON })).sent).toBe(40);
    expect(await countOf(batch, "sent")).toBe(40);
  });

  it("at 23:00 Jerusalem nothing is sent and held is true; transactional rows still go", async () => {
    const batch = await bulkRows(5);
    expect(await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 30_000, now: NIGHT })).toEqual({ sent: 0, failed: 0, throttled: false, held: true });
    expect(await countOf(batch, "pending")).toBe(5);
    const tx = (
      await service<{ id: string }>(
        `insert into message_log (channel, provider, template, recipient, member_id, status, body, locale, payload)
         values ('whatsapp', 'meta', 'broadcast', $1, $2, 'pending', 'x', 'ar', $3::jsonb) returning id`,
        [phone, member, PAYLOAD],
      )
    ).rows[0].id;
    await retryDue(25);
    expect((await service<{ status: string }>("select status from message_log where id = $1", [tx])).rows[0].status).toBe("sent");
    expect(inWhatsAppNight(new Date("2026-11-10T05:59:00Z"))).toBe(true); // 07:59
    expect(inWhatsAppNight(new Date("2026-11-10T06:00:00Z"))).toBe(false); // 08:00
    expect(inWhatsAppNight(new Date("2026-11-10T19:59:00Z"))).toBe(false); // 21:59
    expect(inWhatsAppNight(new Date("2026-07-10T19:00:00Z"))).toBe(true); // 22:00 in summer (UTC+3)
  });

  it("two concurrent lanes never exceed the budget", async () => {
    const batch = await bulkRows(80);
    const [a, b] = await Promise.all([
      sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 30_000, now: NOON }),
      sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 30_000, now: NOON }),
    ]);
    expect(a.sent + b.sent).toBe(60);
    expect(await countOf(batch, "sent")).toBe(60);
    expect(wa).toHaveBeenCalledTimes(60);
  });

  it("stops at the first throttle without counting the attempt; email bulk rows are not touched", async () => {
    const batch = await bulkRows(5);
    wa.mockResolvedValueOnce({ status: "sent", providerMessageId: `wamid.${randomUUID()}` }).mockResolvedValueOnce({ status: "throttled", error: "meta 130429: x" });
    expect(await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 30_000, now: NOON })).toEqual({ sent: 1, failed: 0, throttled: true, held: false });
    expect(await countOf(batch, "pending")).toBe(4);
    expect((await service<{ n: number }>("select max(attempts)::int as n from message_log where batch = $1 and status = 'pending'", [batch])).rows[0].n).toBe(0);
  });

  it("a bulk row whose member turned WhatsApp news off is skipped and does not use the budget", async () => {
    const batch = await bulkRows(3);
    await service(`update profiles set notify_prefs = '{"news":{"whatsapp":false}}'::jsonb where id = $1`, [member]);
    try {
      expect((await sendBulk({ channel: "whatsapp", perMinute: 60, budgetMs: 30_000, now: NOON })).sent).toBe(0);
      expect(await countOf(batch, "skipped")).toBe(3);
      expect(wa).not.toHaveBeenCalled();
    } finally {
      await service(`update profiles set notify_prefs = '{"news":{"whatsapp":true}}'::jsonb where id = $1`, [member]);
    }
  });
});

describe("cleanupM5", () => {
  it("deletes verifications a day after expiry and webhook events after 30 days", async () => {
    const m = await makeMember();
    await service(
      `insert into phone_verifications (member_id, phone, channel, provider, code_hash, nonce, expires_at, closed_at)
       values ($1, '+972500000001', 'sms', 'simulated', 'x', $2, now() - interval '25 hours', now()),
              ($1, '+972500000001', 'sms', 'simulated', 'x', $3, now() - interval '1 hour', now())`,
      [m, randomUUID(), randomUUID()],
    );
    const old = `wamid.old-${randomUUID()}:read`;
    const recent = `wamid.new-${randomUUID()}:read`;
    await service("insert into webhook_events (id, received_at) values ($1, now() - interval '31 days'), ($2, now() - interval '29 days')", [old, recent]);
    const r = await cleanupM5();
    expect(r.verifications).toBeGreaterThanOrEqual(1);
    expect(r.webhookEvents).toBeGreaterThanOrEqual(1);
    expect((await service("select 1 from phone_verifications where member_id = $1", [m])).rowCount).toBe(1);
    expect((await service("select id from webhook_events where id = any($1)", [[old, recent]])).rows).toEqual([{ id: recent }]);
    await service("delete from webhook_events where id = $1", [recent]);
  });

  // Security review 11 Nov: rate_limits (keys carry emails and IP addresses) and login_codes (with the IP) were never
  // deleted. Rate-limit windows are at most 30 days (the admin test-send nonce), so rows are kept 31 days.
  it("deletes rate-limit windows older than 31 days and login codes a day after they expired", async () => {
    const tag = randomUUID();
    await service(
      `insert into rate_limits (key, window_start, count) values
         ($1, now() - interval '32 days', 1), ($2, now() - interval '20 days', 1), ($3, now() - interval '1 hour', 1)`,
      [`cleanup:old:${tag}`, `cleanup:mid:${tag}`, `cleanup:new:${tag}`],
    );
    const e = `cleanup-${tag}@mashbak.test`;
    await service(
      `insert into login_codes (email, code_hash, expires_at, ip, created_at) values
         ($1, 'old', now() - interval '25 hours', '203.0.113.9', now() - interval '26 hours'),
         ($1, 'new', now() - interval '1 hour', '203.0.113.9', now() - interval '2 hours')`,
      [e],
    );
    const r = await cleanupM5();
    expect(r.rateLimits).toBeGreaterThanOrEqual(1);
    expect(r.loginCodes).toBeGreaterThanOrEqual(1);
    expect((await service<{ key: string }>("select key from rate_limits where key like $1 order by key", [`cleanup:%:${tag}`])).rows.map((x) => x.key))
      .toEqual([`cleanup:mid:${tag}`, `cleanup:new:${tag}`]);
    expect((await service<{ code_hash: string }>("select code_hash from login_codes where email = $1", [e])).rows).toEqual([{ code_hash: "new" }]);
  });

  it("closes AI reservations open longer than AI_STALE_MIN as failed at their reserved amount", async () => {
    const m = await makeMember();
    const stale = randomUUID();
    const fresh = randomUUID();
    await service(
      `insert into ai_calls (id, member_id, kind, day, month, reserved_usd, created_at)
       values ($1, $3, 'chat', current_date, date_trunc('month', current_date), 0.06, now() - interval '20 minutes'),
              ($2, $3, 'chat', current_date, date_trunc('month', current_date), 0.06, now() - interval '1 minute')`,
      [stale, fresh, m],
    );
    const r = await cleanupM5();
    expect(r.staleAi).toBeGreaterThanOrEqual(1);
    const rows = (await service<{ id: string; status: string; cost_usd: string | null; error: string | null }>(
      "select id, status, cost_usd::text, error from ai_calls where id = any($1)", [[stale, fresh]],
    )).rows;
    expect(rows.find((x) => x.id === stale)).toMatchObject({ status: "failed", cost_usd: "0.0600", error: "stale" });
    expect(rows.find((x) => x.id === fresh)).toMatchObject({ status: "reserved", cost_usd: null });
  });
});
