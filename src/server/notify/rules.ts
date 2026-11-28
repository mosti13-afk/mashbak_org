import "server-only";
import { toE164 } from "@/lib/phone";
import { smsConfigured } from "./providers/select";

// Channel rules shared by notify (recipients) and the outbox (send-time re-check, decision 6). Re-exported from index.

/**
 * SMS allowed for this profile now (docs/plans/M5.md decision 9): a valid phone that was verified, and, when the SMS
 * driver is real, verified through Twilio. Simulated verifications never unlock real SMS.
 */
export function smsAllowed(p: { phone: string | null; phone_verified_at: string | Date | null; phone_verified_via?: string | null }): boolean {
  if (!p.phone || !p.phone_verified_at || !toE164(p.phone)) return false;
  return !smsConfigured() || p.phone_verified_via === "twilio";
}
