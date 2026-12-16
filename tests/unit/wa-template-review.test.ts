import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prepareNotification, recipientFromRow, type RecipientRow } from "@/server/notify";
import { resetTemplateCache, templateCatalog, waTemplateSendable } from "@/server/notify/meta-templates";
import { readStatuses } from "@/server/notify/meta-template-rules";
import type { TemplateKey } from "@/server/notify/templates";

// 30 Nov 2026: 42 of the 48 templates went back into Meta's review at 08:05 and Meta refused every send with
// "132001 Template name does not exist in the translation" for hours. A request that goes by WhatsApp only was lost
// (one channel per message). A template the account lists as not approved is not sent on WhatsApp: the message goes by
// the member's other channels until Meta approves it again.
const PHONE = "+972500000001";
const KEYS = ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_WABA_ID", "SEND_ALLOWLIST"];
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
  Object.assign(process.env, { WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1", WHATSAPP_WABA_ID: "1128909846160343", SEND_ALLOWLIST: PHONE });
  process.env.SESSION_SECRET ??= "unit-session-secret-0123456789abcdef";
  resetTemplateCache();
  // A message that asks before the account was read starts a read in the background: no network in a unit test
  vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 500 })));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  for (const k of KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  resetTemplateCache();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const row = (o: Partial<RecipientRow> = {}): RecipientRow => ({
  id: "00000000-0000-4000-8000-000000000001", email: "m@mashbak.test", phone: PHONE, locale: "ar", full_name_ar: "م", full_name_en: "M",
  notify_email: true, notify_whatsapp: true, notify_sms: false, phone_verified_at: null, phone_verified_via: null, notify_prefs: null, ...o,
});
const channels = (key: TemplateKey, r = row()) =>
  (prepareNotification(key, recipientFromRow(r), { from: "L", job: "J", event: "E", when: "W", title: "T" }, new Map())?.rows ?? []).map((x) => `${x.channel}:${x.status}`);

const tpl = (name: string, language: string, status: string) => ({ name, language, status, category: "UTILITY", components: [{ type: "BODY", text: "Hi {{1}}" }] });
/** Reads the account once with this list, as the minute job does. */
const account = (data: unknown[]) => templateCatalog({ fresh: true, fetchImpl: (async () => Response.json({ data })) as unknown as typeof fetch });

describe("a WhatsApp template Meta is reviewing again (30 Nov 2026)", () => {
  it("statuses by name and language, invalid entries left out", () => {
    expect([...readStatuses([tpl("mashbak_connection_request", "ar", "PENDING"), tpl("mashbak_connection_request", "he", "APPROVED"), { name: "Bad Name", language: "ar", status: "APPROVED" }, null])])
      .toEqual([["mashbak_connection_request|ar", "PENDING"], ["mashbak_connection_request|he", "APPROVED"]]);
  });

  it("before the account was read, messages go on WhatsApp as they did, and one read starts in the background", async () => {
    expect(channels("connection_request")).toEqual(["whatsapp:pending"]);
    expect(channels("connection_request")).toEqual(["whatsapp:pending"]);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  });

  it("after a failed read, the minute job does not ask again for five minutes; Refresh does", async () => {
    const bad = vi.fn(async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    expect(await templateCatalog({ fetchImpl: bad })).toMatchObject({ source: "none", error: true });
    expect(await templateCatalog({ fetchImpl: bad })).toMatchObject({ source: "none", error: true });
    expect(bad).toHaveBeenCalledTimes(1);
    await templateCatalog({ fresh: true, fetchImpl: bad });
    expect(bad).toHaveBeenCalledTimes(2);
  });

  it("an approved template goes on WhatsApp only", async () => {
    await account([tpl("mashbak_connection_request", "ar", "APPROVED")]);
    expect(channels("connection_request")).toEqual(["whatsapp:pending"]);
  });

  it("a template in review is not sent on WhatsApp: the request goes by email", async () => {
    await account([tpl("mashbak_connection_request", "ar", "PENDING")]);
    expect(channels("connection_request")).toEqual(["email:pending"]);
  });

  it("an account message keeps its email and drops only the WhatsApp copy", async () => {
    await account([tpl("mashbak_application_received", "ar", "PENDING")]);
    expect(channels("application_received")).toEqual(["email:pending"]);
  });

  it("per language: Hebrew in review, Arabic approved", async () => {
    await account([tpl("mashbak_connection_request", "ar", "APPROVED"), tpl("mashbak_connection_request", "he", "PENDING")]);
    expect(channels("connection_request")).toEqual(["whatsapp:pending"]);
    expect(channels("connection_request", row({ locale: "he" }))).toEqual(["email:pending"]);
  });

  it("a template the list does not name is left to Meta, and a rejected or paused one is not sent", async () => {
    await account([tpl("mashbak_job_application", "ar", "REJECTED"), tpl("mashbak_event_reminder", "ar", "PAUSED")]);
    expect(waTemplateSendable("mashbak_connection_request", "ar")).toBe(true);
    expect(waTemplateSendable("mashbak_job_application", "ar")).toBe(false);
    expect(waTemplateSendable("mashbak_event_reminder", "ar")).toBe(false);
  });

  it("a template the list names only in other languages is not sent in this one (132001, 14 Dec 2026)", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await account([tpl("mashbak_event_registered", "ar", "APPROVED")]);
    expect(waTemplateSendable("mashbak_event_registered", "ar")).toBe(true);
    expect(waTemplateSendable("mashbak_event_registered", "en")).toBe(false);
    expect(channels("event_registered", row({ locale: "en" }))).toEqual(["email:pending"]);
    expect(channels("event_registered")).toEqual(["whatsapp:pending"]);
    const lines = log.mock.calls.map((c) => String(c[0])).filter((l) => l.includes("no version in this language"));
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ severity: "WARNING", template: "mashbak_event_registered", lang: "en" });
  });

  it("a list older than 30 minutes is not trusted, and approval brings WhatsApp back", async () => {
    await account([tpl("mashbak_connection_request", "ar", "PENDING")]);
    expect(waTemplateSendable("mashbak_connection_request", "ar")).toBe(false);
    expect(waTemplateSendable("mashbak_connection_request", "ar", Date.now() + 31 * 60_000)).toBe(true);
    await account([tpl("mashbak_connection_request", "ar", "APPROVED")]);
    expect(channels("connection_request")).toEqual(["whatsapp:pending"]);
  });

  it("says so in the error log, once per template and language in 30 minutes", async () => {
    const err = vi.mocked(console.error);
    await account([tpl("mashbak_connection_request", "ar", "PENDING")]);
    channels("connection_request");
    channels("connection_request");
    const lines = err.mock.calls.map((c) => String(c[0])).filter((l) => l.includes("whatsapp template not approved"));
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ severity: "ERROR", template: "mashbak_connection_request", lang: "ar", status: "PENDING" });
  });

  it("a failed read keeps the last statuses", async () => {
    await account([tpl("mashbak_connection_request", "ar", "PENDING")]);
    await templateCatalog({ fresh: true, fetchImpl: (async () => new Response("no", { status: 500 })) as unknown as typeof fetch });
    expect(waTemplateSendable("mashbak_connection_request", "ar")).toBe(false);
  });
});
