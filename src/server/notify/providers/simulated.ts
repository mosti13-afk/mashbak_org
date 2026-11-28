import "server-only";
import type { SmsDriver, WhatsAppDriver } from "./types";

// Simulated twins (docs/plans/M5.md decision 1). The outbox records "simulated" without calling them, so a call here
// is a bug: it answers "failed" (never "sent") and the row shows up as failed in the delivery log.

export const simulatedWhatsApp: WhatsAppDriver = {
  name: "simulated",
  async send() {
    return { status: "failed", error: "simulated: the simulated driver never sends" };
  },
};

export const simulatedSms: SmsDriver = {
  name: "simulated",
  async send() {
    return { status: "failed", error: "simulated: the simulated driver never sends" };
  },
};
