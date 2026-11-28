import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CARRIED, MANAGED, liveEnv } from "../../scripts/live-env.mjs";

// Deploy from GitHub (28.11.2026): the workflow copies the operator settings of the live service into deploy.sh's
// environment and refuses to deploy when the live service holds a setting deploy.sh would drop.
const svc = (env: { name: string; value?: string; valueFrom?: unknown }[]) => ({ spec: { template: { spec: { containers: [{ env }] } } } });
const secret = (name: string) => ({ name, valueFrom: { secretKeyRef: { key: "latest", name: `mashbak-prod-${name}` } } });

describe("liveEnv", () => {
  it("carries the operator settings and nothing else", () => {
    const out = liveEnv(svc([
      { name: "APP_ENV", value: "production" },
      { name: "SITE_URL", value: "https://mashbak.org" },
      { name: "TWILIO_ACCOUNT_SID", value: "AC0123456789abcdef" },
      { name: "WHATSAPP_VIA", value: "dualhook" },
      { name: "WHATSAPP_WABA_ID", value: "1128909846160343" },
      { name: "WHATSAPP_PHONE_NUMBER_ID", value: "123456789" },
      secret("WHATSAPP_TOKEN"),
      secret("SESSION_SECRET"),
    ]));
    expect(out).toEqual([
      "SITE_URL=https://mashbak.org",
      "TWILIO_ACCOUNT_SID=AC0123456789abcdef",
      "WHATSAPP_VIA=dualhook",
      "WHATSAPP_WABA_ID=1128909846160343",
      "WHATSAPP_PHONE_NUMBER_ID=123456789",
    ]);
  });

  it("keeps WhatsApp paused when the token is bound without a sending number", () => {
    expect(liveEnv(svc([secret("WHATSAPP_TOKEN")]))).toEqual(["WHATSAPP_PAUSED=1"]);
    expect(liveEnv(svc([{ name: "APP_ENV", value: "production" }]))).toEqual([]);
  });

  it("refuses when the live service has a setting deploy.sh would drop", () => {
    expect(() => liveEnv(svc([{ name: "ADMIN_EMAILS", value: "a@b.c" }, { name: "APP_ENV", value: "production" }]))).toThrow(/ADMIN_EMAILS/);
  });

  it("refuses values that would break GITHUB_ENV or --set-env-vars", () => {
    expect(() => liveEnv(svc([{ name: "SITE_URL", value: "https://x.org\nEVIL=1" }]))).toThrow(/SITE_URL/);
    expect(() => liveEnv(svc([{ name: "GCAL_ACCOUNT", value: "a@b.c,EVIL=1" }]))).toThrow(/GCAL_ACCOUNT/);
  });

  it("keeps Mashbakni on Vertex and refuses staging-only settings or a paused Dualhook setup", () => {
    expect(liveEnv(svc([{ name: "GOOGLE_CLOUD_PROJECT", value: "mashbak-514315" }, { name: "VERTEX_REGION", value: "global" }]))).toEqual(["AI_LIVE=1"]);
    expect(liveEnv(svc([{ name: "VERTEX_REGION", value: "global" }, secret("ANTHROPIC_API_KEY")]))).toEqual([]);
    expect(() => liveEnv(svc([{ name: "DEMO_LOGIN", value: "1" }]))).toThrow(/staging-only/);
    expect(() => liveEnv(svc([secret("WHATSAPP_TOKEN"), { name: "WHATSAPP_VIA", value: "dualhook" }]))).toThrow(/by hand/);
  });

  it("refuses a service without a container environment", () => {
    expect(() => liveEnv({})).toThrow();
  });
});

describe("deploy.sh and live-env stay in sync", () => {
  const sh = readFileSync("deploy/deploy.sh", "utf8");
  it("every variable deploy.sh puts on the service is known to live-env", () => {
    const setOnService = new Set<string>();
    // KEY=... items inside the --set-env-vars / --set-secrets building blocks
    for (const line of sh.split("\n")) {
      if (!/(DB_ENV|DB_SECRETS|MAIL_ENV|MAIL_SECRETS|EXTRA_ENV|GATE_SECRET)=|--set-(env-vars|secrets)/.test(line)) continue;
      for (const m of line.matchAll(/[",]([A-Z][A-Z0-9_]+)=/g)) setOnService.add(m[1]);
    }
    for (const m of sh.matchAll(/for v in ([A-Z_ ]+); do/g)) for (const v of m[1].trim().split(/\s+/)) setOnService.add(v);
    expect(setOnService.size).toBeGreaterThan(20);
    const missing = [...setOnService].filter((k) => !MANAGED.has(k));
    expect(missing).toEqual([]);
  });

  it("every carried setting is one deploy.sh reads from the environment", () => {
    const viaLoop = [...sh.matchAll(/for v in ([A-Z_ ]+); do/g)].flatMap((m) => m[1].trim().split(/\s+/));
    for (const k of CARRIED) expect(sh.includes(`\${${k}:-`) || viaLoop.includes(k), k).toBe(true);
  });
});
