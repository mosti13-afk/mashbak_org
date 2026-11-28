import "server-only";
import { samePhone } from "@/lib/phone";
import { withService } from "@/server/db";
import { cleanText } from "./providers/http";
import { whatsappDriver, whatsappMode } from "./providers/select";
import { canReply, type Inbound } from "./inbox-rules";

// WhatsApp inbox (PLAN D83): incoming messages and reactions kept from the webhook, the admin's replies, and the
// template messages the site sent (message_log), as one conversation per number. Admin pages only; every write goes
// through the service pool (wa_messages is read-only for the app role).

export interface InboxThread { phone: string; name: string | null; memberId: string | null; memberName: string | null; last: string | null; lastKind: string; lastAt: string; lastIn: string | null; unread: number }
export interface InboxItem { id: string; direction: "in" | "out"; kind: string; body: string | null; template: string | null; reactionTo: string | null; status: string | null; at: string; by: string | null }

/** The member whose phone is this number, if exactly one. Candidates by the last 9 digits, then samePhone. */
async function memberFor(c: { query: <R>(q: string, v?: unknown[]) => Promise<{ rows: R[] }> }, phone: string): Promise<string | null> {
  const rows = (await c.query<{ id: string; phone: string }>(
    "select id, phone from profiles where phone is not null and right(regexp_replace(phone, '[^0-9]', '', 'g'), 9) = $1", [phone.replace(/\D/g, "").slice(-9)],
  )).rows.filter((p) => samePhone(p.phone, phone));
  return rows.length === 1 ? rows[0].id : null;
}

/** Keeps one incoming message (once per wamid). */
export async function storeInbound(m: Inbound, name: string | null): Promise<boolean> {
  return withService(async (c) => {
    const member = await memberFor(c, m.phone);
    const r = await c.query(
      `insert into wa_messages (wamid, phone, direction, kind, body, reaction_to, contact_name, member_id, created_at)
       values ($1, $2, 'in', $3, $4, $5, $6, $7, coalesce($8, now())) on conflict (wamid) do nothing`,
      [m.wamid, m.phone, m.kind, m.body, m.reactionTo, name, member, m.at],
    );
    return (r.rowCount ?? 0) > 0;
  });
}

/** A delivery status for one of the admin's replies (the webhook calls it for every status). */
export async function applyInboxStatus(wamid: string, status: string): Promise<void> {
  const rank = "case status when 'sent' then 1 when 'failed' then 2 when 'delivered' then 3 when 'read' then 4 else 0 end";
  const next = { sent: 1, failed: 2, delivered: 3, read: 4 }[status as "sent"] ?? 0;
  if (!next) return;
  await withService((c) => c.query(`update wa_messages set status = $2 where wamid = $1 and direction = 'out' and ${rank} < $3`, [wamid, status, next]));
}

/** Conversations, newest first: every number that wrote in or got a reply, with its unread count. */
export async function listThreads(limit = 100): Promise<InboxThread[]> {
  return withService(async (c) => (await c.query<InboxThread>(
    `with last as (
       select distinct on (phone) phone, body as last, kind as "lastKind", created_at as "lastAt" from wa_messages order by phone, created_at desc),
     agg as (
       select phone, max(contact_name) filter (where contact_name is not null) as name, max(member_id::text) as "memberId",
              max(created_at) filter (where direction = 'in') as "lastIn",
              count(*) filter (where direction = 'in' and read_at is null and kind <> 'reaction')::int as unread
         from wa_messages group by phone)
     select l.phone, a.name, a."memberId", p.full_name_ar as "memberName", l.last, l."lastKind", l."lastAt"::text, a."lastIn"::text, a.unread
       from last l join agg a using (phone) left join profiles p on p.id = a."memberId"::uuid
      order by l."lastAt" desc limit $1`, [limit])).rows);
}

/** Unread incoming messages in all conversations (the tab badge). */
export async function unreadCount(): Promise<number> {
  return withService(async (c) => (await c.query<{ n: number }>("select count(*)::int as n from wa_messages where direction = 'in' and read_at is null and kind <> 'reaction'")).rows[0]?.n ?? 0);
}

/** One conversation, oldest first: the inbox rows and the template messages sent to this number. */
export async function threadItems(phone: string, limit = 300): Promise<InboxItem[]> {
  return withService(async (c) => (await c.query<InboxItem>(
    `select * from (
       select w.id::text, w.direction, w.kind, w.body, null::text as template, w.reaction_to as "reactionTo", w.status, w.created_at::text as at,
              p.full_name_ar as by
         from wa_messages w left join profiles p on p.id = w.sent_by where w.phone = $1
       union all
       select m.id::text, 'out', 'template', null, m.template, null, coalesce(m.delivery_status, m.status), m.created_at::text, null
         from message_log m where m.channel = 'whatsapp' and m.recipient = $1 and m.status in ('sent', 'failed', 'simulated')
     ) x order by at desc limit $2`, [phone, limit])).rows.reverse());
}

/** Marks the conversation's incoming messages as read. */
export async function markRead(phone: string): Promise<void> {
  await withService((c) => c.query("update wa_messages set read_at = now() where phone = $1 and direction = 'in' and read_at is null", [phone]));
}

export type ReplyResult = "sent" | "simulated" | "window" | "failed";

/** Sends the admin's free-text answer, only within 24 hours of the person's last message, and keeps it. */
export async function sendReply(adminId: string, phone: string, text: string): Promise<ReplyResult> {
  const lastIn = await withService(async (c) => (await c.query<{ at: Date | null }>(
    "select max(created_at) as at from wa_messages where phone = $1 and direction = 'in'", [phone])).rows[0]?.at ?? null);
  if (!canReply(lastIn)) return "window";
  const driver = whatsappDriver();
  const outcome = driver.name === "simulated" || !driver.sendText ? null : await driver.sendText({ to: phone, text, timeoutMs: 10_000 });
  const status = !outcome ? "simulated" : outcome.status === "sent" ? "sent" : "failed";
  const wamid = outcome?.status === "sent" ? outcome.providerMessageId ?? null : null;
  const error = outcome && outcome.status !== "sent" ? cleanText(outcome.error, 300) : null;
  await withService(async (c) => {
    const member = await memberFor(c, phone);
    await c.query(
      `insert into wa_messages (wamid, phone, direction, kind, body, member_id, sent_by, status, error) values ($1, $2, 'out', 'text', $3, $4, $5, $6, $7)`,
      [wamid, phone, text, member, adminId, status, error],
    );
    await c.query("insert into audit_log (actor, action, detail) values ($1, 'whatsapp.reply', $2::jsonb)", [adminId, JSON.stringify({ phone, status })]);
  });
  return status === "failed" ? "failed" : (status as ReplyResult);
}

/** An automatic answer in an open conversation (the acknowledgment of an event button, PLAN D84), kept like a reply
 *  with no admin. Only within the 24-hour window; never throws. */
export async function sendAutoText(phone: string, text: string): Promise<ReplyResult> {
  try {
    const driver = whatsappDriver();
    const outcome = driver.name === "simulated" || !driver.sendText || whatsappMode(phone) !== "real" ? null : await driver.sendText({ to: phone, text, timeoutMs: 8_000 });
    const status = !outcome ? "simulated" : outcome.status === "sent" ? "sent" : "failed";
    await withService(async (c) => {
      const member = await memberFor(c, phone);
      await c.query(
        "insert into wa_messages (wamid, phone, direction, kind, body, member_id, status, error) values ($1, $2, 'out', 'text', $3, $4, $5, $6)",
        [outcome?.status === "sent" ? outcome.providerMessageId ?? null : null, phone, text, member, status,
          outcome && outcome.status !== "sent" ? cleanText(outcome.error, 300) : null],
      );
    });
    return status as ReplyResult;
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "whatsapp auto text failed", error: e instanceof Error ? e.message : String(e) }));
    return "failed";
  }
}
