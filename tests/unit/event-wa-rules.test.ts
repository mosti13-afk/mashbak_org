import { describe, expect, it } from "vitest";
import { isCampaignImageUrl } from "@/server/notify/campaign-rules";
import { ACK_AR, BUTTON_ACTIONS, buttonPayload, effectOf, EVENT_STEPS, isButtonPayload, parseButtonPayload, STEPS, stepOpen, suggestOverbooking } from "@/server/notify/event-wa-rules";
import { components } from "@/server/notify/providers/meta";

// PLAN D84: event WhatsApp messages with buttons. The button payloads that bring the answer back to its registration,
// what each answer does, the quick-reply components of the Meta request, the header image rule and the overbooking hint.
const REG = "3f2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d";

describe("button payloads", () => {
  it("round-trip every action and refuse anything else", () => {
    for (const a of BUTTON_ACTIONS) expect(parseButtonPayload(buttonPayload(a, REG))).toEqual({ action: a, registrationId: REG });
    for (const bad of [null, 5, "", "ev:confirm", `ev:dance:${REG}`, `ev:confirm:${REG}x`, `xev:confirm:${REG}`, `ev:confirm:${REG.toUpperCase()}`]) {
      expect(parseButtonPayload(bad)).toBeNull();
      expect(isButtonPayload(bad)).toBe(false);
    }
  });

  it("each step names its template and at most three buttons, and every action has a short Arabic answer", () => {
    for (const s of EVENT_STEPS) {
      expect(STEPS[s].meta).toMatch(/^mashbak_event_[a-z_]+$/);
      expect(STEPS[s].buttons.length).toBeGreaterThan(0);
      expect(STEPS[s].buttons.length).toBeLessThanOrEqual(3);
    }
    for (const a of BUTTON_ACTIONS) expect(ACK_AR[a]).toMatch(/[؀-ۿ]/);
    expect(Object.values(ACK_AR).join(" ")).not.toMatch(/[—–]/);
  });
});

describe("effectOf", () => {
  it("confirm and accept confirm; decline and refuse cancel; the rest are feedback or a reason", () => {
    expect(effectOf("confirm")).toEqual({ rsvp: "confirmed" });
    expect(effectOf("accept")).toEqual({ rsvp: "confirmed" });
    expect(effectOf("decline")).toEqual({ rsvp: "declined", cancel: true });
    expect(effectOf("refuse")).toEqual({ rsvp: "declined", cancel: true });
    expect(effectOf("improve")).toEqual({ feedback: "improve" });
    expect(effectOf("forgot")).toEqual({ absence: "forgot" });
  });
});

describe("Meta request", () => {
  it("adds one quick-reply component per button, in order, after the header and body", () => {
    const c = components({ params: ["رنا"], image: "https://mashbak.org/og/ar.png", buttons: [buttonPayload("confirm", REG), buttonPayload("decline", REG)] });
    expect(c).toEqual([
      { type: "header", parameters: [{ type: "image", image: { link: "https://mashbak.org/og/ar.png" } }] },
      { type: "body", parameters: [{ type: "text", text: "رنا" }] },
      { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: `ev:confirm:${REG}` }] },
      { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: `ev:decline:${REG}` }] },
    ]);
  });

  it("takes the event cover as JPEG or the share image as the header, not the WebP cover", () => {
    expect(isCampaignImageUrl(`https://mashbak.org/api/media/event-wa/${REG}.jpg`)).toBe(true);
    expect(isCampaignImageUrl("https://mashbak.org/og/ar.png")).toBe(true);
    expect(isCampaignImageUrl("https://mashbak.org/og/en.png")).toBe(false);
    expect(isCampaignImageUrl(`https://mashbak.org/api/media/event/${REG}/${REG}.webp`)).toBe(false);
  });
});

describe("suggestOverbooking", () => {
  it("suggests the extra registrations that fill the room at the past show rate", () => {
    expect(suggestOverbooking(100, 0.6)).toBe(67);
    expect(suggestOverbooking(40, 0.8)).toBe(10);
    expect(suggestOverbooking(null, 0.6)).toBeNull();
    expect(suggestOverbooking(100, null)).toBeNull();
    expect(suggestOverbooking(100, 0.99)).toBeNull();
    expect(suggestOverbooking(100, 0.1)).toBeNull();
  });
});

describe("stepOpen", () => {
  it("asks about coming before the start, and thanks or asks why only after the end", () => {
    const start = new Date("2026-12-01T16:00:00Z");
    const end = new Date("2026-12-01T18:00:00Z");
    const before = new Date("2026-11-30T10:00:00Z");
    const during = new Date("2026-12-01T17:00:00Z");
    const after = new Date("2026-12-01T19:00:00Z");
    expect([before, during, after].map((t) => stepOpen("confirm", start, end, t))).toEqual([true, false, false]);
    expect([before, during, after].map((t) => stepOpen("seat_offer", start, end, t))).toEqual([true, false, false]);
    expect([before, during, after].map((t) => stepOpen("thanks", start, end, t))).toEqual([false, false, true]);
    expect([before, during, after].map((t) => stepOpen("missed", start, end, t))).toEqual([false, false, true]);
  });
});
