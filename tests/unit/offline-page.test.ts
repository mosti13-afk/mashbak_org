import { describe, expect, it } from "vitest";
import { GET, dynamic } from "@/app/offline.html/route";
import pwa from "@/i18n/messages/pwa.json";

// PWA offline page (spec 7.12; docs/plans/M5.md decision 17): three languages from pwa.json, lang and dir per block,
// no external URLs, copy rules (CL-16).
describe("offline page (7.12)", async () => {
  const res = GET();
  const html = await res.text();
  const text = (s: string) => s.replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(Number(n)));
  const blocks = [...html.matchAll(/<section lang="(\w+)" dir="(\w+)"[^>]*>([\s\S]*?)<\/section>/g)];

  it("is static HTML", () => {
    expect(dynamic).toBe("force-static");
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(html.startsWith("<!doctype html>")).toBe(true);
  });

  it("has an Arabic, English and Hebrew block with their own lang and dir", () => {
    expect(blocks.map((b) => [b[1], b[2]])).toEqual([["ar", "rtl"], ["en", "ltr"], ["he", "rtl"]]);
    for (const [, l, , body] of blocks) {
      const O = pwa[l as "ar" | "en" | "he"].offline;
      expect(text(body)).toContain(O.title);
      expect(text(body)).toContain(O.body);
      expect(text(body)).toContain(O.retry);
    }
  });

  it("loads nothing from another origin", () => {
    expect(html).not.toMatch(/(?:src|href|url)\s*[=(]\s*["']?(?:https?:)?\/\//i);
    expect(html).not.toMatch(/https?:\/\//i);
  });

  it("follows the copy rules (no en or em dash, no heart emoji)", () => {
    expect(html).not.toMatch(/[–—]/);
    expect(html).not.toMatch(/[❤♥\u{1F493}-\u{1F49F}\u{1F5A4}\u{1F90D}\u{1F90E}\u{1F9E1}]/u);
  });
});
