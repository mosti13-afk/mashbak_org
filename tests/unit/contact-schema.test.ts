import { describe, expect, it } from "vitest";
import { ContactSchema } from "@/lib/schemas/contact";

// P6: contact form input (docs/plans/M2.md section 2).
const ok = { name: "Lina Haddad", email: "Lina@Example.com", message: "I would like to hear about the programs." };

describe("ContactSchema", () => {
  it("accepts a minimal message and normalises email, phone and subject", () => {
    expect(ContactSchema.parse(ok)).toEqual({ name: "Lina Haddad", email: "lina@example.com", phone: null, subject: null, message: ok.message });
  });

  it("normalises an Israeli mobile number to +972", () => {
    expect(ContactSchema.parse({ ...ok, phone: "050-441-1004" }).phone).toBe("+972504411004");
    expect(ContactSchema.parse({ ...ok, phone: "" }).phone).toBeNull();
  });

  it("trims and keeps an optional subject", () => {
    expect(ContactSchema.parse({ ...ok, subject: "  Programs  " }).subject).toBe("Programs");
    expect(ContactSchema.parse({ ...ok, subject: "   " }).subject).toBeNull();
  });

  it.each([
    ["short name", { ...ok, name: "L" }],
    ["bad email", { ...ok, email: "lina@" }],
    ["bad phone", { ...ok, phone: "12ab" }],
    ["empty message", { ...ok, message: " " }],
    ["long message", { ...ok, message: "x".repeat(4001) }],
    ["long subject", { ...ok, subject: "x".repeat(161) }],
  ])("rejects %s", (_, input) => {
    expect(ContactSchema.safeParse(input).success).toBe(false);
  });
});
