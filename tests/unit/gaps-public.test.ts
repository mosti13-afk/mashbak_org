import { describe, expect, it } from "vitest";
import { ContactSchema, PHONE_PATTERN } from "@/lib/schemas/contact";

// Public-site gaps: the browser checks the optional phone on the contact form (P6) before it is sent, so a typing
// mistake is caught on the spot instead of coming back as the generic form error with the typed text lost.

/** An `<input pattern>` as browsers apply it: compiled with the v flag, the whole value must match, and an empty value is never a mismatch. */
const browserAccepts = (pattern: string, value: string) => value === "" || new RegExp(`^(?:${pattern})$`, "v").test(value);

describe("PHONE_PATTERN: contact form (P6)", () => {
  const ok = { name: "Lina Haddad", email: "lina@example.com", message: "I would like to hear about the programs." };
  const server = (phone: string) => ContactSchema.safeParse({ ...ok, phone }).success;

  it.each<[string, boolean]>([
    ["", true],
    ["12345", false],
    ["050-123 4567", true],
    ["+972 50 123 4567", true],
    ["abc", false],
    ["1 2 3 4 5 6", false],
    ["   ", false],
    ["+", false],
    ["1234567", true],
    ["(050) 123.4567", true],
    ["123456789012345", true],
    ["1234567890123456", false],
    ["٠٥٠١٢٣٤٥٦٧", false],
  ])("%j: browser and server both say %s", (value, valid) => {
    expect(browserAccepts(PHONE_PATTERN, value)).toBe(valid);
    expect(server(value)).toBe(valid);
  });

  it("agrees with the schema on 3000 generated values (digits, +, separators, letters)", () => {
    const alphabet = "0123456789+-() .xع٣";
    let seed = 20261111;
    const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 3000; i++) {
      const value = Array.from({ length: next(21) }, () => alphabet[next(alphabet.length)]).join("");
      expect(browserAccepts(PHONE_PATTERN, value), JSON.stringify(value)).toBe(server(value));
    }
  });
});
