// Event WhatsApp messages with buttons (PLAN D84). Pure: which approved Meta template each step uses, which members
// get it, the payload each quick-reply button carries (so the answer finds its registration), and what an answer does.

export const EVENT_WA_TEMPLATE = "wa_event";
export const EVENT_STEPS = ["confirm", "tomorrow", "seat_offer", "thanks", "missed"] as const;
export type EventStep = (typeof EVENT_STEPS)[number];
export const BUTTON_ACTIONS = ["confirm", "decline", "accept", "refuse", "great", "ok", "improve", "emergency", "timing", "forgot"] as const;
export type ButtonAction = (typeof BUTTON_ACTIONS)[number];

export interface StepSpec {
  /** The approved Meta template (Arabic). */
  meta: string;
  /** The event cover as the header image. */
  image: boolean;
  /** The body parameters, in order: first name, event, when, where, then the extra one. */
  extra: "map" | "deadline" | null;
  /** The quick-reply buttons, in the template's order. */
  buttons: ButtonAction[];
}

export const STEPS: Record<EventStep, StepSpec> = {
  confirm: { meta: "mashbak_event_confirm", image: true, extra: null, buttons: ["confirm", "decline"] },
  tomorrow: { meta: "mashbak_event_tomorrow", image: true, extra: "map", buttons: ["confirm", "decline"] },
  seat_offer: { meta: "mashbak_event_seat_offer", image: true, extra: "deadline", buttons: ["accept", "refuse"] },
  thanks: { meta: "mashbak_event_thanks", image: false, extra: null, buttons: ["great", "ok", "improve"] },
  missed: { meta: "mashbak_event_missed", image: false, extra: null, buttons: ["emergency", "timing", "forgot"] },
};

/** Two-parameter templates (thanks, missed) take only the first name and the event. */
export const shortParams = (s: EventStep) => s === "thanks" || s === "missed";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PAYLOAD_RE = new RegExp(`^ev:(${BUTTON_ACTIONS.join("|")}):(${UUID})$`);

/** The payload of one button: ev:<action>:<registration id>. */
export const buttonPayload = (action: ButtonAction, registrationId: string) => `ev:${action}:${registrationId}`;

/** A button answer, or null when the payload is not one of ours. */
export function parseButtonPayload(p: unknown): { action: ButtonAction; registrationId: string } | null {
  const m = typeof p === "string" ? PAYLOAD_RE.exec(p) : null;
  return m ? { action: m[1] as ButtonAction, registrationId: m[2] } : null;
}

/** Whether a stored button payload is valid (the outbox checks every row it sends). */
export const isButtonPayload = (p: unknown) => parseButtonPayload(p) !== null;

/** What an answer changes on the registration. */
export function effectOf(a: ButtonAction): { rsvp?: "confirmed" | "declined"; cancel?: true; feedback?: "great" | "ok" | "improve"; absence?: "emergency" | "timing" | "forgot" } {
  switch (a) {
    case "confirm": case "accept": return { rsvp: "confirmed" };
    case "decline": case "refuse": return { rsvp: "declined", cancel: true };
    case "great": case "ok": case "improve": return { feedback: a };
    default: return { absence: a };
  }
}

/** The short answer sent back in the open conversation (Arabic, gender-neutral). */
export const ACK_AR: Record<ButtonAction, string> = {
  confirm: "شكرًا، سجّلنا تأكيد حضورك. نلتقي هناك.",
  accept: "رائع، المقعد لك. تذكرتك في مشبك.",
  decline: "شكرًا على إعلامنا. ألغينا التسجيل وأتحنا المقعد لمن ينتظر، ونلتقي في فعالية قادمة.",
  refuse: "شكرًا على إعلامنا. أتحنا المقعد للتالي في قائمة الانتظار.",
  great: "شكرًا على رأيك، يسعدنا ذلك.",
  ok: "شكرًا على رأيك، سنعمل على أن يكون اللقاء القادم أفضل.",
  improve: "شكرًا على صراحتك. يسعدنا أن نعرف هنا ما الذي يمكن تحسينه.",
  emergency: "نتمنى أن يكون كل شيء على ما يرام. شكرًا على إعلامنا.",
  timing: "شكرًا، سنأخذ ذلك في الحسبان عند اختيار المواعيد القادمة.",
  // No promise of an extra reminder nothing sends (review 16 Nov 2026, MSG-17)
  forgot: "شكرًا على صراحتك. نلتقي في الفعالية القادمة.",
};

/** When the automatic flow sends each step, relative to the event (milliseconds). */
export const FLOW = {
  confirm: { from: 2.5 * 86_400_000, to: 3 * 86_400_000 },   // 60 to 72 hours before the start
  tomorrow: { from: 18 * 3_600_000, to: 26 * 3_600_000 },     // 18 to 26 hours before the start
  after: { from: 2 * 3_600_000, to: 26 * 3_600_000 },          // 2 to 26 hours after the end
} as const;

/** The show rate of past events, and how many extra registrations would fill the room. Pure. */
export function suggestOverbooking(capacity: number | null, pastShowRate: number | null): number | null {
  if (!capacity || !pastShowRate || pastShowRate >= 0.98 || pastShowRate <= 0.2) return null;
  return Math.max(0, Math.round(capacity / pastShowRate) - capacity);
}

/** Steps about coming are sent before the start; the thanks and the "we missed you" only after the end. */
export const AFTER_STEPS: readonly EventStep[] = ["thanks", "missed"];
export function stepOpen(step: EventStep, startsAt: Date, endsAt: Date, now = new Date()): boolean {
  return AFTER_STEPS.includes(step) ? now >= endsAt : now < startsAt;
}
