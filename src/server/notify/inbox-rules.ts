// WhatsApp inbox (PLAN D83): what an incoming Cloud API message says, in one line, whatever its type. Pure.

export type InboundKind = "text" | "reaction" | "image" | "audio" | "video" | "document" | "sticker" | "location" | "contacts" | "button" | "interactive" | "other";
export interface Inbound { wamid: string; phone: string; kind: InboundKind; body: string | null; reactionTo: string | null; at: Date | null }

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const s = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const KINDS = new Set<InboundKind>(["text", "reaction", "image", "audio", "video", "document", "sticker", "location", "contacts", "button", "interactive"]);
/** 24 hours: WhatsApp lets a business answer with free text only this long after the person's last message. */
export const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** The message as the inbox keeps it, or null when it has no id or sender. Media are kept as their caption (or none):
 *  the file itself stays at Meta. */
export function parseInbound(m: unknown): Inbound | null {
  const o = obj(m);
  if (!o) return null;
  const wamid = s(o.id, 256);
  const from = typeof o.from === "string" && /^\d{8,15}$/.test(o.from) ? `+${o.from}` : null;
  if (!wamid || !from) return null;
  const type = typeof o.type === "string" && KINDS.has(o.type as InboundKind) ? (o.type as InboundKind) : "other";
  const part = obj(o[type]);
  let body: string | null = null;
  let reactionTo: string | null = null;
  switch (type) {
    case "text": body = s(part?.body, 4096); break;
    case "reaction": body = s(part?.emoji, 32); reactionTo = s(part?.message_id, 256); break;
    case "image": case "video": case "document": body = s(part?.caption, 4096) ?? s(part?.filename, 200); break;
    case "button": body = s(part?.text, 1000); break;
    case "interactive": body = s(obj(part?.button_reply)?.title, 200) ?? s(obj(part?.list_reply)?.title, 200); break;
    case "location": body = [s(part?.name, 200), s(part?.address, 300)].filter(Boolean).join(", ") || null; break;
    default: body = null;
  }
  const ts = typeof o.timestamp === "string" && /^\d{1,12}$/.test(o.timestamp) ? new Date(Number(o.timestamp) * 1000) : null;
  return { wamid, phone: from, kind: type, body, reactionTo, at: ts };
}

/** The sender's WhatsApp profile name per number, from value.contacts. */
export function contactNames(contacts: unknown): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of Array.isArray(contacts) ? contacts.slice(0, 100) : []) {
    const o = obj(c);
    const id = typeof o?.wa_id === "string" && /^\d{8,15}$/.test(o.wa_id) ? `+${o.wa_id}` : null;
    const name = s(obj(o?.profile)?.name, 120);
    if (id && name) out.set(id, name);
  }
  return out;
}

/** Whether a free-text answer is still allowed: the person wrote within the last 24 hours. */
export function canReply(lastInbound: Date | null, now = new Date()): boolean {
  return !!lastInbound && now.getTime() - lastInbound.getTime() < REPLY_WINDOW_MS;
}
