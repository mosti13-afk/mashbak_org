import { toE164 } from "@/lib/phone";

// Phone-list WhatsApp campaigns (PLAN D79): pure rules shared by the outbox, the bulk lane, the admin action and the
// unit tests. No "server-only", no database. The sending side lives in src/server/notify/campaign.ts.

/** message_log.template of every campaign row (test sends included); the Meta template name is in the payload. */
export const CAMPAIGN_TEMPLATE = "wa_campaign";
/** message_log.batch of a campaign's rows: campaign:<uuid>. Test sends have no batch (sent inline). */
export const CAMPAIGN_BATCH_PREFIX = "campaign:";
/** Largest list one campaign takes. */
export const CAMPAIGN_MAX_ROWS = 2000;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const BATCH_RE = new RegExp(`^${CAMPAIGN_BATCH_PREFIX}${UUID}$`);
// Campaign images; for event messages (PLAN D84) the event cover as JPEG, or the share image when there is no cover
const IMAGE_PATH_RE = new RegExp(`^(/api/media/(campaign|event-wa)/${UUID}\\.jpg|/og/ar\\.png)$`);
/** Meta template names: lowercase letters, digits and underscores. */
export const META_NAME_RE = /^[a-z0-9_]{1,512}$/;
/** Meta language codes: "ar", "en", "he", "en_US". */
export const META_LANG_RE = /^[a-z]{2,3}(_[A-Z]{2})?$/;

export const isCampaignBatch = (batch: string | null | undefined): boolean => !!batch && BATCH_RE.test(batch);
export const campaignBatch = (id: string): string => `${CAMPAIGN_BATCH_PREFIX}${id}`;

/** A header image Mashbak serves itself (/api/media/campaign/<uuid>.jpg, /api/media/event-wa/<uuid>.jpg, /og/ar.png): https, or http on localhost (development). */
export function isCampaignImageUrl(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 300) return false;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return false;
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) return false;
  return !u.search && !u.hash && !u.username && !u.password && IMAGE_PATH_RE.test(u.pathname);
}

export interface CampaignRecipient { phone: string; name: string; memberId?: string }
export interface ParsedList {
  rows: CampaignRecipient[];
  /** 1-based line numbers that were not read (no valid phone, or no name). */
  invalid: number[];
  /** Lines whose phone was already in the list (the first one is kept). */
  duplicates: number;
  /** The list had more than CAMPAIGN_MAX_ROWS valid rows; the rest were dropped. */
  truncated: boolean;
}

/**
 * Reads a pasted or uploaded list, one recipient per line: phone, then first name, separated by a comma, semicolon or
 * tab (a CSV exported from Sheets or Excel works). A first line whose phone cell does not parse is taken as a header.
 * Phones go through toE164 (050..., 972..., +972...); a name is required when the template greets by name
 * (nameRequired, the default). Linear in the input. Pure.
 */
export function parseRecipients(text: string, opts: { nameRequired?: boolean } = {}): ParsedList {
  const nameRequired = opts.nameRequired ?? true;
  const out: ParsedList = { rows: [], invalid: [], duplicates: 0, truncated: false };
  const seen = new Set<string>();
  const lines = String(text ?? "").replace(/^﻿/, "").split(/\r\n|\r|\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim());
    const phone = toE164(cells[0] ?? "");
    const name = (cells[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!phone) {
      if (i === 0 && out.rows.length === 0) return; // header row
      out.invalid.push(i + 1);
      return;
    }
    if (!name && nameRequired) {
      out.invalid.push(i + 1);
      return;
    }
    if (seen.has(phone)) {
      out.duplicates++;
      return;
    }
    if (out.rows.length >= CAMPAIGN_MAX_ROWS) {
      out.truncated = true;
      return;
    }
    seen.add(phone);
    out.rows.push({ phone, name });
  });
  return out;
}

// Audiences (PLAN D86): a pasted list, all active members, the people of an event, a group, or members picked by name.
// Members are reached only when they have a phone and keep WhatsApp on (an opt-out word turns it off).
export const EVENT_SUBSETS = ["seats", "confirmed", "unanswered", "attended", "noshow", "waitlist"] as const;
export type EventSubset = (typeof EVENT_SUBSETS)[number];
export type Audience =
  | { kind: "list" }
  | { kind: "members" }
  | { kind: "event"; id: string; subset: EventSubset }
  | { kind: "group"; id: string }
  | { kind: "pick"; ids: string[] };
export const PICK_MAX = 500;
const UUID_ONLY = new RegExp(`^${UUID}$`);

/** The form's audience value ("list", "members", "event:<id>:<subset>", "group:<id>", "pick") and picked ids. Pure. */
export function parseAudience(value: string, picks: string[] = []): Audience | null {
  const v = String(value ?? "");
  if (v === "list" || v === "members") return { kind: v };
  if (v === "pick") {
    const ids = [...new Set(picks.map((p) => String(p).toLowerCase()).filter((p) => UUID_ONLY.test(p)))].slice(0, PICK_MAX);
    return ids.length ? { kind: "pick", ids } : null;
  }
  const [kind, id, subset] = v.split(":");
  if (!UUID_ONLY.test(id ?? "")) return null;
  if (kind === "group" && subset === undefined) return { kind: "group", id };
  if (kind === "event" && (EVENT_SUBSETS as readonly string[]).includes(subset ?? "")) return { kind: "event", id, subset: subset as EventSubset };
  return null;
}

/** A short label of the audience for the audit log. Pure. */
export const audienceKey = (a: Audience): string =>
  a.kind === "event" ? `event:${a.id}:${a.subset}` : a.kind === "group" ? `group:${a.id}` : a.kind === "pick" ? `pick:${a.ids.length}` : a.kind;

/** The first word of a full name (the greeting fills {{1}} with it). Pure. */
export function firstName(full: string | null | undefined): string {
  return String(full ?? "").trim().split(/\s+/)[0]?.slice(0, 60) ?? "";
}

/** The preference category a member WhatsApp send goes by (PLAN D86): events for an event's people, news otherwise. */
export const audienceCategory = (a: Audience): "events" | "news" => (a.kind === "event" ? "events" : "news");
/** The category stored on a member campaign row (payload.cat); anything else counts as news. Pure. */
export const campaignCategory = (payload: unknown): "events" | "news" =>
  (payload as { cat?: unknown } | null)?.cat === "events" ? "events" : "news";
