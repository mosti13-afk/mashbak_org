import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { dirOf, inline, leadOf, MashbakniMarkdown, MAX_MARKDOWN, parseMarkdown } from "@/components/app/MashbakniMarkdown";

// Decision 13, lesson i: Mashbakni's markdown is a single-pass tokenizer; only internal /<locale>/ links become links.
const html = (text: string) => renderToStaticMarkup(createElement(MashbakniMarkdown, { text }));

describe("Mashbakni markdown", () => {
  it("renders paragraphs, bullet and numbered lists", () => {
    const blocks = parseMarkdown("Hello\nthere\n\n- one\n- two\n\n1. first\n2) second\nafter");
    expect(blocks.map((b) => b.t)).toEqual(["p", "ul", "ol", "p"]);
    const out = html("- one\n* two");
    expect(out).toContain("<ul");
    expect(out.match(/<li[ >]/g)).toHaveLength(2); // list lines carry classes since D64
  });

  it("renders bold", () => {
    expect(inline("a **b** c")).toEqual([{ t: "text", v: "a " }, { t: "bold", v: "b" }, { t: "text", v: " c" }]);
    expect(html("**hi**")).toContain("<strong");
  });

  it("links only internal /<locale>/ paths", () => {
    const out = html("[Lina](/ar/app/members/1) [Ext](https://evil.example.com) [Rel](app/x) [Proto](//evil.example.com)");
    expect(out).toContain('href="/ar/app/members/1"');
    expect(out).not.toContain("evil.example.com\"");
    expect(out.match(/<a /g)).toHaveLength(1);
  });

  it("refuses javascript: and HTML", () => {
    const out = html("[x](javascript:alert(1)) <img src=x onerror=alert(1)> <script>alert(1)</script>");
    expect(out).not.toContain("<a ");
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<script");
    expect(out).toContain("&lt;script&gt;");
  });

  it("renders a message over 8,000 characters as plain text", () => {
    const long = `**bold** [a](/ar/app/x) ${"z".repeat(MAX_MARKDOWN)}`;
    expect(parseMarkdown(long)).toEqual([{ t: "plain", v: long }]);
    expect(html(long)).not.toContain("<strong");
  });

  it("is not quadratic on ** repeated 5,000 times, nor on many [", () => {
    for (const s of ["**".repeat(5000), "**a".repeat(2600), "[".repeat(7900), "[a](".repeat(1900), "*".repeat(7999)]) {
      const t = performance.now();
      parseMarkdown(s);
      for (const line of s.split("\n")) inline(line);
      expect(performance.now() - t, s.slice(0, 8)).toBeLessThan(100);
    }
  });

  // D64 (Mostafa, 14 Nov 2026): answers in Arabic and English were hard to read. How they are drawn, not their text.
  describe("presentation", () => {
    it("reads a block in the direction of its letters, not of its first letter", () => {
      expect(dirOf("Google تبحث عن مهندسة بيانات في حيفا")).toBe("rtl");
      expect(dirOf("Senior Product Manager في Wix")).toBe("ltr");
      expect(dirOf("מנהלת מוצר ב-Wix")).toBe("rtl");
      expect(dirOf("Three members work at Intel.")).toBe("ltr");
      expect(dirOf("123 !?")).toBe("ltr");
    });

    it("a list line that opens with a linked or bold name and a separator becomes a name and a reason", () => {
      expect(leadOf(inline("[لينا منصور](/ar/app/members/1): تعمل في Wix منذ ثلاث سنوات"))).toEqual({
        title: { t: "link", v: "لينا منصور", href: "/ar/app/members/1" }, rest: [{ t: "text", v: "تعمل في Wix منذ ثلاث سنوات" }],
      });
      expect(leadOf(inline("**Career Boost**، برنامج للترقية"))?.title).toEqual({ t: "bold", v: "Career Boost" });
      expect(leadOf(inline("**[Lina](/en/app/members/1)** - works at Wix"))?.title).toEqual({ t: "link", v: "Lina", href: "/en/app/members/1" });
      // No separator, no name first, or nothing after the name: an ordinary line
      expect(leadOf(inline("[Lina](/en/app/members/1) works at Wix"))).toBeNull();
      expect(leadOf(inline("Ask [Lina](/en/app/members/1): she knows"))).toBeNull();
      expect(leadOf(inline("**Lina**:"))).toBeNull();
    });

    it("draws the name on its own line with the reason under it, each in its own direction", () => {
      const out = html("هؤلاء يعملون في المجال:\n\n- [Lina Mansour](/ar/app/members/1): مهندسة برمجيات في Wix\n- [سامر عودة](/ar/app/members/2): Product Manager at monday.com");
      expect(out.match(/<li /g)).toHaveLength(2);
      expect(out).toContain('<span dir="ltr" class="bidi block"><a');       // English name
      expect(out).toContain('dir="rtl" class="bidi mt-0.5 block');          // Arabic reason under it
      expect(out).toContain('<span dir="rtl" class="bidi block"><a');       // Arabic name
      expect(out).toContain('dir="ltr" class="bidi mt-0.5 block');          // English reason under it
      expect(out).toMatch(/^<p dir="rtl"/);
    });

    it("keeps a heading as a heading and sets a drafted message apart", () => {
      expect(parseMarkdown("## الخطوة التالية\nنص").map((b) => b.t)).toEqual(["h", "p"]);
      const out = html("### Next step\n\n«مرحبًا لينا، أودّ التعرف إليك.»");
      expect(out).toContain("<h3");
      expect(out).not.toContain("#");
      expect(out).toContain("border-mint");
    });
  });
});
