import "server-only";
import { EMAIL_LIST_UNSUBSCRIBE_HEADER } from "@/lib/env";
import { withService, type Db } from "@/server/db";
import { samePhone } from "@/lib/phone";
import { wants, type NotifyPrefs } from "@/lib/notify/prefs";
import type { Channel } from "@/lib/types";
import { emailMode, graphSend, graphSendMime, type GraphResult } from "./email";
import { maskRecipient } from "./mask";
import { waLinkOk } from "./whatsapp-templates";
import { buildMime } from "./mime";
import { smsDriver, smsMode, whatsappDriver, whatsappMode } from "./providers/select";
import { EVENT_WA_TEMPLATE, isButtonPayload } from "./event-wa-rules";
import type { SendOutcome } from "./providers/types";
import { CAMPAIGN_TEMPLATE, campaignCategory, isCampaignImageUrl } from "./campaign-rules";
import { smsAllowed } from "./rules";
import { TEMPLATE_CATEGORY, TEMPLATES, type TemplateKey } from "./templates";
import { unsubCategoryOf, unsubscribeApiUrl } from "./unsubscribe";

// Outbox in message_log (docs/plans/M2.md decision 11, docs/specs/04-notifications.md "Pipeline"; M4 decisions 12 and
// 13; M5 decisions 2, 3 and 6: every channel). notify() writes pending rows (email; WhatsApp and SMS when their mode is
// real); flushOutbox sends a call's own rows right after commit within a
// time budget; /api/cron/outbox calls retryDue for due transactional rows (batch null) and sendBulk
// (src/server/notify/bulk.ts) for the bulk lane (batch set).
//
// Each send runs in three steps so no pooled connection is held during the Graph call (the service pool has 2):
//   1. claim: one short transaction picks a due row with FOR UPDATE SKIP LOCKED, counts the attempt and leases the
//      row (next_attempt_at = now() + CLAIM_LEASE_SEC), then commits;
//   2. send through Graph, Meta or Twilio with no connection held (WhatsApp and SMS rows are re-checked first);
//   3. record the result in a second short transaction.
// If step 3 fails, the lease keeps the row from being picked again for CLAIM_LEASE_SEC. A 429 does not count as an
// attempt and waits for Retry-After; a send that timed out after it left is "unknown" (Graph may have accepted it) and
// waits at least UNKNOWN_BACKOFF_MIN, so a recipient is not mailed twice in quick succession. Never throws.

/** image: header image URL of a phone-list campaign (src/server/notify/campaign.ts); member templates have none. */
/** buttons: the payload of each quick-reply button, in order (event messages, PLAN D84). */
export type WaPayload = { name: string; lang: string; params: string[]; image?: string; buttons?: string[]; link?: string };

export interface OutboxRow {
  channel: "email" | "whatsapp" | "sms";
  provider?: string | null;
  template: string;
  recipient: string;
  member_id?: string | null;
  /** "pending" for every channel whose mode is real (docs/plans/M5.md decision 2); "simulated" otherwise. */
  status: "pending" | "simulated" | "skipped";
  subject?: string | null;
  body?: string | null;
  html?: string | null;
  locale?: string | null;
  reply_to?: string | null;
  /** Bulk lane tag (digest:<week>, broadcast:<id>): never flushed inline, sent by sendBulk (docs/plans/M4.md decision 12). */
  batch?: string | null;
  /** WhatsApp template name, language and parameters (decision 2), so the send needs no re-render. */
  payload?: WaPayload | null;
  /** Email to a member: the random id in its open image and button link (PLAN D59). */
  track?: string | null;
}

export interface PendingRow {
  id: string; channel: Channel; template: string | null; recipient: string; subject: string | null; body: string | null; html: string | null;
  reply_to: string | null; member_id: string | null; batch: string | null; locale: string | null; payload: WaPayload | null;
  /** Attempts including the one just claimed. */
  attempts: number;
}

export const MAX_ATTEMPTS = 3;
/** Minutes to wait after the 1st, 2nd and 3rd failed attempt. */
export const BACKOFF_MIN = [5, 15, 60];
/** A claimed row is not picked again for this long, even when recording its result failed. */
export const CLAIM_LEASE_SEC = 900;
/** Minimum wait after a send whose outcome is unknown (client timeout or abort after the request left). */
export const UNKNOWN_BACKOFF_MIN = 60;
/** Wait after a 429 without a readable Retry-After. */
export const THROTTLE_DEFAULT_SEC = 60;
/** The inline flush does not start a send with less time left than this (it would only time out as "unknown"). */
export const MIN_SEND_MS = 1500;
/** A WhatsApp or SMS send gets at least this long to answer, whatever is left of the caller's budget: a timeout there
 *  is final (see record), and Meta takes up to 2.4 s on an ordinary day. 29 Nov 2026: 2 of 19 confirmations in a week
 *  were cut off by what the email had left of the 3 s inline budget. */
export const FINAL_SEND_TIMEOUT_MS = 8000;

const log = (severity: "INFO" | "WARNING" | "ERROR", message: string, extra: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ severity, message, ...extra }));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Inserts message_log rows inside the caller's transaction; returns their ids in order. */
export async function enqueue(c: Db, rows: OutboxRow[]): Promise<string[]> {
  const ids: string[] = [];
  for (const r of rows) {
    const res = await c.query<{ id: string }>(
      `insert into message_log (channel, provider, template, recipient, member_id, status, subject, body, html, locale, reply_to, batch, payload, track)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14) returning id`,
      [r.channel, r.provider ?? null, r.template, r.recipient, r.member_id ?? null, r.status, r.subject ?? null, r.body?.slice(0, 10_000) ?? null,
        r.html ?? null, r.locale ?? null, r.reply_to ?? null, r.batch ?? null, r.payload ? JSON.stringify(r.payload) : null, r.track ?? null],
    );
    ids.push(res.rows[0].id);
  }
  return ids;
}

export type DeliverResult = "sent" | "simulated" | "retry" | "failed" | "skipped" | "throttled";

// Any channel (docs/plans/M5.md decision 2); message_log_due_idx and message_log_outbox_idx cover it.
const DUE = "status = 'pending' and (next_attempt_at is null or next_attempt_at <= now())";
const RETURNING = "returning id, channel, template, recipient, subject, body, html, reply_to, member_id, batch, locale, payload, attempts";

/** Step 1: leases one due pending row picked by `pick` (a subquery on message_log returning one id). */
async function claim(pick: string, params: unknown[]): Promise<PendingRow | null> {
  try {
    return await withService(
      async (c) =>
        (
          await c.query<PendingRow>(
            `update message_log set attempts = attempts + 1, next_attempt_at = now() + make_interval(secs => ${CLAIM_LEASE_SEC})
              where id = (${pick}) ${RETURNING}`,
            params,
          )
        ).rows[0] ?? null,
    );
  } catch (e) {
    log("ERROR", "outbox claim error", { error: errMsg(e) });
    return null;
  }
}

/** Claims this row when it is a due pending row (any channel) and nobody holds it. */
export const claimById = (id: string) => claim(`select id from message_log where id = $1 and ${DUE} for update skip locked`, [id]);

/** Claims the oldest due bulk row of a channel (batch set; docs/plans/M4.md decision 12, M5 decision 7). */
export const claimNextBulk = (channel: "email" | "whatsapp" = "email") =>
  claim(`select id from message_log where ${DUE} and channel = $1 and batch is not null order by created_at, id limit 1 for update skip locked`, [channel]);

/** Step 2 for email: the Graph call. Bulk rows of a member use MIME with List-Unsubscribe headers when switched on (decision 13). */
async function sendEmailRow(row: PendingRow, timeoutMs?: number): Promise<GraphResult> {
  const cat = unsubCategoryOf(row.template);
  if (EMAIL_LIST_UNSUBSCRIBE_HEADER && row.batch && row.member_id && cat) {
    const mime = buildMime({
      from: process.env.EMAIL_FROM ?? "", to: row.recipient, subject: row.subject ?? "", html: row.html ?? "", text: row.body ?? "",
      replyTo: row.reply_to || process.env.EMAIL_REPLY_TO || null,
      headers: { "List-Unsubscribe": `<${unsubscribeApiUrl(row.member_id, cat)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    return graphSendMime(mime, timeoutMs);
  }
  return graphSend({ to: row.recipient, subject: row.subject ?? "", html: row.html ?? "", text: row.body ?? "", replyTo: row.reply_to, timeoutMs });
}

/** M4 email rules as a SendOutcome: 429 throttled, an unknown outcome waits long and retries, anything else retries. */
function fromGraph(r: GraphResult): SendOutcome {
  if (r.status === "sent") return { status: "sent" };
  if (r.throttled || r.retryAfterSec !== undefined) return { status: "throttled", error: r.error ?? "throttled", retryAfterSec: r.retryAfterSec };
  if (r.unknown) return { status: "unknown", error: r.error ?? "send failed" };
  return { status: "retry", error: r.error ?? "send failed" };
}

type Outcome = SendOutcome | { status: "simulated" };
const SIMULATED: Outcome = { status: "simulated" };

/**
 * Step 3: records the outcome of a claimed row (decision 3). Throttled: the attempt is not counted, wait Retry-After or
 * 60 s. Retry: backoff 5, 15, 60 min, at most MAX_ATTEMPTS. Failed: final. Unknown (left, no answer): email waits at
 * least UNKNOWN_BACKOFF_MIN and retries (M4); WhatsApp and SMS are final, because a duplicate is worse than a missing
 * message when the email and in-app copies exist.
 */
async function record(row: PendingRow, o: Outcome, provider: string, startedAt?: number): Promise<DeliverResult> {
  /** How long the provider took to answer, for the log line (the answer time of each channel can be watched). */
  const ms = startedAt === undefined ? undefined : Date.now() - startedAt;
  let result: DeliverResult;
  let sql: string;
  let params: unknown[];
  const unknownFinal = o.status === "unknown" && row.channel !== "email";
  if (o.status === "simulated") {
    result = "simulated";
    sql = "update message_log set status = 'simulated', provider = 'simulated', attempts = attempts - 1, next_attempt_at = null where id = $1";
    params = [row.id];
  } else if (o.status === "sent") {
    result = "sent";
    sql = `update message_log set status = 'sent', provider = $2, provider_message_id = $3, sent_at = now(), error = null, next_attempt_at = null
            where id = $1`;
    params = [row.id, provider, o.providerMessageId ?? null];
  } else if (o.status === "throttled") {
    result = "throttled";
    sql = `update message_log set provider = $2, attempts = attempts - 1, error = $3,
                  next_attempt_at = now() + make_interval(secs => $4) where id = $1`;
    params = [row.id, provider, o.error.slice(0, 500), o.retryAfterSec ?? THROTTLE_DEFAULT_SEC];
  } else if (o.status === "failed" || unknownFinal) {
    result = "failed";
    sql = "update message_log set provider = $2, error = $3, status = 'failed', next_attempt_at = null where id = $1";
    params = [row.id, provider, `${o.status === "unknown" ? "unknown outcome: " : ""}${o.error}`.slice(0, 500)];
  } else {
    const final = row.attempts >= MAX_ATTEMPTS;
    result = final ? "failed" : "retry";
    const backoffMin = BACKOFF_MIN[Math.min(row.attempts, BACKOFF_MIN.length) - 1];
    const waitSec = (o.status === "unknown" ? Math.max(backoffMin, UNKNOWN_BACKOFF_MIN) : backoffMin) * 60;
    sql = `update message_log set provider = $2, error = $3, status = $4,
                  next_attempt_at = case when $4 = 'pending' then now() + make_interval(secs => $5) else null end
            where id = $1`;
    params = [row.id, provider, `${o.status === "unknown" ? "unknown outcome: " : ""}${o.error}`.slice(0, 500), final ? "failed" : "pending", waitSec];
  }
  try {
    await withService((c) => c.query(sql, params));
  } catch (e) {
    if (o.status === "sent" && (e as { code?: string }).code === "23505") {
      // The provider message id is already on another row (should not happen): keep the send, drop the id.
      try {
        await withService((c) => c.query(sql, [row.id, provider, null]));
      } catch (e2) {
        log("ERROR", "outbox record error", { id: row.id, result, error: errMsg(e2) });
        return "retry";
      }
    } else {
      // The lease keeps the row away for CLAIM_LEASE_SEC; it is retried after that.
      log("ERROR", "outbox record error", { id: row.id, result, error: errMsg(e) });
      return "retry";
    }
  }
  const what = `${row.channel} ${row.template} to ${maskRecipient(row.recipient)}`; // lesson j: masked recipients only
  if (result === "sent") log("INFO", `sent ${what}`, { id: row.id, ms });
  else if (result === "simulated") log("INFO", `simulated ${what}`, { id: row.id });
  else if (o.status !== "simulated" && o.status !== "sent") {
    const verb = result === "failed" ? "failed" : result === "throttled" ? "throttled" : "will retry";
    log(result === "failed" ? "ERROR" : "WARNING", `${verb} ${what}`, {
      id: row.id, error: o.error, attempts: row.attempts, unknown: o.status === "unknown" || undefined, ms,
    });
  }
  return result;
}

interface MemberState {
  status: string; phone: string | null; notify_whatsapp: boolean; notify_sms: boolean; notify_prefs: NotifyPrefs | null;
  phone_verified_at: Date | null; phone_verified_via: string | null;
}

/**
 * Decision 6 (lesson d): why a claimed WhatsApp or SMS row must not go out now, or null. Member rows: the member exists
 * and is active, the row's recipient is still their phone, the master switch is on (SMS: a verified phone, through
 * Twilio when SMS is real) and the category still wants the channel (account templates ignore categories). Rows
 * without a member (applicants, admins, admin tests) send as written; a deleted member's pending rows are skipped by
 * deleteMemberAccount.
 */
async function ineligible(row: PendingRow): Promise<string | null> {
  // WhatsApp sends from Admin (campaign.ts): a phone list has no member to check; a member row (PLAN D86) is checked
  // like any member message, by the category its audience chose: an event's people by events, the others by news.
  const campaign = row.template === CAMPAIGN_TEMPLATE && row.channel === "whatsapp";
  if (campaign && !row.member_id) {
    // A pasted number that opted out, or that belongs to a member who turned WhatsApp off, is not messaged (D87)
    const out = await withService((c) => c.query(
      `select 1 from wa_optouts where phone = $1
        union all
       select 1 from profiles where notify_whatsapp = false and phone is not null
          and right(regexp_replace(phone, '[^0-9]', '', 'g'), 9) = right(regexp_replace($1, '[^0-9]', '', 'g'), 9) limit 1`,
      [row.recipient],
    ));
    return out.rowCount ? "opted out" : null;
  }
  // Event messages with buttons (PLAN D84) go by the events category, like the reminder
  const key = (row.template === EVENT_WA_TEMPLATE ? "event_reminder" : row.template) as TemplateKey;
  const cat = campaign ? campaignCategory(row.payload) : TEMPLATE_CATEGORY[key];
  if (!campaign && (!TEMPLATES[key] || !cat)) return "unknown template"; // lesson k
  if (!row.member_id) return null;
  const p = (
    await withService((c) =>
      c.query<MemberState>(
        `select status, phone, notify_whatsapp, notify_sms, notify_prefs, phone_verified_at, phone_verified_via from profiles where id = $1`,
        [row.member_id],
      ),
    )
  ).rows[0];
  if (!p) return "member gone";
  if (p.status !== "active") return "member not active";
  if (!samePhone(row.recipient, p.phone)) return "phone changed";
  if (row.channel === "whatsapp") {
    if (p.notify_whatsapp === false) return "whatsapp off";
    if (!wants(p.notify_prefs, cat, "whatsapp")) return "category off";
  } else {
    if (p.notify_sms !== true || !smsAllowed(p)) return "sms off";
    if (!wants(p.notify_prefs, cat, "sms")) return "category off";
  }
  return null;
}

/** A stored WhatsApp payload, checked (strict, lesson k); null when unusable. */
function waPayload(p: unknown): WaPayload | null {
  const x = p as Partial<WaPayload> | null;
  if (!x || typeof x.name !== "string" || !x.name || typeof x.lang !== "string" || !x.lang || !Array.isArray(x.params)) return null;
  if (x.params.length > 20 || !x.params.every((v) => typeof v === "string")) return null;
  if (x.image !== undefined && !isCampaignImageUrl(x.image)) return null;
  if (x.buttons !== undefined && (!Array.isArray(x.buttons) || x.buttons.length > 3 || !x.buttons.every(isButtonPayload))) return null;
  if (x.link !== undefined && (typeof x.link !== "string" || !waLinkOk(x.link))) return null;
  return { name: x.name, lang: x.lang, params: x.params, ...(x.image ? { image: x.image } : {}), ...(x.buttons?.length ? { buttons: x.buttons } : {}), ...(x.link ? { link: x.link } : {}) };
}

/**
 * Sends one claimed row (no connection held during the provider call) and records the result. WhatsApp and SMS rows
 * are checked for eligibility first (decision 6) and go out through the configured driver, or are recorded as
 * simulated when the recipient's mode is simulated now. Never throws.
 */
export async function deliverClaimed(row: PendingRow, timeoutMs?: number): Promise<DeliverResult> {
  try {
    if (row.channel === "email") {
      if (emailMode(row.recipient) === "simulated") return await record(row, SIMULATED, "simulated");
      const t0 = Date.now();
      return await record(row, fromGraph(await sendEmailRow(row, timeoutMs)), "graph", t0);
    }
    if (row.channel !== "whatsapp" && row.channel !== "sms") throw new Error(`unknown channel ${String(row.channel)}`); // lesson k
    const reason = await ineligible(row);
    if (reason) {
      await skipClaimed(row, reason);
      return "skipped";
    }
    // Never less than FINAL_SEND_TIMEOUT_MS, even when the caller's budget is nearly spent: a timeout here is final.
    const budget = Math.max(timeoutMs ?? 10_000, FINAL_SEND_TIMEOUT_MS);
    if (row.channel === "whatsapp") {
      if (whatsappMode(row.recipient) === "simulated") return await record(row, SIMULATED, "simulated");
      const p = waPayload(row.payload);
      const d = whatsappDriver();
      if (!p) return await record(row, { status: "failed", error: "whatsapp payload missing or invalid" }, d.name);
      const t0 = Date.now();
      return await record(row, await d.send({ to: row.recipient, name: p.name, lang: p.lang, params: p.params, image: p.image, buttons: p.buttons, link: p.link, timeoutMs: budget }), d.name, t0);
    }
    if (smsMode(row.recipient) === "simulated") return await record(row, SIMULATED, "simulated");
    const d = smsDriver();
    const t0 = Date.now();
    return await record(row, await d.send({ to: row.recipient, body: row.body ?? "", timeoutMs: budget }), d.name, t0);
  } catch (e) {
    log("ERROR", "outbox delivery error", { id: row.id, channel: row.channel, error: errMsg(e) });
    return "retry";
  }
}

/** Marks a claimed row skipped without sending it (the attempt is not counted); e.g. a recipient who is no longer
 *  eligible at send time (review D3, M5 decision 6). Never throws. */
export async function skipClaimed(row: PendingRow, reason: string): Promise<void> {
  try {
    await withService((c) =>
      c.query("update message_log set status = 'skipped', attempts = attempts - 1, next_attempt_at = null, error = $2 where id = $1", [row.id, reason.slice(0, 500)]),
    );
    log("INFO", `skipped ${row.channel} ${row.template} to ${maskRecipient(row.recipient)}`, { id: row.id, reason });
  } catch (e) {
    // The claim lease keeps the row away for CLAIM_LEASE_SEC; the check runs again after that.
    log("ERROR", "outbox skip error", { id: row.id, error: errMsg(e) });
  }
}

/** Claims this row and delivers it; "skipped" when another worker holds it or it is not due. */
export async function deliverById(id: string, timeoutMs?: number): Promise<DeliverResult> {
  const row = await claimById(id);
  return row ? deliverClaimed(row, timeoutMs) : "skipped";
}

/** Sends these pending rows (any channel, in order) one by one until the budget is spent; the rest waits for the cron.
 *  No send starts with less than MIN_SEND_MS left (lesson c); a throttle stops the flush. A WhatsApp or SMS send that
 *  has started may run past the budget, up to FINAL_SEND_TIMEOUT_MS. */
export async function flushOutbox(ids: string[], budgetMs = 3000): Promise<void> {
  const end = Date.now() + budgetMs;
  for (const id of ids) {
    const left = end - Date.now();
    if (left < MIN_SEND_MS) break;
    if ((await deliverById(id, left)) === "throttled") break;
  }
}

/** Cron: retries due transactional rows of every channel (batch null), oldest first. A throttle stops that channel for
 *  the rest of the run. sent counts sent and simulated rows. */
export async function retryDue(limit = 25): Promise<{ processed: number; sent: number; failed: number }> {
  const out = { processed: 0, sent: 0, failed: 0 };
  try {
    const due = (
      await withService((c) =>
        c.query<{ id: string; channel: Channel }>(`select id, channel from message_log where ${DUE} and batch is null order by created_at limit $1`, [
          Math.min(Math.max(limit, 1), 100),
        ]),
      )
    ).rows;
    const throttled = new Set<Channel>();
    for (const { id, channel } of due) {
      if (throttled.has(channel)) continue;
      const r = await deliverById(id);
      if (r === "skipped") continue;
      out.processed++;
      if (r === "sent" || r === "simulated") out.sent++;
      else out.failed++;
      if (r === "throttled") throttled.add(channel);
    }
  } catch (e) {
    log("ERROR", "outbox retry error", { error: errMsg(e) });
  }
  return out;
}
