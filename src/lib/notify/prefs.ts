/* Notification categories and per-channel preferences. Safe to import from client and server code. */

export const CHANNELS = ["email", "whatsapp", "sms"] as const;
export type Channel = (typeof CHANNELS)[number];

export const CATEGORIES = ["requests", "updates", "events", "digest", "news"] as const;
export type Category = (typeof CATEGORIES)[number];

export type NotifyPrefs = Partial<Record<Category, Partial<Record<Channel, boolean>>>>;

/** What a new member receives before changing anything. Text messages stay off unless chosen. */
export const DEFAULT_PREFS: Record<Category, Record<Channel, boolean>> = {
  requests: { email: true, whatsapp: true, sms: false },
  updates: { email: true, whatsapp: true, sms: false },
  events: { email: true, whatsapp: true, sms: false },
  digest: { email: true, whatsapp: false, sms: false },
  news: { email: true, whatsapp: false, sms: false },
};

/** The important messages, which WhatsApp always carries (PLAN D91, Mostafa 17 Nov 2026: "The WhatsApp thing is very
 *  important"): no per-category off choice for them. The weekly summary and news on WhatsApp stay a choice. A STOP
 *  reply still stops every WhatsApp message (profiles.notify_whatsapp, wa_optouts). */
export const ALWAYS_WHATSAPP: readonly Category[] = ["requests", "updates", "events"];

/** "account" covers transactional messages (application decisions, contact replies): always sent on enabled channels. */
export type TemplateCategory = Category | "account";

export function wants(prefs: NotifyPrefs | null | undefined, cat: TemplateCategory, ch: Channel) {
  if (cat === "account") return ch !== "sms";
  if (ch === "whatsapp" && ALWAYS_WHATSAPP.includes(cat)) return true;
  return prefs?.[cat]?.[ch] ?? DEFAULT_PREFS[cat][ch];
}

export function resolvePrefs(prefs: NotifyPrefs | null | undefined) {
  return Object.fromEntries(CATEGORIES.map((c) => [c, Object.fromEntries(CHANNELS.map((ch) => [ch, wants(prefs, c, ch)]))])) as Record<Category, Record<Channel, boolean>>;
}

/** The optional messages behind the join form's news consent (PLAN D120, Fadi's review 7 Dec 2026: joining cannot
 *  depend on consent to updates): the summary, the request reminders, the monthly note and announcements. Service
 *  messages (requests, updates, events, account) go to every member. */
export const OPTIONAL_CATEGORIES: readonly Category[] = ["digest", "news"];

/** Every channel of the optional categories off: for an applicant who left the news consent unticked. */
export const OPTIONAL_OFF: NotifyPrefs = Object.fromEntries(OPTIONAL_CATEGORIES.map((c) => [c, { email: false, whatsapp: false, sms: false }]));

/** True when a change turns on an optional channel that was off: a new opt-in, recorded as news_consent_at. */
export function optsIn(before: NotifyPrefs | null | undefined, after: NotifyPrefs | null | undefined): boolean {
  const b = resolvePrefs(before), a = resolvePrefs(after);
  return OPTIONAL_CATEGORIES.some((c) => CHANNELS.some((ch) => a[c][ch] && !b[c][ch]));
}
