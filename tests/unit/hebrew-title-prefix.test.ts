import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Headings are built as [titleA, titleB, titleC].join(" "). In Hebrew a one-letter prefix (ל, ב, מ, ה, ו, ש, כ)
// is written joined to the next word, so a part that ends in one would print "בקשת הצטרפות ל משבק" (seen live 16 Dec 2026).
const dir = join(process.cwd(), "src/i18n/messages");
function hebrewTitleParts(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const walk = (o: unknown, where: string) => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "string" && /^title[A-C]$/.test(k)) out.push({ where: `${where}.${k}`, text: v });
      else walk(v, `${where}.${k}`);
    }
  };
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const he = (JSON.parse(readFileSync(join(dir, f), "utf8")) as { he?: unknown }).he;
    walk(he, f);
  }
  return out;
}

describe("Hebrew split headings", () => {
  it("finds the split headings it checks", () => {
    expect(hebrewTitleParts().length).toBeGreaterThan(5);
  });
  it("no part ends in a detached one-letter prefix", () => {
    const bad = hebrewTitleParts().filter((x) => /(^|\s)[לבמהושכ]$/.test(x.text.trim())).map((x) => `${x.where}: ${x.text}`);
    expect(bad).toEqual([]);
  });
});
