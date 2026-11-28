import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ALWAYS_WHATSAPP, CATEGORIES, CHANNELS, type NotifyPrefs } from "@/lib/notify/prefs";
import type { TemplateOverride } from "@/lib/types";
import { ALWAYS_EMAIL, prepareNotification, recipientFromRow, smsAllowed, type RecipientRow } from "@/server/notify";
import { channelOffered, smsMode, verifyChannels, whatsappMode } from "@/server/notify/providers/select";
import { OPTIONAL_TEMPLATES, TEMPLATE_CATEGORY, TEMPLATE_KEYS, TEMPLATES, type TemplateKey } from "@/server/notify/templates";
import { META_TEMPLATES } from "@/server/notify/whatsapp-templates";

// CL-12, docs/plans/M5.md decisions 1, 2, 4 and 9: which message_log rows prepareNotification writes for every
// category, channel, master switch, verified phone, verification provider, SMS mode, template toggle and Meta template.
const CRED_KEYS = [
  "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_MESSAGING_SERVICE_SID",
  "TWILIO_SMS_FROM", "TWILIO_VERIFY_SERVICE_SID", "TWILIO_VERIFY_CHANNELS", "SEND_ALLOWLIST",
];
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of CRED_KEYS) saved[k] = process.env[k];
  for (const k of CRED_KEYS) delete process.env[k];
  process.env.SESSION_SECRET ??= "unit-session-secret-0123456789abcdef";
});
afterEach(() => {
  for (const k of CRED_KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
});
const whatsappCreds = () => Object.assign(process.env, { WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" });
const smsCreds = () => Object.assign(process.env, { TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t", TWILIO_MESSAGING_SERVICE_SID: "MG" });

const PHONE = "+972500000001";
const row = (o: Partial<RecipientRow> = {}): RecipientRow => ({
  id: "00000000-0000-4000-8000-000000000001", email: "m@mashbak.test", phone: PHONE, locale: "en", full_name_ar: "م", full_name_en: "M",
  notify_email: true, notify_whatsapp: true, notify_sms: true, phone_verified_at: new Date(), phone_verified_via: "twilio", notify_prefs: null, ...o,
});
const allPrefs = (on: boolean): NotifyPrefs =>
  Object.fromEntries(CATEGORIES.map((c) => [c, Object.fromEntries(CHANNELS.map((ch) => [ch, on]))])) as NotifyPrefs;
const channelsOf = (key: TemplateKey, r: RecipientRow, overrides = new Map<string, TemplateOverride>()) =>
  (prepareNotification(key, recipientFromRow(r), { from: "L", job: "J", event: "E", when: "W", title: "T" }, overrides)?.rows ?? [])
    .map((x) => x.channel)
    .sort();

describe("optional messages carry an unsubscribe link (site review, 13 Nov 2026)", () => {
  const emailOf = (key: TemplateKey, r = row()) =>
    (prepareNotification(key, recipientFromRow(r), { from: "L", month: "October", people: "2 members", lines: "x", digest: "d" }, new Map())?.rows ?? []).find((x) => x.channel === "email");

  it.each(OPTIONAL_TEMPLATES)("%s: one switch (the weekly email and reminders), with the link in the HTML and the text", (key) => {
    expect(TEMPLATE_CATEGORY[key]).toBe("digest");
    const e = emailOf(key);
    expect(e?.body).toMatch(/Stop these emails: https?:\/\/[^\s]+\/en\/unsubscribe\?t=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(e?.html).toContain("/en/unsubscribe?t=");
  });

  it("a member who turned the weekly email off gets none of them by email", () => {
    for (const key of OPTIONAL_TEMPLATES) expect(emailOf(key, row({ notify_prefs: { digest: { email: false } } }))).toBeUndefined();
  });

  it("requests, answers and event messages carry no unsubscribe link", () => {
    for (const key of ["connection_request", "connection_accepted", "event_registered"] as TemplateKey[]) expect(emailOf(key)?.body).not.toContain("unsubscribe");
  });
});

describe("one channel per message (site review, 13 Nov 2026)", () => {
  const channels = (key: TemplateKey, r = row()) =>
    (prepareNotification(key, recipientFromRow(r), { from: "L", job: "J", event: "E", when: "W", title: "T" }, new Map())?.rows ?? []).map((x) => `${x.channel}:${x.status}`);

  it("a simulated WhatsApp row never replaces the email", () => {
    whatsappCreds(); // credentials, but the number is not on the allow list: simulated
    expect(channels("connection_request")).toEqual(["email:pending", "whatsapp:simulated"]);
  });

  it("with WhatsApp live for this member, a request, an answer and an event message go by WhatsApp only", () => {
    whatsappCreds();
    process.env.SEND_ALLOWLIST = PHONE;
    for (const key of ["connection_request", "connection_accepted", "event_registered"] as TemplateKey[]) {
      expect(channels(key).filter((c) => !c.startsWith("sms")), key).toEqual(["whatsapp:pending"]);
    }
  });

  it("a member with WhatsApp off, or without a phone, still gets the email", () => {
    whatsappCreds();
    process.env.SEND_ALLOWLIST = PHONE;
    expect(channels("connection_request", row({ notify_whatsapp: false, notify_sms: false }))).toEqual(["email:pending"]);
    expect(channels("connection_request", row({ phone: null }))).toEqual(["email:pending"]);
  });

  it("account messages keep the email next to WhatsApp, and a message with no WhatsApp version goes by email", () => {
    whatsappCreds();
    process.env.SEND_ALLOWLIST = PHONE;
    expect(channels("application_approved").filter((c) => !c.startsWith("sms"))).toEqual(["email:pending", "whatsapp:pending"]);
    expect(channels("weekly_digest")).toEqual(["email:pending"]);
  });
});

describe("channel matrix (CL-12)", () => {
  const memberKeys = TEMPLATE_KEYS.filter((k) => TEMPLATES[k].audience === "member");

  it.each(memberKeys)("%s: every combination of master switches and category choices", (key) => {
    const cat = TEMPLATE_CATEGORY[key];
    for (const prefsOn of [true, false]) {
      for (const email of [true, false]) {
        for (const wa of [true, false]) {
          for (const sms of [true, false]) {
            const r = row({ notify_email: email, notify_whatsapp: wa, notify_sms: sms, notify_prefs: allPrefs(prefsOn) });
            // WhatsApp always carries the important categories (PLAN D91): the category choice does not turn it off
            const wantCat = (ch: "email" | "whatsapp" | "sms") => (cat === "account" ? ch !== "sms" : prefsOn || (ch === "whatsapp" && ALWAYS_WHATSAPP.includes(cat)));
            const want: string[] = [];
            // ALWAYS_EMAIL (D98): the deletion email goes out with the member's email switch off too
            if ((email || ALWAYS_EMAIL.includes(key)) && wantCat("email")) want.push("email");
            if (wa && wantCat("whatsapp") && TEMPLATES[key].wa && META_TEMPLATES.includes(key)) want.push("whatsapp");
            if (sms && wantCat("sms")) want.push("sms");
            expect(channelsOf(key, r), JSON.stringify({ key, prefsOn, email, wa, sms })).toEqual(want.sort());
          }
        }
      }
    }
  });

  it("account templates ignore the category choices (never SMS)", () => {
    const r = row({ notify_prefs: allPrefs(false) });
    for (const key of TEMPLATE_KEYS.filter((k) => TEMPLATE_CATEGORY[k] === "account" && META_TEMPLATES.includes(k))) {
      expect(channelsOf(key, r)).toEqual(["email", "whatsapp"]);
    }
  });

  it("SMS needs a verified phone; with real SMS the phone must be verified through Twilio (decision 9)", () => {
    const prefs: NotifyPrefs = { requests: { sms: true } };
    const key: TemplateKey = "connection_request";
    expect(channelsOf(key, row({ phone_verified_at: null, notify_prefs: prefs }))).not.toContain("sms");
    expect(channelsOf(key, row({ phone_verified_via: "simulated", notify_prefs: prefs }))).toContain("sms"); // SMS simulated
    smsCreds();
    expect(channelsOf(key, row({ phone_verified_via: "simulated", notify_prefs: prefs }))).not.toContain("sms");
    expect(channelsOf(key, row({ phone_verified_via: null, notify_prefs: prefs }))).not.toContain("sms");
    expect(channelsOf(key, row({ phone_verified_via: "twilio", notify_prefs: prefs }))).toContain("sms");
    expect(smsAllowed({ phone: "not a phone", phone_verified_at: new Date(), phone_verified_via: "twilio" })).toBe(false);
  });

  it("template toggles: the admin's WhatsApp and email switches, and an override naming a template", () => {
    const off = new Map<string, TemplateOverride>([["connection_request", {
      key: "connection_request", subject: {}, body: {}, whatsapp_template: {}, email_enabled: false, whatsapp_enabled: false,
    }]]);
    expect(channelsOf("connection_request", row({ notify_sms: false }), off)).toEqual([]);
    expect(channelsOf("ask_reply", row({ notify_sms: false }))).toEqual(["email"]); // no Meta template
    const named = new Map<string, TemplateOverride>([["ask_reply", {
      key: "ask_reply", subject: {}, body: {}, whatsapp_template: { name: "mashbak_ask_reply" }, email_enabled: true, whatsapp_enabled: true,
    }]]);
    expect(channelsOf("ask_reply", row({ notify_sms: false }), named)).toEqual(["email", "whatsapp"]);
  });
});

describe("row status, provider and payload (decision 2)", () => {
  const prep = (r: RecipientRow) => prepareNotification("connection_request", recipientFromRow(r), { from: "Lina" }, new Map())!.rows;

  it("without credentials WhatsApp and SMS rows are simulated, recipient in E.164, payload on WhatsApp", () => {
    const rows = prep(row({ phone: "050-000-0001", notify_prefs: { requests: { sms: true } }, phone_verified_via: "simulated" }));
    const wa = rows.find((x) => x.channel === "whatsapp")!;
    expect(wa).toMatchObject({ status: "simulated", provider: "simulated", recipient: PHONE });
    expect(wa.payload).toEqual({ name: "mashbak_connection_request", lang: "en", params: ["M", "Lina"] });
    expect(rows.find((x) => x.channel === "sms")).toMatchObject({ status: "simulated", provider: "simulated", recipient: PHONE });
  });

  it("with credentials on staging: pending only for allow-listed numbers", () => {
    whatsappCreds();
    smsCreds();
    const r = row({ notify_prefs: { requests: { sms: true } } });
    expect(prep(r).filter((x) => x.channel !== "email").map((x) => [x.channel, x.status, x.provider])).toEqual([
      ["whatsapp", "simulated", "simulated"], ["sms", "simulated", "simulated"],
    ]);
    process.env.SEND_ALLOWLIST = "someone@mashbak.test; 050 000 0001";
    // A real WhatsApp row replaces the SMS copy too (review 16 Nov 2026, MSG-21); without WhatsApp the SMS is real
    expect(prep(r).filter((x) => x.channel !== "email").map((x) => [x.channel, x.status, x.provider])).toEqual([
      ["whatsapp", "pending", "meta"],
    ]);
    expect(prep(row({ notify_whatsapp: false, notify_prefs: { requests: { sms: true } } })).filter((x) => x.channel !== "email").map((x) => [x.channel, x.status, x.provider])).toEqual([
      ["sms", "pending", "twilio"],
    ]);
  });

  it("an invalid phone writes no WhatsApp or SMS row", () => {
    expect(prep(row({ phone: "12", notify_prefs: { requests: { sms: true } } })).map((x) => x.channel)).toEqual(["email"]);
  });
});

describe("whatsappMode and smsMode (decision 1)", () => {
  it("simulated without credentials, even when allow-listed", () => {
    process.env.SEND_ALLOWLIST = PHONE;
    expect(whatsappMode(PHONE)).toBe("simulated");
    expect(smsMode(PHONE)).toBe("simulated");
  });
  it("on staging with credentials: real only for numbers on SEND_ALLOWLIST (compared after toE164)", () => {
    whatsappCreds();
    expect(whatsappMode(PHONE)).toBe("simulated");
    process.env.SEND_ALLOWLIST = "a@mashbak.test,+972 50-000-0001";
    expect(whatsappMode(PHONE)).toBe("real");
    expect(whatsappMode("+972500000009")).toBe("simulated");
    process.env.SEND_ALLOWLIST = "0500000001";
    expect(whatsappMode(PHONE)).toBe("real");
  });
  it("SMS needs a sender (messaging service or From)", () => {
    process.env.SEND_ALLOWLIST = PHONE;
    Object.assign(process.env, { TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t" });
    expect(smsMode(PHONE)).toBe("simulated");
    process.env.TWILIO_SMS_FROM = "+15550000001";
    expect(smsMode(PHONE)).toBe("real");
  });
});

describe("channels offered in the notification settings (launch, 11 Nov 2026)", () => {
  it("production offers WhatsApp and SMS only once they are connected; elsewhere they stay, simulated", () => {
    expect([channelOffered("whatsapp", true), channelOffered("sms", true)]).toEqual([false, false]);
    expect([channelOffered("whatsapp", false), channelOffered("sms", false)]).toEqual([true, true]);
    whatsappCreds();
    expect([channelOffered("whatsapp", true), channelOffered("sms", true)]).toEqual([true, false]);
    smsCreds();
    expect(channelOffered("sms", true)).toBe(true);
  });
});

describe("phone-code channels (Twilio Verify on production, 12 Nov 2026)", () => {
  it("simulated codes offer WhatsApp and SMS; Twilio Verify offers only TWILIO_VERIFY_CHANNELS, SMS by default", () => {
    expect(verifyChannels()).toEqual(["whatsapp", "sms"]);
    Object.assign(process.env, { TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t", TWILIO_VERIFY_SERVICE_SID: "VA" });
    expect(verifyChannels()).toEqual(["sms"]);
    process.env.TWILIO_VERIFY_CHANNELS = "sms, WhatsApp";
    expect(verifyChannels()).toEqual(["whatsapp", "sms"]);
    process.env.TWILIO_VERIFY_CHANNELS = "fax";
    expect(verifyChannels()).toEqual(["sms"]);
  });
});
