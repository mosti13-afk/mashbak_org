import { describe, expect, it } from "vitest";
import { components } from "@/server/notify/providers/meta";
import { waLink, waLinkOk, waTemplateFor } from "@/server/notify/whatsapp-templates";
import type { TemplateOverride } from "@/lib/types";

// D105 (Mostafa, 29 Nov 2026): a WhatsApp message carries a button to the page it is about. A Meta template named
// "<name>_link" has one URL button, https://mashbak.org/{{1}}; the message fills {{1}} with "<locale>/<path>".

const ov = (name: string): TemplateOverride => ({ key: "connection_accepted", subject: null, body: null, whatsapp_template: { name }, email_enabled: true, whatsapp_enabled: true }) as unknown as TemplateOverride;

describe("the URL button of a _link template", () => {
  it("is the page path with the locale in front", () => {
    expect(waLink("ar", "/app/members/7f0c")).toBe("ar/app/members/7f0c");
    expect(waLink("he", "/our_programs")).toBe("he/our_programs");
  });
  it("is refused for anything that is not an internal path", () => {
    expect(waLink("ar", "https://evil.example")).toBeNull();
    expect(waLink("ar", "//evil.example")).toBeNull();
    expect(waLink("ar", "")).toBeNull();
    expect(waLink("ar", "/a b")).toBeNull();
    expect(waLinkOk("ar/app/events/1")).toBe(true);
    expect(waLinkOk("javascript:alert(1)")).toBe(false);
  });
  it("travels with a _link template, and only with it", () => {
    const vars = { name: "مصطفى", from: "مريم" };
    expect(waTemplateFor("connection_accepted", "ar", vars, ov("mashbak_connection_accepted_link"), "/app/members/7f0c")).toEqual({
      name: "mashbak_connection_accepted_link", lang: "ar", params: ["مصطفى", "مريم"], link: "ar/app/members/7f0c",
    });
    // the approved template without a button is sent exactly as before
    expect(waTemplateFor("connection_accepted", "ar", vars, null, "/app/members/7f0c")).toEqual({
      name: "mashbak_connection_accepted", lang: "ar", params: ["مصطفى", "مريم"],
    });
  });
  it("a _link template with no page is not sent on WhatsApp (Meta would refuse it)", () => {
    expect(waTemplateFor("connection_accepted", "ar", { name: "x", from: "y" }, ov("mashbak_connection_accepted_link"), null)).toBeNull();
  });
  it("goes to Meta as a url button after any quick replies", () => {
    expect(components({ params: ["a"], link: "ar/app" })).toEqual([
      { type: "body", parameters: [{ type: "text", text: "a" }] },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "ar/app" }] },
    ]);
    expect(components({ params: [], buttons: ["p1"], link: "ar/app" }).at(-1)).toEqual({ type: "button", sub_type: "url", index: "1", parameters: [{ type: "text", text: "ar/app" }] });
  });
});

describe("switching a message to its _link template", () => {
  it("starts with no key switched (each one waits for Meta's approval)", async () => {
    const { LINK_READY } = await import("@/server/notify/whatsapp-templates");
    expect(Object.keys(LINK_READY)).toEqual([]);
  });
});

describe("link edge cases (D105 review)", () => {
  it("drops a #fragment, keeps percent-encoded queries, refuses .. and //", () => {
    expect(waLink("ar", "/app/events/1#survey")).toBe("ar/app/events/1");
    expect(waLink("ar", "/app/events?q=%D8%A7")).toBe("ar/app/events?q=%D8%A7");
    expect(waLink("ar", "/app/../admin")).toBeNull();
    expect(waLink("ar", "/app//x")).toBeNull();
  });
  it("an override language like en_US opens the English page", () => {
    const o = { key: "broadcast", subject: null, body: null, whatsapp_template: { name: "mashbak_broadcast_link", lang: "en_US" }, email_enabled: true, whatsapp_enabled: true } as unknown as TemplateOverride;
    expect(waTemplateFor("broadcast", "ar", { name: "a", title: "b" }, o, "/app")?.link).toBe("en/app");
  });
});
