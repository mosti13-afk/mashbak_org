#!/usr/bin/env node
// Reads the live Cloud Run service (JSON from `gcloud run services describe --format=json`) and prints, one per line,
// the operator settings deploy/deploy.sh takes from the environment of whoever deploys (KEY=value), so a deploy from
// GitHub keeps exactly what the last hand deploy set (WhatsApp via Dualhook, Twilio ids, site address).
// It stops (exit 1) when the live service carries a setting deploy.sh would drop, so a deploy never silently removes one.
//   gcloud run services describe mashbak ... --format=json | node scripts/live-env.mjs >> "$GITHUB_ENV"
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Settings deploy.sh reads from the deployer's environment; copied over from the live service. */
export const CARRIED = [
  "SITE_URL",
  "GOOGLE_CLIENT_ID",
  "UPLOADS_BUCKET",
  "GCAL_ACCOUNT",
  "TWILIO_ACCOUNT_SID",
  "TWILIO_MESSAGING_SERVICE_SID",
  "TWILIO_VERIFY_SERVICE_SID",
  "TWILIO_VERIFY_CHANNELS",
  "WHATSAPP_VIA",
  "WHATSAPP_WABA_ID",
  "WHATSAPP_PHONE_NUMBER_ID",
];

/** Every variable and secret deploy.sh sets on the service (keep in sync: tests/unit/live-env.test.ts checks it). */
export const MANAGED = new Set([
  ...CARRIED,
  "APP_ENV", "DB_HOST", "DB_NAME", "DB_USER", "DB_OWNER_USER", "DB_PASSWORD", "DB_OWNER_PASSWORD",
  "DEMO_LOGIN", "EMAIL_FROM", "EMAIL_REPLY_TO", "EMAIL_BULK_PER_MINUTE", "AI_MONTHLY_CAP_USD", "WHATSAPP_BULK_PER_MINUTE",
  "AI_PROVIDER", "ANTHROPIC_MODEL", "ANTHROPIC_API_KEY", "GOOGLE_CLOUD_PROJECT", "VERTEX_REGION", "SEND_ALLOWLIST",
  "MS_TENANT_ID", "MS_CLIENT_ID", "MS_CLIENT_SECRET", "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN",
  "WHATSAPP_WEBHOOK_PATH_KEY", "TWILIO_AUTH_TOKEN", "GCAL_CLIENT_ID", "GCAL_CLIENT_SECRET",
  "SESSION_SECRET", "CRON_SECRET", "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY", "STAGING_BASIC_AUTH",
]);

// One value per line in GITHUB_ENV and one item in deploy.sh's comma separated --set-env-vars: no newline, comma or space.
const SAFE = /^[A-Za-z0-9_.:@/+=-]*$/;

/** @param {any} service parsed `gcloud run services describe --format=json` */
export function liveEnv(service) {
  const env = service?.spec?.template?.spec?.containers?.[0]?.env;
  if (!Array.isArray(env)) throw new Error("live service has no container environment");
  const out = [];
  const unknown = [];
  const names = new Set();
  for (const item of env) {
    const name = String(item?.name ?? "");
    names.add(name);
    if (!MANAGED.has(name)) unknown.push(name);
    if (CARRIED.includes(name) && item.value !== undefined) {
      const value = String(item.value);
      if (!SAFE.test(value)) throw new Error(`live value of ${name} has characters deploy.sh cannot pass`);
      out.push(`${name}=${value}`);
    }
  }
  // Staging-only settings never belong on production; refuse rather than carry or drop them.
  const stagingOnly = ["DEMO_LOGIN", "STAGING_BASIC_AUTH", "SEND_ALLOWLIST"].filter((n) => names.has(n));
  if (stagingOnly.length) throw new Error(`live service has staging-only settings: ${stagingOnly.join(", ")}`);
  if (unknown.length) {
    throw new Error(`live service has settings deploy.sh does not set (a deploy would drop them): ${unknown.sort().join(", ")}`);
  }
  // WhatsApp connected (token bound) but no sending number: the last deploy paused it (D89); keep it paused.
  if (names.has("WHATSAPP_TOKEN") && !names.has("WHATSAPP_PHONE_NUMBER_ID")) {
    // deploy.sh needs the Dualhook number id even while paused; a paused Dualhook setup must be deployed by hand.
    if (names.has("WHATSAPP_VIA")) throw new Error("WhatsApp is paused on Dualhook: deploy by hand with WHATSAPP_PAUSED=1 and the Dualhook ids");
    out.push("WHATSAPP_PAUSED=1");
  }
  // Mashbakni on Vertex (deploy.sh sets VERTEX_REGION only when AI_LIVE=1 and there is no Anthropic key): keep it on.
  if (names.has("VERTEX_REGION") && !names.has("ANTHROPIC_API_KEY")) out.push("AI_LIVE=1");
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const lines = liveEnv(JSON.parse(readFileSync(0, "utf8")));
    process.stdout.write(lines.map((l) => l + "\n").join(""));
  } catch (e) {
    console.error(`live-env: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
