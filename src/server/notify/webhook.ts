import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { samePhone } from "@/lib/phone";
import { withService } from "@/server/db";
import { cleanText } from "./providers/http";
import { applyInboxStatus, storeInbound } from "./inbox";
import { contactNames, parseInbound } from "./inbox-rules";
import { applyEventButton } from "./event-wa";
import { parseButtonPayload } from "./event-wa-rules";

// Meta WhatsApp webhook: delivery statuses and opt-out replies (docs/plans/M5.md decision 8). The route checks the size
// and the signature before anything is parsed; handleMetaWebhook walks the payload with bounded loops (lesson i) and
// handles each event once (webhook_events). No replies are sent and no message text is stored or logged.

/** Bounds per call (decision 8 / task B3). */
export const WEBHOOK_MAX = { entries: 100, changes: 100, statuses: 100, messages: 100 } as const;

/** X-Hub-Signature-256: "sha256=" HMAC-SHA256 of the raw body with the app secret, constant-time compare. */
export function verifyMetaSignature(raw: string, header: string | null, appSecret: string): boolean {
  if (!appSecret || typeof header !== "string" || header.length !== 71 || !header.startsWith("sha256=")) return false;
  const got = header.slice(7).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(got)) return false;
  const want = createHmac("sha256", appSecret).update(raw, "utf8").digest("hex");
  return timingSafeEqual(Buffer.from(got, "utf8"), Buffer.from(want, "utf8"));
}

/** Arabic alef forms read as a bare alef, so "ايقاف" and "إيقاف" both count. */
const foldAlef = (s: string) => s.replace(/[أإآ]/g, "ا");
const OPT_OUT = new Set(["stop", "unsubscribe", "إيقاف", "توقف", "עצור", "הסר"].map(foldAlef));

/** Trimmed, lowercased, at most 20 characters, one of the opt-out words (decision 8). Long input is refused first. */
export function isOptOutText(text: string): boolean {
  if (typeof text !== "string" || text.length > 64) return false;
  const t = text.trim().toLowerCase();
  return t.length > 0 && t.length <= 20 && OPT_OUT.has(foldAlef(t));
}

const RANK: Record<string, number> = { sent: 1, failed: 2, delivered: 3, read: 4 };
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

/** One status event: sets delivery_status unless the row already has a later one ("read" beats "delivered" beats "sent"). */
async function applyStatus(s: Obj): Promise<boolean> {
  const wamid = str(s.id, 256);
  const status = str(s.status, 16);
  if (!wamid || !status || !(status in RANK)) return false;
  const ts = typeof s.timestamp === "string" && /^\d{1,12}$/.test(s.timestamp) ? Number(s.timestamp) : null;
  const e = obj(arr(s.errors, 1)[0]);
  const error = status === "failed" && e ? `${typeof e.code === "number" ? e.code : "?"}: ${cleanText(e.title ?? e.message ?? "", 120)}` : null;
  return withService(async (c) => {
    const fresh = await c.query("insert into webhook_events (id) values ($1) on conflict do nothing returning id", [`${wamid}:${status}`]);
    if (!fresh.rowCount) return false; // replayed: already handled
    await c.query(
      `update message_log set delivery_status = $2, delivery_at = coalesce(to_timestamp($3::bigint), now()), delivery_error = $4
        where provider = 'meta' and provider_message_id = $1
          and coalesce(case delivery_status when 'sent' then 1 when 'failed' then 2 when 'delivered' then 3 when 'read' then 4 end, 0) < $5`,
      [wamid, status, ts, error, RANK[status]],
    );
    return true;
  });
}

/** One inbound message: an opt-out word records the number (wa_optouts) and switches WhatsApp off for every profile with
 * that phone (audit whatsapp.optout). */
async function applyMessage(m: Obj): Promise<"optout" | "ignored"> {
  const id = str(m.id, 256);
  const from = typeof m.from === "string" && /^\d{8,15}$/.test(m.from) ? m.from : null;
  const text = m.type === "text" ? obj(m.text)?.body : undefined;
  if (!id || !from || typeof text !== "string" || !isOptOutText(text)) return "ignored";
  return withService(async (c) => {
    const fresh = await c.query("insert into webhook_events (id) values ($1) on conflict do nothing returning id", [id]);
    if (!fresh.rowCount) return "ignored";
    // Candidates by the last 9 digits, then the exact comparison through toE164 (samePhone).
    const rows = (
      await c.query<{ id: string; phone: string }>(
        `select id, phone from profiles where notify_whatsapp and phone is not null and right(regexp_replace(phone, '[^0-9]', '', 'g'), 9) = $1`,
        [from.slice(-9)],
      )
    ).rows.filter((p) => samePhone(p.phone, `+${from}`));
    // Kept by number too, so pasted-list sends (no member) respect it (PLAN D87)
    await c.query("insert into wa_optouts (phone) values ($1) on conflict do nothing", [`+${from}`]);
    for (const p of rows) {
      await c.query("update profiles set notify_whatsapp = false where id = $1", [p.id]);
      await c.query("insert into audit_log (actor, action, detail) values (null, 'whatsapp.optout', $1::jsonb)", [JSON.stringify({ member: p.id })]);
    }
    return "optout";
  });
}

/** Walks entry[].changes[].value (bounded) and applies statuses and opt-outs. Throws on a database error (the route
 *  answers 500 so Meta retries; handled events are not repeated thanks to webhook_events). */
export async function handleMetaWebhook(payload: unknown): Promise<{ statuses: number; optOuts: number; inbox: number; answers: number; ignored: number }> {
  const out = { statuses: 0, optOuts: 0, inbox: 0, answers: 0, ignored: 0 };
  const root = obj(payload);
  if (!root || root.object !== "whatsapp_business_account") {
    out.ignored++;
    return out;
  }
  for (const entry of arr(root.entry, WEBHOOK_MAX.entries)) {
    for (const change of arr(obj(entry)?.changes, WEBHOOK_MAX.changes)) {
      const ch = obj(change);
      const value = obj(ch?.value);
      if (!ch || ch.field !== "messages" || !value) {
        out.ignored++;
        continue;
      }
      for (const s of arr(value.statuses, WEBHOOK_MAX.statuses)) {
        const o = obj(s);
        if (o && (await applyStatus(o))) {
          out.statuses++;
          await applyInboxStatus(String(o.id), String(o.status)); // the admin's replies in the inbox (PLAN D83)
        } else out.ignored++;
      }
      const names = contactNames(value.contacts);
      for (const m of arr(value.messages, WEBHOOK_MAX.messages)) {
        const o = obj(m);
        // Every incoming message and reaction is kept for the inbox (PLAN D83), the opt-out words included
        const inbound = parseInbound(o);
        if (inbound && (await storeInbound(inbound, names.get(inbound.phone) ?? null))) {
          out.inbox++;
          // A button of an event message (PLAN D84), applied once: only when the message was new
          const answer = o?.type === "button" ? parseButtonPayload(obj(o.button)?.payload) : null;
          if (answer && (await applyEventButton(answer, inbound.phone)) === "applied") out.answers++;
        }
        if (o && (await applyMessage(o)) === "optout") out.optOuts++;
        else if (!inbound) out.ignored++;
      }
    }
  }
  if (out.statuses || out.optOuts || out.inbox) console.log(JSON.stringify({ severity: "INFO", message: "whatsapp webhook", ...out }));
  return out;
}
