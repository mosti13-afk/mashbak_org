// Webhooks that reach us through Dualhook's Webhook Override (PLAN D90). Meta signs them with Dualhook's app secret,
// which no customer gets (Dualhook docs, "Inbound Webhook POST Validation"), so X-Hub-Signature-256 cannot be checked
// here. Instead: a long random path key that only Meta and Dualhook know (secret WHATSAPP_WEBHOOK_PATH_KEY, compared in
// constant time), HTTPS only, and only the payload's `messages` changes for OUR account and phone number are kept.
// Other changes in the same delivery (Coexistence also sends history, app state and echoes of messages sent from the
// phone) are left out without losing the rest (review of PR #41). Pure; no I/O.

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);

/** The change fields our handler reads. */
const FIELDS = new Set(["messages"]);

export interface DualhookFiltered { payload: Obj | null; kept: number; dropped: number }

/** The payload with only the `messages` changes for this account and phone number, or null when none is left. */
export function dualhookFilter(payload: unknown, wabaId: string, phoneNumberId: string): DualhookFiltered {
  const root = obj(payload);
  if (!root || root.object !== "whatsapp_business_account" || !Array.isArray(root.entry) || !wabaId || !phoneNumberId) {
    return { payload: null, kept: 0, dropped: 1 };
  }
  let kept = 0, dropped = 0;
  const entry: Obj[] = [];
  for (const e of root.entry) {
    const en = obj(e);
    const changes = en && Array.isArray(en.changes) ? en.changes : [];
    if (!en || String(en.id ?? "") !== wabaId) { dropped += Math.max(1, changes.length); continue; }
    const keep = changes.filter((ch) => {
      const change = obj(ch);
      const ok = !!change && FIELDS.has(String(change.field ?? "")) && String(obj(obj(change.value)?.metadata)?.phone_number_id ?? "") === phoneNumberId;
      if (ok) kept++; else dropped++;
      return ok;
    });
    if (keep.length) entry.push({ ...en, changes: keep });
  }
  return { payload: entry.length ? { object: root.object, entry } : null, kept, dropped };
}
