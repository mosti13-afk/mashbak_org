import { describe, expect, it } from "vitest";
import { ChatRequestSchema, PitchRequestSchema, ProfileRequestSchema } from "@/lib/schemas/ai";

// Decisions 15 and 16, lesson g: the three /api/mashbakni bodies.
const ID = "3f0c8a52-1d2e-4c4b-9a7e-0b5f2d1c9e11";
const U = (content: string) => ({ role: "user" as const, content });
const A = (content: string) => ({ role: "assistant" as const, content });
const chat = (messages: unknown[], extra: Record<string, unknown> = {}) => ChatRequestSchema.safeParse({ requestId: ID, locale: "ar", messages, ...extra });

describe("ChatRequestSchema", () => {
  it("accepts 1 to 12 messages, first and last from the member", () => {
    expect(chat([U("hi")]).success).toBe(true);
    const twelve = Array.from({ length: 12 }, (_, i) => (i % 2 ? A("a") : U("q")));
    twelve[11] = U("last");
    expect(chat(twelve).success).toBe(true);
  });

  it("refuses 13 messages and none", () => {
    expect(chat(Array.from({ length: 13 }, () => U("q"))).success).toBe(false);
    expect(chat([]).success).toBe(false);
  });

  it("refuses an assistant message first or last", () => {
    expect(chat([A("hello"), U("q")]).success).toBe(false);
    expect(chat([U("q"), A("a")]).success).toBe(false);
  });

  it("counts CRLF once and trims", () => {
    const ok = `${"x".repeat(999)}\r\n${"y".repeat(1000)}`; // 2001 raw, 2000 after CRLF to LF
    const r = chat([U(ok)]);
    expect(r.success).toBe(true);
    expect(r.data?.messages[0].content).toBe(`${"x".repeat(999)}\n${"y".repeat(1000)}`);
    expect(chat([U(`${ok}y`)]).success).toBe(false);
    expect(chat([U("  q  ")]).data?.messages[0].content).toBe("q");
    expect(chat([U("   ")]).success).toBe(false);
  });

  it("refuses a non-uuid requestId, an unknown locale and an unknown role", () => {
    expect(chat([U("q")], { requestId: "abc" }).success).toBe(false);
    expect(chat([U("q")], { locale: "fr" }).success).toBe(false);
    expect(chat([{ role: "system", content: "q" }]).success).toBe(false);
  });
});

describe("PitchRequestSchema and ProfileRequestSchema", () => {
  it("pitch needs uuids", () => {
    expect(PitchRequestSchema.safeParse({ requestId: ID, locale: "en", jobId: ID, insiderId: ID }).success).toBe(true);
    expect(PitchRequestSchema.safeParse({ requestId: ID, locale: "en", jobId: "1", insiderId: ID }).success).toBe(false);
  });

  it("profile caps notes at 2500 and years at two digits", () => {
    const base = { requestId: ID, locale: "he", notes: "", headline: "", company: "", sector: "", years: "" };
    expect(ProfileRequestSchema.safeParse(base).success).toBe(true);
    expect(ProfileRequestSchema.safeParse({ ...base, notes: "n".repeat(2500), years: "12" }).success).toBe(true);
    expect(ProfileRequestSchema.safeParse({ ...base, notes: "n".repeat(2501) }).success).toBe(false);
    expect(ProfileRequestSchema.safeParse({ ...base, years: "123" }).success).toBe(false);
    expect(ProfileRequestSchema.safeParse({ ...base, years: "-1" }).success).toBe(false);
  });
});
