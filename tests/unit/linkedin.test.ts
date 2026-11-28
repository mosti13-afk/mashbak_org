import { describe, expect, it } from "vitest";
import { isLinkedInUrl, normalizeLinkedIn } from "@/lib/linkedin";

// What applicants paste into "LinkedIn profile" (PLAN D75): one clean address comes out, or nothing.
describe("normalizeLinkedIn", () => {
  it("keeps an address, with or without the scheme", () => {
    expect(normalizeLinkedIn("https://www.linkedin.com/in/lina-haddad/")).toBe("https://www.linkedin.com/in/lina-haddad/");
    expect(normalizeLinkedIn("linkedin.com/in/lina")).toBe("https://linkedin.com/in/lina");
    expect(normalizeLinkedIn("  il.linkedin.com/in/lina-haddad-12a34b5  ")).toBe("https://il.linkedin.com/in/lina-haddad-12a34b5");
    expect(normalizeLinkedIn("https://lnkd.in/dAbc123")).toBe("https://lnkd.in/dAbc123");
  });

  it("finds the address inside the sentence the LinkedIn app shares", () => {
    expect(normalizeLinkedIn("Check out my profile on LinkedIn: https://www.linkedin.com/in/rana-khoury?utm_source=share&utm_medium=member_android."))
      .toBe("https://www.linkedin.com/in/rana-khoury?utm_source=share&utm_medium=member_android");
    expect(normalizeLinkedIn("هذا ملفي linkedin.com/in/rana-khoury، شكرًا")).toBe("https://linkedin.com/in/rana-khoury");
  });

  it("turns the profile name alone, or in/name, into the address", () => {
    expect(normalizeLinkedIn("rana-khoury-12a34b5")).toBe("https://www.linkedin.com/in/rana-khoury-12a34b5");
    expect(normalizeLinkedIn("/in/rana-khoury/")).toBe("https://www.linkedin.com/in/rana-khoury");
    expect(normalizeLinkedIn("@rana_khoury")).toBe("https://www.linkedin.com/in/rana_khoury");
    expect(normalizeLinkedIn("رنا-خوري")).toBe("https://www.linkedin.com/in/رنا-خوري");
  });

  it("refuses another site, a sentence without an address, and what is too short to be a name", () => {
    for (const bad of ["", "   ", "example.com/rana", "http://x", "https://evil.example/linkedin.com/in/x", "not a url", "Rana Khoury", "ab", "12345", "facebook.com/rana"])
      expect(normalizeLinkedIn(bad), bad).toBeNull();
    expect(normalizeLinkedIn(null)).toBeNull();
  });

  it("isLinkedInUrl checks the host, not the text", () => {
    expect(isLinkedInUrl("https://linkedin.com.evil.example/in/x")).toBe(false);
    expect(isLinkedInUrl("https://www.linkedin.com/in/x")).toBe(true);
  });
});
