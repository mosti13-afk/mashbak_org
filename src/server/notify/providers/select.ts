import "server-only";
import { isProduction, WHATSAPP_API_HOST, WHATSAPP_API_VERSION } from "@/lib/env";
import { toE164 } from "@/lib/phone";
import { metaDriver } from "./meta";
import { simulatedSms, simulatedWhatsApp } from "./simulated";
import { twilioSmsDriver, twilioVerifyCheck, twilioVerifyStart } from "./twilio";
import type { SmsDriver, VerifyChannel, WhatsAppDriver } from "./types";

// Driver selection by configuration (docs/plans/M5.md decision 1): a real send needs credentials and either production
// or an allow-listed recipient (SEND_ALLOWLIST holds emails and E.164 phones; phones are compared after toE164).
// Credentials are read where used and never exported.

export type Mode = "real" | "simulated";
type VerifyFns = { start: typeof twilioVerifyStart; check: typeof twilioVerifyCheck };

const env = (k: string) => process.env[k] ?? "";

export function whatsappConfigured(): boolean {
  return !!(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID"));
}
/** Whether members are offered a channel in their notification settings. In production only once it really sends
    (WhatsApp and Twilio are not connected at launch, 11 Nov 2026: a member who chose them would get nothing); in
    staging, local and test also in simulated mode, so the settings can be tried. */
export function channelOffered(channel: "whatsapp" | "sms", production = isProduction): boolean {
  if (!production) return true;
  return channel === "whatsapp" ? whatsappConfigured() : smsConfigured();
}
export function smsConfigured(): boolean {
  return !!(env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") && (env("TWILIO_MESSAGING_SERVICE_SID") || env("TWILIO_SMS_FROM")));
}
/** Twilio Verify needs the account credentials and a Verify service (no sender number). */
export function verifyProvider(): "twilio" | "simulated" {
  return env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") && env("TWILIO_VERIFY_SERVICE_SID") ? "twilio" : "simulated";
}
/** Channels the phone-code form offers, WhatsApp first. Twilio Verify sends only the channels its service has enabled:
    TWILIO_VERIFY_CHANNELS, SMS by default (the production service "Mashbak", 12 Nov 2026, has SMS only, and a code
    requested on a disabled channel fails). The simulated driver shows the code on screen for either channel. */
export function verifyChannels(): VerifyChannel[] {
  if (verifyProvider() === "simulated") return ["whatsapp", "sms"];
  const want = (env("TWILIO_VERIFY_CHANNELS") || "sms").toLowerCase().split(/[\s,;]+/);
  const offered = (["whatsapp", "sms"] as const).filter((c) => want.includes(c));
  return offered.length ? offered : ["sms"];
}

/** The phone is on SEND_ALLOWLIST (staging), compared after toE164. */
export function phoneAllowListed(phone: string): boolean {
  const want = toE164(phone);
  if (!want) return false;
  return env("SEND_ALLOWLIST")
    .split(/[,;]/) // deploy.sh passes ";" because gcloud --set-env-vars splits on ","
    .some((s) => toE164(s.trim()) === want);
}

/** Configured and (production or allow-listed). */
export function whatsappMode(toE164: string): Mode {
  return whatsappConfigured() && (isProduction || phoneAllowListed(toE164)) ? "real" : "simulated";
}
export function smsMode(toE164: string): Mode {
  return smsConfigured() && (isProduction || phoneAllowListed(toE164)) ? "real" : "simulated";
}
/** Phone verification provider for this number: Twilio Verify only in production or for an allow-listed number. */
export function verifyMode(toE164: string): "twilio" | "simulated" {
  return verifyProvider() === "twilio" && (isProduction || phoneAllowListed(toE164)) ? "twilio" : "simulated";
}

let overrides: { whatsapp?: WhatsAppDriver; sms?: SmsDriver; verify?: VerifyFns } = {};

export function whatsappDriver(): WhatsAppDriver {
  if (overrides.whatsapp) return overrides.whatsapp;
  if (!whatsappConfigured()) return simulatedWhatsApp;
  return metaDriver({ token: env("WHATSAPP_TOKEN"), phoneNumberId: env("WHATSAPP_PHONE_NUMBER_ID"), version: WHATSAPP_API_VERSION, host: WHATSAPP_API_HOST });
}
export function smsDriver(): SmsDriver {
  if (overrides.sms) return overrides.sms;
  if (!smsConfigured()) return simulatedSms;
  return twilioSmsDriver({
    sid: env("TWILIO_ACCOUNT_SID"), token: env("TWILIO_AUTH_TOKEN"),
    messagingServiceSid: env("TWILIO_MESSAGING_SERVICE_SID") || undefined, from: env("TWILIO_SMS_FROM") || undefined,
  });
}
/** Twilio Verify calls (or the test replacement). */
export function verifyDriver(): VerifyFns {
  return overrides.verify ?? { start: twilioVerifyStart, check: twilioVerifyCheck };
}

/** Tests only (APP_ENV=test): replace drivers; undefined restores the defaults. */
export function __setDriversForTest(d?: {
  whatsapp?: WhatsAppDriver; sms?: SmsDriver; verify?: { start: typeof twilioVerifyStart; check: typeof twilioVerifyCheck };
}): void {
  if (process.env.APP_ENV !== "test") throw new Error("__setDriversForTest is for tests only (APP_ENV=test)");
  overrides = d ? { ...d } : {};
}
