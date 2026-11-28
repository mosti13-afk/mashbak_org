import "server-only";
import { withService } from "@/server/db";
import { maskRecipient } from "./mask";
import { deliverById, enqueue, type OutboxRow, type WaPayload } from "./outbox";
import { whatsappMode } from "./providers/select";
import { CAMPAIGN_TEMPLATE, campaignBatch, isCampaignImageUrl, META_LANG_RE, META_NAME_RE, type CampaignRecipient } from "./campaign-rules";
import { waParam } from "./whatsapp-templates";

// Phone-list WhatsApp campaigns (PLAN D79, 15 Nov 2026). An admin sends one approved Meta template (any name, not only
// mashbak_*) to a list of phone numbers that are not necessarily members, e.g. an invitation to a Co-Impact program.
// The first name fills {{1}}; an optional image fills an image header. Rows go to message_log with template
// wa_campaign and batch campaign:<id>, so the existing bulk WhatsApp lane sends them at WHATSAPP_BULK_PER_MINUTE, waits
// between 22:00 and 08:00 Asia/Jerusalem, retries, records delivery receipts from the webhook and shows every row in
// the log. Simulated until WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set (and, outside production, the number
// is on SEND_ALLOWLIST). Nothing here throws into the admin's flow.

/** A template variable: the recipient's first name, or the same text for everyone (PLAN D86). */
export type ParamSpec = { kind: "name" } | { kind: "text"; value: string };
export interface CampaignInput { template: string; lang: string; image: string | null; params: ParamSpec[] }
export type CampaignCheck = "ok" | "template" | "lang" | "image" | "params";

/** Validates the template name, language, image URL and variables. Pure. */
export function checkCampaign(c: CampaignInput): CampaignCheck {
  if (!META_NAME_RE.test(c.template)) return "template";
  if (!META_LANG_RE.test(c.lang)) return "lang";
  if (c.image !== null && !isCampaignImageUrl(c.image)) return "image";
  if (c.params.length > 10 || c.params.some((p) => p.kind === "text" && !p.value.trim())) return "params";
  return "ok";
}

/** The Meta parameters for one recipient. Pure. */
export const paramsFor = (c: Pick<CampaignInput, "params">, name: string): string[] =>
  c.params.map((p) => waParam(p.kind === "name" ? name : p.value));

function rowFor(c: CampaignInput, r: CampaignRecipient, batch: string | null, cat: "events" | "news"): OutboxRow {
  const real = whatsappMode(r.phone) === "real";
  // A member row carries the category its audience goes by (the outbox checks the member's choice with it)
  const payload: WaPayload & { cat?: string } = {
    name: c.template, lang: c.lang, params: paramsFor(c, r.name), ...(c.image ? { image: c.image } : {}), ...(r.memberId ? { cat } : {}),
  };
  return {
    channel: "whatsapp", provider: real ? "meta" : "simulated", template: CAMPAIGN_TEMPLATE, recipient: r.phone, member_id: r.memberId ?? null,
    status: real ? "pending" : "simulated", body: r.name, locale: c.lang.slice(0, 2), batch, payload,
  };
}

export interface CampaignResult { queued: number; simulated: number; duplicate: boolean }

/**
 * Queues a campaign: one row per recipient on the bulk lane, all in one transaction with the audit row
 * (campaign.send). id is the form's nonce, so a double submit queues nothing the second time (duplicate: true).
 * Callers validate with checkCampaign and parseRecipients first.
 */
export async function enqueueCampaign(
  id: string, c: CampaignInput, rows: CampaignRecipient[], actorId: string, audience = "list", cat: "events" | "news" = "news",
): Promise<CampaignResult> {
  const batch = campaignBatch(id);
  return withService(async (db) => {
    const once = await db.query("insert into notify_once (key) values ($1) on conflict do nothing returning key", [batch]);
    if (!once.rowCount) return { queued: 0, simulated: 0, duplicate: true };
    const out = rows.map((r) => rowFor(c, r, batch, cat));
    await enqueue(db, out);
    const simulated = out.filter((r) => r.status === "simulated").length;
    await db.query("insert into audit_log (actor, action, detail) values ($1, 'campaign.send', $2::jsonb)", [
      actorId, JSON.stringify({ batch, template: c.template, lang: c.lang, image: !!c.image, audience, recipients: rows.length, simulated }),
    ]);
    console.log(JSON.stringify({ severity: "INFO", message: "campaign queued", batch, template: c.template, recipients: rows.length, simulated }));
    return { queued: rows.length - simulated, simulated, duplicate: false };
  });
}

export type CampaignTestResult = "sent" | "simulated" | "failed" | "duplicate";

/** Sends the campaign to one number now (no batch, inline within 8 s), so the admin sees it before sending to all.
 *  nonce: one send per form (notify_once key campaign-test:<nonce>). */
export async function sendCampaignTest(nonce: string, c: CampaignInput, to: CampaignRecipient, actorId: string): Promise<CampaignTestResult> {
  try {
    const row = rowFor(c, to, null, "news");
    const id = await withService(async (db) => {
      const once = await db.query("insert into notify_once (key) values ($1) on conflict do nothing returning key", [`campaign-test:${nonce}`]);
      if (!once.rowCount) return null;
      await db.query("insert into audit_log (actor, action, detail) values ($1, 'campaign.test', $2::jsonb)", [
        actorId, JSON.stringify({ template: c.template, lang: c.lang, to: maskRecipient(to.phone) }),
      ]);
      return (await enqueue(db, [row]))[0];
    });
    if (!id) return "duplicate";
    if (row.status === "simulated") return "simulated";
    const res = await deliverById(id, 8000);
    return res === "sent" ? "sent" : res === "simulated" ? "simulated" : "failed";
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "campaign test failed", error: e instanceof Error ? e.message : String(e) }));
    return "failed";
  }
}

export interface CampaignSummary {
  batch: string; template: string; created_at: string; total: number;
  pending: number; sent: number; failed: number; skipped: number; simulated: number; delivered: number; read: number;
  /** Recipients who wrote back (a reply, a button or a reaction) within seven days of their message (PLAN D86). */
  replies: number;
}

/** The latest campaigns with their counts (newest first), from message_log and the WhatsApp inbox. */
export async function listCampaigns(limit = 20): Promise<CampaignSummary[]> {
  return withService(async (db) =>
    (
      await db.query<CampaignSummary>(
        `select batch, max(payload->>'name') as template, min(created_at)::text as created_at, count(*)::int as total,
                count(*) filter (where status = 'pending')::int as pending,
                count(*) filter (where status = 'sent')::int as sent,
                count(*) filter (where status = 'failed')::int as failed,
                count(*) filter (where status = 'skipped')::int as skipped,
                count(*) filter (where status = 'simulated')::int as simulated,
                count(*) filter (where delivery_status in ('delivered', 'read'))::int as delivered,
                count(*) filter (where delivery_status = 'read')::int as read,
                count(distinct recipient) filter (where replied)::int as replies
           from (select m.*, exists (select 1 from wa_messages w where w.phone = m.recipient and w.direction = 'in'
                                       and w.created_at > m.created_at and w.created_at < m.created_at + interval '7 days') as replied
                   from message_log m
                  where m.template = $1 and m.batch like 'campaign:%'
                    and m.batch in (select batch from message_log where template = $1 and batch like 'campaign:%'
                                     group by batch order by min(created_at) desc limit $2)) x
          group by batch
          order by min(created_at) desc`,
        [CAMPAIGN_TEMPLATE, Math.max(1, Math.min(100, limit))],
      )
    ).rows,
  );
}
