import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isSafeSvg as renderSafe } from "@/components/site/SafeSvg";
import { isSafeSvg as saveSafe } from "@/lib/schemas/settings";
import { sanitizeSvg } from "@/lib/schemas/svg";

// Review R11 (decision 18): one allow-list sanitizer at save time and render time; the blacklist bypasses are refused.
describe("sanitizeSvg (R11)", () => {
  it("keeps a plain icon and re-serialises it with escaped values", () => {
    const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke-linejoin="round"><circle cx="9" cy="12" r="5"/><path d="M0 0h24"/></svg>';
    expect(sanitizeSvg(icon)).toBe(icon);
    expect(sanitizeSvg("<svg><title>A &amp; B</title></svg>")).toBe("<svg><title>A &amp; B</title></svg>");
    expect(sanitizeSvg("")).toBe("");
  });

  it.each([
    ["entity-encoded javascript: link", '<svg><a href="javascript&#58;alert(1)"><path/></a></svg>'],
    ["slash before an event handler", '<svg><image/onerror=alert(1) src=x></svg>'],
    ["quoted slash handler", '<svg><path/onload="alert(1)"/></svg>'],
    ["event handler", '<svg onload="alert(1)"></svg>'],
    ["upper-case handler", '<svg width="24" ONLOAD = "x()"></svg>'],
    ["script element", "<svg><script>alert(1)</script></svg>"],
    ["foreignObject", "<svg><foreignObject><div/></foreignObject></svg>"],
    ["use with xlink:href", '<svg><use xlink:href="#x"/></svg>'],
    ["href on an allowed element", '<svg><path href="https://evil.example"/></svg>'],
    ["style with url()", '<svg><path style="fill:url(https://evil.example/x)"/></svg>'],
    ["fill url()", '<svg><path fill="url(https://evil.example/#g)"/></svg>'],
    ["numeric entity in a value", '<svg><path fill="&#x75;rl(#g)"/></svg>'],
    ["unknown named entity", '<svg><title>&nbsp;</title></svg>'],
    ["comment", "<svg><!-- x --><path/></svg>"],
    ["CDATA", "<svg><![CDATA[<script>alert(1)</script>]]></svg>"],
    ["processing instruction", '<?xml version="1.0"?><svg/>'],
    ["text outside title", "<svg>hello<path/></svg>"],
    ["markup after the root", "<svg></svg><img src=x onerror=alert(1)>"],
    ["two roots", "<svg/><svg/>"],
    ["unclosed element", "<svg><g></svg>"],
    ["not svg", "<div>x</div>"],
    ["unquoted attribute", "<svg width=24></svg>"],
    ["foreign namespace", '<svg xmlns="http://www.w3.org/1999/xhtml"></svg>'],
    ["animate (can set href)", '<svg><animate attributeName="href" to="javascript:alert(1)"/></svg>'],
    ["set", '<svg><set attributeName="onmouseover" to="alert(1)"/></svg>'],
  ])("rejects %s", (_label, svg) => {
    expect(sanitizeSvg(svg)).toBeNull();
    expect(saveSafe(svg)).toBe(false);
    expect(renderSafe(svg)).toBe(false);
  });

  it("accepts every SVG in the content seed (save and render agree)", () => {
    const dir = "src/server/seed/data";
    const svgs: string[] = [];
    const walk = (v: unknown) => {
      if (typeof v === "string" && v.trim().startsWith("<svg")) svgs.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) walk(JSON.parse(readFileSync(`${dir}/${f}`, "utf8")));
    expect(svgs.length).toBeGreaterThan(0);
    for (const s of svgs) {
      expect(sanitizeSvg(s), s).not.toBeNull();
      expect(saveSafe(s)).toBe(true);
      expect(renderSafe(s)).toBe(true);
    }
  });
});
