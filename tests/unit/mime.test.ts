import { describe, expect, it } from "vitest";
import { buildMime, encodeHeaderWord } from "@/server/notify/mime";

// MIME for Graph sendMail in MIME format (docs/plans/M4.md decision 13): headers, RFC 2047 UTF-8 subjects, base64
// parts, CRLF line ends, no header injection.
const decodeWords = (h: string) =>
  h.replace(/\r\n /g, "").replace(/=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=/g, (_, b: string) => Buffer.from(b, "base64").toString("utf8"));

const base = { from: "info@mashbak.org", to: "member@mashbak.test", html: "<p>שלום</p>", text: "שלום" };

describe("buildMime", () => {
  it("writes the headers, List-Unsubscribe included, and a multipart/alternative body", () => {
    const mime = buildMime({
      ...base, subject: "This week on Mashbak", replyTo: "reply@mashbak.org",
      headers: { "List-Unsubscribe": "<https://mashbak.org/api/unsubscribe?t=abc>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    const [head] = mime.split("\r\n\r\n");
    expect(head).toContain("From: info@mashbak.org\r\nTo: member@mashbak.test\r\nReply-To: reply@mashbak.org\r\nSubject: This week on Mashbak\r\nMIME-Version: 1.0");
    expect(head).toContain("List-Unsubscribe: <https://mashbak.org/api/unsubscribe?t=abc>");
    expect(head).toContain("List-Unsubscribe-Post: List-Unsubscribe=One-Click");
    expect(head).toMatch(/Content-Type: multipart\/alternative; boundary="([^"]+)"/);
    const boundary = head.match(/boundary="([^"]+)"/)![1];
    expect(mime).toContain(`--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from("שלום").toString("base64")}`);
    expect(mime).toContain(`Content-Type: text/html; charset=UTF-8`);
    expect(mime.trimEnd().endsWith(`--${boundary}--`)).toBe(true);
  });

  it("uses CRLF line ends only", () => {
    const mime = buildMime({ ...base, subject: "S", text: "a\nb", html: "<p>a</p>" });
    expect(mime.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("encodes Arabic and Hebrew subjects as RFC 2047 UTF-8 words under 76 characters each", () => {
    for (const subject of ["هذا الأسبوع في مشبك", "השבוע במשבק", "لقاء المجتمع الشهري في حيفا مع عضوات وأعضاء المجتمع من كل الشركات"]) {
      const enc = encodeHeaderWord(subject);
      expect(enc).toMatch(/^=\?UTF-8\?B\?/);
      for (const word of enc.split("\r\n ")) expect(word.length).toBeLessThan(76);
      expect(decodeWords(enc)).toBe(subject);
    }
    expect(encodeHeaderWord("Plain ASCII")).toBe("Plain ASCII");
  });

  it("wraps base64 bodies at 76 characters", () => {
    const mime = buildMime({ ...base, subject: "S", text: "x".repeat(500), html: "<p>y</p>" });
    for (const line of mime.split("\r\n")) expect(line.length).toBeLessThanOrEqual(998);
    expect(mime.split("\r\n").filter((l) => /^[A-Za-z0-9+/=]{76}$/.test(l)).length).toBeGreaterThan(0);
  });

  it("strips CR and LF from header values and ignores bad header names (no injection)", () => {
    const mime = buildMime({ ...base, subject: "Hi\r\nBcc: evil@x.org", headers: { "X-Ok": "a\r\nBcc: evil@x.org", "Bad Name": "v" } });
    const [head] = mime.split("\r\n\r\n");
    expect(head.split("\r\n").some((l) => l.startsWith("Bcc:"))).toBe(false);
    expect(head).not.toContain("Bad Name");
  });
});
