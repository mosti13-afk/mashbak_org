import { describe, expect, it } from "vitest";
import { canReply, contactNames, parseInbound, REPLY_WINDOW_MS } from "@/server/notify/inbox-rules";

// PLAN D83: what the WhatsApp inbox keeps of an incoming message, the sender's name, and the 24-hour reply window.
const base = { from: "972546966164", id: "wamid.A", timestamp: "1794810000" };

describe("parseInbound", () => {
  it("keeps text, reactions, captions, buttons and choices as one line", () => {
    expect(parseInbound({ ...base, type: "text", text: { body: " شكرًا، أنا مهتم " } })).toEqual(
      { wamid: "wamid.A", phone: "+972546966164", kind: "text", body: "شكرًا، أنا مهتم", reactionTo: null, at: new Date(1794810000 * 1000) });
    expect(parseInbound({ ...base, type: "reaction", reaction: { emoji: "👍", message_id: "wamid.OUT" } })).toMatchObject({ kind: "reaction", body: "👍", reactionTo: "wamid.OUT" });
    expect(parseInbound({ ...base, type: "image", image: { caption: "my CV" } })).toMatchObject({ kind: "image", body: "my CV" });
    expect(parseInbound({ ...base, type: "audio", audio: { id: "x" } })).toMatchObject({ kind: "audio", body: null });
    expect(parseInbound({ ...base, type: "button", button: { text: "سجّلني" } })).toMatchObject({ kind: "button", body: "سجّلني" });
    expect(parseInbound({ ...base, type: "interactive", interactive: { button_reply: { title: "Yes" } } })).toMatchObject({ kind: "interactive", body: "Yes" });
    expect(parseInbound({ ...base, type: "something_new" })).toMatchObject({ kind: "other", body: null });
  });
  it("needs an id and a sender number", () => {
    expect(parseInbound({ type: "text", text: { body: "x" }, from: "972546966164" })).toBeNull();
    expect(parseInbound({ ...base, from: "not-a-number", type: "text", text: { body: "x" } })).toBeNull();
    expect(parseInbound("x")).toBeNull();
  });
  it("caps long text", () => {
    expect(parseInbound({ ...base, type: "text", text: { body: "a".repeat(5000) } })?.body).toHaveLength(4096);
  });
});

describe("contactNames and canReply", () => {
  it("reads the WhatsApp profile name per number", () => {
    expect(contactNames([{ wa_id: "972546966164", profile: { name: "Mustafa" } }, { wa_id: "x" }, null])).toEqual(new Map([["+972546966164", "Mustafa"]]));
  });
  it("allows free text for 24 hours after the person's last message", () => {
    const now = new Date("2026-11-16T10:00:00Z");
    expect(canReply(new Date(now.getTime() - REPLY_WINDOW_MS + 60_000), now)).toBe(true);
    expect(canReply(new Date(now.getTime() - REPLY_WINDOW_MS - 1), now)).toBe(false);
    expect(canReply(null, now)).toBe(false);
  });
});
