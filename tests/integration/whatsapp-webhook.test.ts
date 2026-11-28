import { createHmac, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/webhooks/whatsapp/route";
import { proxy } from "@/proxy";
import { closePools } from "@/server/db";
import { handleMetaWebhook } from "@/server/notify/webhook";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// docs/plans/M5.md decision 8: subscription check, signed delivery statuses (never backwards), replay no-op, STOP
// opt-out with one audit row, 401 / 404 / 413, and the staging gate exemption.
const SECRET = "integration-app-secret";
const VERIFY = "integration-verify-token";
const URL_ = "http://localhost:3000/api/webhooks/whatsapp";
const sign = (raw: string, s = SECRET) => `sha256=${createHmac("sha256", s).update(raw, "utf8").digest("hex")}`;
const post = (raw: string, sig: string | null = sign(raw)) =>
  POST(new Request(URL_, { method: "POST", body: raw, headers: { "content-type": "application/json", ...(sig ? { "x-hub-signature-256": sig } : {}) } }));
const envelope = (value: Record<string, unknown>) =>
  ({ object: "whatsapp_business_account", entry: [{ id: "WABA", changes: [{ field: "messages", value: { messaging_product: "whatsapp", ...value } }] }] });
const statusPayload = (wamid: string, status: string, ts = Math.floor(Date.now() / 1000), errors?: unknown[]) =>
  envelope({ statuses: [{ id: wamid, status, timestamp: String(ts), recipient_id: "972500000001", ...(errors ? { errors } : {}) }] });
const textPayload = (from: string, body: string, id = `wamid.in-${randomUUID()}`) =>
  envelope({ contacts: [{ wa_id: from }], messages: [{ from, id, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body } }] });

async function sentRow(wamid: string) {
  return (
    await service<{ id: string }>(
      `insert into message_log (channel, provider, template, recipient, status, body, sent_at, provider_message_id)
       values ('whatsapp', 'meta', 'broadcast', '+972500000001', 'sent', 'x', now(), $1) returning id`,
      [wamid],
    )
  ).rows[0].id;
}
const delivery = async (id: string) =>
  (await service<{ delivery_status: string | null; delivery_at: Date | null; delivery_error: string | null }>(
    "select delivery_status, delivery_at, delivery_error from message_log where id = $1", [id],
  )).rows[0];

let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
beforeEach(() => {
  process.env.WHATSAPP_APP_SECRET = SECRET;
  process.env.WHATSAPP_VERIFY_TOKEN = VERIFY;
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  delete process.env.WHATSAPP_APP_SECRET;
  delete process.env.WHATSAPP_VERIFY_TOKEN;
  delete process.env.STAGING_BASIC_AUTH;
  vi.restoreAllMocks();
});
afterAll(async () => {
  await service("delete from webhook_events where received_at >= $1", [started]);
  await cleanupSince(started);
  await closePools();
});

describe("GET subscription check", () => {
  const get = (q: string) => GET(new Request(`${URL_}?${q}`));
  it("echoes the challenge for the right token", async () => {
    const res = await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=1158201444`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("1158201444");
  });
  it("refuses a wrong token, a wrong mode, or a challenge that is not 1 to 64 digits", async () => {
    expect((await get(`hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1`)).status).toBe(403);
    expect((await get(`hub.mode=unsubscribe&hub.verify_token=${VERIFY}&hub.challenge=1`)).status).toBe(403);
    expect((await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=<script>`)).status).toBe(403);
    expect((await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=${"1".repeat(65)}`)).status).toBe(403);
  });
  it("404 when no verify token is configured", async () => {
    delete process.env.WHATSAPP_VERIFY_TOKEN;
    expect((await get(`hub.mode=subscribe&hub.verify_token=&hub.challenge=1`)).status).toBe(404);
  });
});

describe("POST delivery statuses", () => {
  it("sent, delivered, read update the row; a late sent after read changes nothing; a replay is a no-op", async () => {
    const wamid = `wamid.${randomUUID()}`;
    const id = await sentRow(wamid);
    for (const s of ["sent", "delivered", "read"]) expect((await post(JSON.stringify(statusPayload(wamid, s)))).status).toBe(200);
    const after = await delivery(id);
    expect(after.delivery_status).toBe("read");
    expect(after.delivery_at).not.toBeNull();
    // Out of order: a failed status after read does not move it backwards.
    expect((await post(JSON.stringify(statusPayload(wamid, "failed", 1, [{ code: 131026, title: "Message undeliverable" }])))).status).toBe(200);
    expect((await delivery(id)).delivery_status).toBe("read");
    // Replays of handled events do nothing.
    expect(await handleMetaWebhook(statusPayload(wamid, "delivered"))).toEqual({ statuses: 0, optOuts: 0, inbox: 0, answers: 0, ignored: 1 });
    expect((await delivery(id)).delivery_status).toBe("read");
  });

  it("a late sent after delivered is ignored; failed records code and title", async () => {
    const a = `wamid.${randomUUID()}`;
    const idA = await sentRow(a);
    await post(JSON.stringify(statusPayload(a, "delivered")));
    await post(JSON.stringify(statusPayload(a, "sent")));
    expect((await delivery(idA)).delivery_status).toBe("delivered");
    const b = `wamid.${randomUUID()}`;
    const idB = await sentRow(b);
    await post(JSON.stringify(statusPayload(b, "sent")));
    await post(JSON.stringify(statusPayload(b, "failed", undefined, [{ code: 131026, title: "Message undeliverable to 972500000001" }])));
    expect(await delivery(idB)).toMatchObject({ delivery_status: "failed", delivery_error: "131026: Message undeliverable to #" });
  });

  it("unknown statuses, other fields and odd shapes are ignored with 200", async () => {
    expect((await post(JSON.stringify(statusPayload(`wamid.${randomUUID()}`, "deleted")))).status).toBe(200);
    expect((await post(JSON.stringify({ object: "page", entry: [] }))).status).toBe(200);
    expect((await post(JSON.stringify({ object: "whatsapp_business_account", entry: "x" }))).status).toBe(200);
    expect((await post("not json")).status).toBe(200);
    expect(await handleMetaWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "account_update", value: {} }] }] }))
      .toEqual({ statuses: 0, optOuts: 0, inbox: 0, answers: 0, ignored: 1 });
  });

  it("loops are bounded: 150 statuses in one change handle at most 100", async () => {
    const statuses = Array.from({ length: 150 }, () => ({ id: `wamid.${randomUUID()}`, status: "sent", timestamp: "1" }));
    expect((await handleMetaWebhook(envelope({ statuses }))).statuses).toBe(100);
  });
});

describe("POST opt-out", () => {
  it("STOP from a member's number switches WhatsApp off and writes one audit row; a replay writes nothing more", async () => {
    const digits = `97255${String(Date.now() % 10_000_000).padStart(7, "0")}`;
    const m = await makeMember({ phone: `0${digits.slice(3, 5)}-${digits.slice(5)}` });
    const bystander = await makeMember({ phone: "+972550000000" });
    const raw = JSON.stringify(textPayload(digits, " STOP "));
    expect((await post(raw)).status).toBe(200);
    expect((await post(raw)).status).toBe(200); // Meta retry of the same message id
    const notifyOf = async (id: string) => (await service<{ w: boolean }>("select notify_whatsapp as w from profiles where id = $1", [id])).rows[0].w;
    expect(await notifyOf(m)).toBe(false);
    expect(await notifyOf(bystander)).toBe(true);
    const audit = (await service<{ actor: string | null; detail: { member: string } }>(
      "select actor, detail from audit_log where action = 'whatsapp.optout' and detail->>'member' = $1", [m],
    )).rows;
    expect(audit).toEqual([{ actor: null, detail: { member: m } }]);
  });

  it("other text, images and STOP in a sentence change nothing", async () => {
    const digits = `97256${String(Date.now() % 10_000_000).padStart(7, "0")}`;
    const m = await makeMember({ phone: `+${digits}` });
    await post(JSON.stringify(textPayload(digits, "please stop")));
    await post(JSON.stringify(envelope({ messages: [{ from: digits, id: `wamid.${randomUUID()}`, type: "image", image: { id: "1" } }] })));
    expect((await service<{ w: boolean }>("select notify_whatsapp as w from profiles where id = $1", [m])).rows[0].w).toBe(true);
    await post(JSON.stringify(textPayload(digits, "עצור")));
    expect((await service<{ w: boolean }>("select notify_whatsapp as w from profiles where id = $1", [m])).rows[0].w).toBe(false);
  });
});

describe("POST refusals", () => {
  const raw = JSON.stringify(statusPayload("wamid.x", "sent"));
  it("401 for a bad, missing or sha1 signature; nothing is applied", async () => {
    expect((await post(raw, sign(raw, "wrong"))).status).toBe(401);
    expect((await post(raw, null)).status).toBe(401);
    expect((await post(raw, `sha1=${createHmac("sha1", SECRET).update(raw).digest("hex")}`)).status).toBe(401);
    expect((await post(`${raw} `, sign(raw))).status).toBe(401);
  });
  it("404 without WHATSAPP_APP_SECRET", async () => {
    delete process.env.WHATSAPP_APP_SECRET;
    expect((await post(raw)).status).toBe(404);
  });
  it("413 above 256 KB, by header or by body", async () => {
    const big = JSON.stringify({ pad: "x".repeat(300 * 1024) });
    expect((await post(big)).status).toBe(413);
    const res = await POST(new Request(URL_, { method: "POST", body: "{}", headers: { "content-length": String(300 * 1024), "x-hub-signature-256": sign("{}") } }));
    expect(res.status).toBe(413);
  });
  it("passes the staging gate without basic auth (proxy exemption) and is still signature-checked", async () => {
    process.env.STAGING_BASIC_AUTH = "staging:secret-for-integration";
    const gated = await proxy(new NextRequest(URL_, { method: "POST", body: raw, headers: { "x-hub-signature-256": sign(raw) } }));
    expect(gated?.status ?? 200).not.toBe(401);
    const other = await proxy(new NextRequest("http://localhost:3000/ar"));
    expect(other?.status).toBe(401);
    expect((await post(raw)).status).toBe(200);
  });
});
