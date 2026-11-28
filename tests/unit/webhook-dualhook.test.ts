import { describe, expect, it } from "vitest";
import { dualhookFilter } from "@/server/notify/webhook-dualhook";

// PLAN D90: webhooks through Dualhook's override cannot be signature-checked, so only the messages changes for our own
// WhatsApp account and phone number are handled; other changes in the same delivery are left out, not the whole batch.
const WABA = "1128909846160343";
const PHONE = "1416409604893104";
const change = (o: { phone?: string; field?: string } = {}) =>
  ({ field: o.field ?? "messages", value: { metadata: { phone_number_id: o.phone ?? PHONE }, messages: [{ from: "972500000001", type: "text", text: { body: "STOP" } }] } });
const event = (changes: object[], waba = WABA) => ({ object: "whatsapp_business_account", entry: [{ id: waba, changes }] });

describe("dualhookFilter", () => {
  it("keeps a messages change for our account and number", () => {
    const f = dualhookFilter(event([change()]), WABA, PHONE);
    expect(f).toMatchObject({ kept: 1, dropped: 0 });
    expect(f.payload).toEqual(event([change()]));
  });
  it("keeps the STOP when other Coexistence fields come in the same delivery", () => {
    const f = dualhookFilter(event([change({ field: "smb_message_echoes" }), change(), change({ field: "history" })]), WABA, PHONE);
    expect(f).toMatchObject({ kept: 1, dropped: 2 });
    expect(f.payload).toEqual(event([change()]));
  });
  it("drops another account, another number and other objects", () => {
    expect(dualhookFilter(event([change()], "999"), WABA, PHONE).payload).toBeNull();
    expect(dualhookFilter(event([change({ phone: "999" })]), WABA, PHONE).payload).toBeNull();
    expect(dualhookFilter({ ...event([change()]), object: "page" }, WABA, PHONE).payload).toBeNull();
    expect(dualhookFilter({ object: "whatsapp_business_account", entry: [] }, WABA, PHONE).payload).toBeNull();
    expect(dualhookFilter(null, WABA, PHONE).payload).toBeNull();
  });
  it("drops everything when the account or number is not configured", () => {
    expect(dualhookFilter(event([change()]), "", PHONE).payload).toBeNull();
    expect(dualhookFilter(event([change()]), WABA, "").payload).toBeNull();
  });
});
