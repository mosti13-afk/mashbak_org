import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import admin from "@/i18n/messages/admin.json";

// Design and docs gaps, admin area: two setup hints that no longer matched the product. File uploads exist, so the URL
// hint stops promising them for a later milestone. Mashbakni runs on the Anthropic API (D41, AI_PROVIDER=anthropic), so
// the Mashbakni card explains that provider's setup when it is the selected one; the Vertex hint stays for Vertex.

const LOCALES = ["ar", "en", "he"] as const;

describe("admin hints (design and docs gaps)", () => {
  it("the URL hint no longer says file uploads come in a later milestone", () => {
    const LATER = { ar: /رفع الملفات|مرحلة لاحقة/, en: /file uploads|later milestone/i, he: /העלאת קבצים|שלב מאוחר/ };
    for (const l of LOCALES) {
      const hint = admin[l].content.urlHint;
      expect(hint, l).not.toMatch(LATER[l]);
      // The sentence that stays still explains the two accepted forms.
      expect(hint, l).toContain("/media/");
      expect(hint, l).toContain("https://");
    }
  });

  it("aiHintAnthropic exists in ar, en and he and names ANTHROPIC_API_KEY; aiHint stays the Vertex hint", () => {
    for (const l of LOCALES) {
      expect(admin[l].notifications.aiHintAnthropic, l).toEqual(expect.stringContaining("ANTHROPIC_API_KEY"));
      expect(admin[l].notifications.aiHint, l).toEqual(expect.stringContaining("GOOGLE_CLOUD_PROJECT"));
      expect(admin[l].notifications.aiHint, l).not.toContain("ANTHROPIC_API_KEY");
    }
  });
});

describe("ChannelCards: the Mashbakni setup hint follows AI_PROVIDER", () => {
  afterEach(() => vi.unstubAllEnvs());

  /** The cards with every channel on and Mashbakni off, so the only setup hint on the page is Mashbakni's. */
  async function cards(provider: string) {
    vi.resetModules();
    vi.stubEnv("AI_PROVIDER", provider);
    const { ChannelCards } = await import("@/components/admin/ChannelCards");
    const st = { email: "on", whatsapp: "on", sms: "on", verify: "on" } as const;
    return renderToStaticMarkup(createElement(ChannelCards, { L: admin.en.notifications, st, ai: "off" as const }));
  }

  it("shows the Anthropic API hint when AI_PROVIDER=anthropic", async () => {
    const html = await cards("anthropic");
    expect(html).toContain("ANTHROPIC_API_KEY");
    expect(html).not.toContain("GOOGLE_CLOUD_PROJECT");
  });

  it("keeps the Vertex hint for the default provider", async () => {
    const html = await cards("");
    expect(html).toContain("GOOGLE_CLOUD_PROJECT");
    expect(html).not.toContain("ANTHROPIC_API_KEY");
  });
});
