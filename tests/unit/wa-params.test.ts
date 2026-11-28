import { describe, expect, it } from "vitest";
import type { TemplateOverride } from "@/lib/types";
import { META_TEMPLATES, waParam, waTemplateFor } from "@/server/notify/whatsapp-templates";

// docs/plans/M5.md decisions 4 and 5: Meta rejects parameters with new lines, tabs, more than 4 consecutive spaces or
// nothing in them; only the 12 approved templates go on WhatsApp unless an admin names one.
const ov = (o: Partial<TemplateOverride>): TemplateOverride => ({
  key: "ask_reply", subject: {}, body: {}, whatsapp_template: {}, email_enabled: true, whatsapp_enabled: true, ...o,
});

describe("waParam (decision 5)", () => {
  it("turns new lines and tabs into spaces, collapses runs, trims", () => {
    expect(waParam("  Line one\r\nline\ttwo     five   ")).toBe("Line one line two five");
    expect(waParam("a\n\n\n\nb")).toBe("a b");
  });
  it("sends - for empty, blank, null and undefined", () => {
    expect(waParam("")).toBe("-");
    expect(waParam(" \n\t ")).toBe("-");
    expect(waParam(null)).toBe("-");
    expect(waParam(undefined)).toBe("-");
    expect(waParam(7)).toBe("7");
  });
  it("cuts at 300 code points without splitting an emoji at the cut", () => {
    const s = "a".repeat(299) + "😀" + "b".repeat(100); // 400 code points, the emoji is the 300th
    const out = waParam(s);
    expect([...out]).toHaveLength(300);
    expect(out.endsWith("😀")).toBe(true);
    expect(waParam("x".repeat(400))).toHaveLength(300);
    expect(waParam("a".repeat(299) + " " + "b")).toBe("a".repeat(299)); // no trailing space at the cut
  });
  it("is linear on a large input", () => {
    const t = Date.now();
    waParam(" \n".repeat(500_000) + "x");
    expect(Date.now() - t).toBeLessThan(500);
  });
});

describe("META_TEMPLATES and waTemplateFor (decision 4)", () => {
  it("lists the 12 approved templates, not ask_reply", () => {
    expect(META_TEMPLATES).toHaveLength(12);
    expect(new Set(META_TEMPLATES).size).toBe(12);
    expect(META_TEMPLATES).not.toContain("ask_reply");
  });
  it("builds mashbak_<key> in the recipient's language with the wa parameters in order", () => {
    expect(waTemplateFor("connection_request", "he", { name: "Yousef\nN", from: "Lina" }, null)).toEqual({
      name: "mashbak_connection_request", lang: "he", params: ["Yousef N", "Lina"],
    });
    expect(waTemplateFor("event_reminder", "ar", { name: "يوسف", event: "لقاء", when: "" }, null)?.params).toEqual(["يوسف", "لقاء", "-"]);
  });
  it("returns null for a key without an approved template", () => {
    expect(waTemplateFor("ask_reply", "ar", { name: "x", from: "y" }, null)).toBeNull();
    expect(waTemplateFor("weekly_digest", "ar", {}, null)).toBeNull();
  });
  it("an admin override that names a template enables a non-listed key and sets name and language", () => {
    expect(waTemplateFor("ask_reply", "ar", { name: "x", from: "y" }, ov({ whatsapp_template: { name: "mashbak_ask_reply", lang: "en_US" } }))).toEqual({
      name: "mashbak_ask_reply", lang: "en_US", params: ["x", "y"],
    });
    // an invalid name or language is not used
    expect(waTemplateFor("ask_reply", "ar", {}, ov({ whatsapp_template: { name: "Bad Name!" } }))).toBeNull();
    expect(waTemplateFor("broadcast", "he", { name: "a", title: "b" }, ov({ key: "broadcast", whatsapp_template: { lang: "x y" } }))?.lang).toBe("he");
  });
  it("throws on an unknown key (lesson k)", () => {
    expect(() => waTemplateFor("nope" as never, "ar", {}, null)).toThrow(/unknown template/);
  });
});
