import { describe, expect, it } from "vitest";
import { BroadcastSchema } from "@/lib/schemas/broadcast";

// D3 (broadcast part), CL-15: broadcast validation (docs/plans/M4.md decision 11, task A1.5).

const base = { title: "Event this week", message: "Join us on Thursday." };
const NONCE = "6f1c2d3e-4a5b-4c6d-8e7f-001122334455";
const parse = (o: Record<string, string> = {}) => BroadcastSchema.safeParse({ ...base, audience: "all", nonce: NONCE, ...o });

describe("BroadcastSchema", () => {
  it("accepts the minimal form: in-app only, no link", () => {
    const r = parse();
    expect(r.success && r.data).toEqual({ ...base, audience: "all", link: null, email: false, whatsapp: false, nonce: NONCE });
  });

  it("needs the form's uuid nonce (review A3)", () => {
    expect(parse({ nonce: "" }).success).toBe(false);
    expect(parse({ nonce: "not-a-uuid" }).success).toBe(false);
    expect(BroadcastSchema.safeParse({ ...base, audience: "all" }).success).toBe(false);
  });

  it("counts a CRLF line break in the message as one character (review A5)", () => {
    const r = parse({ message: `${"x".repeat(1500)}\r\n${"y".repeat(1499)}` });
    expect(r.success && r.data.message).toBe(`${"x".repeat(1500)}\n${"y".repeat(1499)}`);
  });

  it("checkboxes turn into booleans", () => {
    const r = parse({ email: "on", whatsapp: "on" });
    expect(r.success && [r.data.email, r.data.whatsapp]).toEqual([true, true]);
  });

  it("title 2 to 140 and message 2 to 3000 characters", () => {
    expect(parse({ title: "a" }).success).toBe(false);
    expect(parse({ title: "x".repeat(141) }).success).toBe(false);
    expect(parse({ message: " a " }).success).toBe(false);
    expect(parse({ message: "x".repeat(3000) }).success).toBe(true);
    expect(parse({ message: "x".repeat(3001) }).success).toBe(false);
  });

  it("audience: all, mentors, or sector: with 1 to 80 characters", () => {
    expect(parse({ audience: "mentors" }).success).toBe(true);
    expect(parse({ audience: "sector:tech" }).success).toBe(true);
    expect(parse({ audience: `sector:${"x".repeat(80)}` }).success).toBe(true);
    expect(parse({ audience: `sector:${"x".repeat(81)}` }).success).toBe(false);
    expect(parse({ audience: "sector:" }).success).toBe(false);
    expect(parse({ audience: "admins" }).success).toBe(false);
  });

  it("link accepts /app and paths under it", () => {
    for (const link of ["/app", "/app/events", "/app/events?x=1", "/app/jobs/6f1c2d3e-4a5b?f=new&n=2"]) {
      const r = parse({ link });
      expect(r.success && r.data.link, link).toBe(link);
    }
  });

  it("link refuses other origins, schemes and areas", () => {
    for (const link of ["//evil.com", "https://x", "javascript:alert(1)", "/admin", "/app//evil.com", "/application", "/app/<script>", `/app/${"x".repeat(200)}`]) {
      expect(parse({ link }).success, link).toBe(false);
    }
  });
});
