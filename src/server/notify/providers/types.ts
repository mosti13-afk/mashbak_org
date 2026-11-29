// Channel drivers (docs/plans/M5.md section 2, decisions 1 and 3). Frozen after Phase A.

export type SendOutcome =
  | { status: "sent"; providerMessageId?: string }
  | { status: "throttled"; error: string; retryAfterSec?: number }
  | { status: "retry"; error: string }            // the request did not leave, or a 5xx
  | { status: "failed"; error: string }           // permanent; error is "<provider> <code>: <short message>"
  | { status: "unknown"; error: string };         // left, no answer (decision 3)
/** image: public https URL of the header image, for templates whose header is an image (phone-list campaigns). */
/** buttons: payloads of the quick-reply buttons, in order (event messages, PLAN D84). */
/** link: the suffix of the URL button of a "_link" template (D105). */
export interface WhatsAppMessage { to: string; name: string; lang: string; params: string[]; timeoutMs: number; image?: string; buttons?: string[]; link?: string }
/** A free-text message, allowed only within 24 hours of the person's last message (the WhatsApp inbox, PLAN D83). */
export interface WhatsAppText { to: string; text: string; timeoutMs: number }
export interface WhatsAppDriver { readonly name: "meta" | "simulated"; send(m: WhatsAppMessage): Promise<SendOutcome>; sendText?(m: WhatsAppText): Promise<SendOutcome> }
export interface SmsMessage { to: string; body: string; timeoutMs: number }
export interface SmsDriver { readonly name: "twilio" | "simulated"; send(m: SmsMessage): Promise<SendOutcome> }
export type VerifyChannel = "sms" | "whatsapp";
export type VerifyStart = { ok: true } | { ok: false; error: "invalid" | "rate" | "failed" };
export type VerifyCheck = "approved" | "wrong" | "expired" | "failed";
