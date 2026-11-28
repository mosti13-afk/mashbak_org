import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/data", () => ({ repo: {} }));

import assistant from "@/i18n/messages/assistant.json";
import { modelMessages } from "@/server/ai/chat";

// Review 16 Nov 2026, AI-09: an error or refusal the page showed as answer text never goes back to the model as
// something the assistant said.
describe("modelMessages", () => {
  it("removes notice texts from assistant turns, drops a turn left empty and joins the member's turns", () => {
    const C = assistant.ar.chat;
    expect(modelMessages([
      { role: "user", content: "سؤال أول" },
      { role: "assistant", content: C.error },
      { role: "user", content: "سؤال ثانٍ" },
      { role: "assistant", content: `جواب جزئي\n\n${C.refused}` },
      { role: "user", content: "Thanks" },
    ])).toEqual([
      { role: "user", content: "سؤال أول\n\nسؤال ثانٍ" },
      { role: "assistant", content: "جواب جزئي" },
      { role: "user", content: "Thanks" },
    ]);
  });

  it("knows the notices of the three languages, and leaves ordinary turns alone", () => {
    expect(modelMessages([
      { role: "user", content: "Q" }, { role: "assistant", content: assistant.he.chat.error }, { role: "user", content: "Q2" },
      { role: "assistant", content: `Answer\n\n${assistant.en.chat.error}` }, { role: "user", content: "Q3" },
    ])).toEqual([{ role: "user", content: "Q\n\nQ2" }, { role: "assistant", content: "Answer" }, { role: "user", content: "Q3" }]);
    const plain = [{ role: "user" as const, content: "Hi" }, { role: "assistant" as const, content: "Hello" }, { role: "user" as const, content: "Bye" }];
    expect(modelMessages(plain)).toEqual(plain);
  });
});
